import { CONFIG } from '../config';
import { db, newId } from '../db/db';
import { AppError } from '../lib/errors';
import { extractImageUserPrompt, extractPdfUserPrompt, EXTRACT_SYSTEM } from '../prompts/extract';
import { ExtractionOutputSchema, type ExtractionOutput } from '../schemas/ai';
import type { DocumentRecord, SegmentRecord } from '../schemas/domain';
import { blobToBase64, generateJson, type ProgressFn } from './gemini';
import { loadPdf, prepareImage, splitPdf } from './files';
import { uint8ToBase64 } from '../lib/base64';

/** Tạo bản ghi tài liệu từ file người dùng chọn (chưa trích xuất). */
export async function addDocument(file: File, kind: 'pdf' | 'image'): Promise<DocumentRecord> {
  const id = newId();
  let pageCount = 1;
  if (kind === 'pdf') {
    const pdf = await loadPdf(new Uint8Array(await file.arrayBuffer()), file.name);
    pageCount = pdf.getPageCount();
    if (pageCount > CONFIG.maxPdfPages) {
      throw new AppError('FILE_TOO_LARGE', `"${file.name}" có ${pageCount} trang, vượt giới hạn ${CONFIG.maxPdfPages} trang.`);
    }
  } else {
    await prepareImage(file, file.name); // phát hiện ảnh hỏng sớm
  }
  const doc: DocumentRecord = {
    id,
    fileName: file.name,
    kind,
    mimeType: file.type || (kind === 'pdf' ? 'application/pdf' : 'image/jpeg'),
    size: file.size,
    pageCount,
    status: 'pending',
    includeSupplementary: false,
    focus: 'trongtam',
    createdAt: Date.now(),
  };
  await db.transaction('rw', [db.documents, db.files], async () => {
    await db.documents.add(doc);
    await db.files.add({ documentId: id, blob: file });
  });
  return doc;
}

/**
 * Trích xuất nội dung một tài liệu: PDF được chia thành từng phần theo trang,
 * mỗi phần một request; ảnh gửi một request.
 */
export async function extractDocument(
  documentId: string,
  onProgress: (msg: string, fraction: number) => void,
  signal?: AbortSignal,
): Promise<number> {
  const doc = await db.documents.get(documentId);
  const file = await db.files.get(documentId);
  if (!doc || !file) throw new AppError('FILE_CORRUPT', 'Không tìm thấy file đã tải lên.');
  await db.documents.update(documentId, { status: 'extracting', error: undefined });

  try {
    const all: Omit<SegmentRecord, 'id' | 'documentId' | 'order'>[] = [];
    if (doc.kind === 'pdf') {
      const pdf = await loadPdf(new Uint8Array(await file.blob.arrayBuffer()), doc.fileName);
      const chunks = await splitPdf(pdf, doc.fileName);
      const unreadable: string[] = [];
      for (const [i, chunk] of chunks.entries()) {
        const label = `"${doc.fileName}": trang ${chunk.startPage}–${chunk.endPage} (phần ${i + 1}/${chunks.length})`;
        onProgress(`Đang đọc ${label}…`, i / chunks.length);
        const sub: ProgressFn = (m) => onProgress(`${label}: ${m}`, i / chunks.length);
        const out = await generateJson({
          system: EXTRACT_SYSTEM,
          parts: [
            { inlineData: { mimeType: 'application/pdf', data: uint8ToBase64(chunk.bytes) } },
            { text: extractPdfUserPrompt(doc.fileName, chunk.startPage, chunk.endPage) },
          ],
          schema: ExtractionOutputSchema,
          onProgress: sub,
          signal,
        });
        if (!out.readable || out.segments.length === 0) unreadable.push(`trang ${chunk.startPage}–${chunk.endPage}`);
        all.push(...normalizeSegments(out, chunk.startPage, chunk.endPage));
      }
      if (all.length === 0) {
        throw new AppError('UNREADABLE', `Không đọc được nội dung "${doc.fileName}" (file scan quá mờ hoặc không có chữ).`);
      }
      if (unreadable.length) {
        onProgress(`Lưu ý: không đọc được ${unreadable.join(', ')} của "${doc.fileName}".`, 1);
      }
    } else {
      onProgress(`Đang đọc ảnh "${doc.fileName}"…`, 0);
      const img = await prepareImage(file.blob, doc.fileName);
      const out = await generateJson({
        system: EXTRACT_SYSTEM,
        parts: [
          { inlineData: { mimeType: img.mimeType, data: await blobToBase64(img.blob) } },
          { text: extractImageUserPrompt(doc.fileName) },
        ],
        schema: ExtractionOutputSchema,
        onProgress: (m) => onProgress(`"${doc.fileName}": ${m}`, 0),
        signal,
      });
      if (!out.readable || out.segments.length === 0) {
        throw new AppError(
          'UNREADABLE',
          `Ảnh "${doc.fileName}" quá mờ hoặc không đọc được${out.problem ? ` (${out.problem})` : ''}. Hãy chụp lại rõ hơn, đủ sáng, không bị nghiêng.`,
        );
      }
      all.push(...normalizeSegments(out, 1, 1));
    }

    const segments: SegmentRecord[] = all.map((s, order) => ({ ...s, id: newId(), documentId, order }));
    await db.transaction('rw', [db.segments, db.knowledgePoints, db.documents], async () => {
      await db.segments.where('documentId').equals(documentId).delete();
      await db.knowledgePoints.where('documentId').equals(documentId).delete();
      await db.segments.bulkAdd(segments);
      await db.documents.update(documentId, { status: 'extracted' });
    });
    onProgress(`Đã trích xuất "${doc.fileName}": ${segments.length} đoạn.`, 1);
    return segments.length;
  } catch (e) {
    await db.documents.update(documentId, { status: 'error', error: (e as Error).message });
    throw e;
  }
}

/** Đưa số trang về đúng phạm vi và bỏ đoạn rỗng. */
export function normalizeSegments(out: ExtractionOutput, startPage: number, endPage: number) {
  return out.segments
    .filter((s) => s.content.trim().length > 0)
    .map((s) => ({
      page: Math.min(endPage, Math.max(startPage, s.page)),
      section: s.section.trim(),
      type: s.type,
      content: s.content.trim(),
      isSupplementary: s.isSupplementary,
    }));
}
