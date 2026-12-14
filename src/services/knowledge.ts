import { CONFIG } from '../config';
import { db, newId } from '../db/db';
import { chunkSegments, segmentsToText } from '../lib/docText';
import { AppError } from '../lib/errors';
import { normalizeLoose } from '../lib/normalize';
import { knowledgeUserPrompt, KNOWLEDGE_SYSTEM } from '../prompts/knowledge';
import { KnowledgeOutputSchema } from '../schemas/ai';
import type { KnowledgePointRecord } from '../schemas/domain';
import { generateJson } from './gemini';

/** Bước 3: phân tích tài liệu đã trích xuất, tạo danh sách điểm kiến thức. */
export async function analyzeDocument(
  documentId: string,
  onProgress: (msg: string) => void,
  signal?: AbortSignal,
): Promise<number> {
  const doc = await db.documents.get(documentId);
  if (!doc) throw new AppError('FILE_CORRUPT', 'Không tìm thấy tài liệu.');
  const segments = await db.segments.where('[documentId+order]').between([documentId, -Infinity], [documentId, Infinity]).toArray();
  const usable = doc.includeSupplementary ? segments : segments.filter((s) => !s.isSupplementary);
  const chars = usable.reduce((n, s) => n + s.content.length, 0);
  if (chars < CONFIG.minDocumentChars) {
    throw new AppError('TOO_SHORT', `"${doc.fileName}" quá ngắn (${chars} ký tự) để chọn lọc kiến thức.`);
  }
  await db.documents.update(documentId, { status: 'analyzing', error: undefined });
  try {
    const groups = chunkSegments(usable, CONFIG.knowledgeCharsPerChunk);
    const points: KnowledgePointRecord[] = [];
    const seen = new Set<string>();
    for (const [i, group] of groups.entries()) {
      onProgress(`Đang chọn lọc kiến thức "${doc.fileName}" (phần ${i + 1}/${groups.length})…`);
      const out = await generateJson({
        system: KNOWLEDGE_SYSTEM,
        parts: [{ text: knowledgeUserPrompt(doc.fileName, segmentsToText(group), doc.includeSupplementary) }],
        schema: KnowledgeOutputSchema,
        onProgress,
        signal,
      });
      const pages = new Set(group.map((s) => s.page));
      for (const p of out.points) {
        const key = normalizeLoose(p.content);
        if (seen.has(key)) continue; // bỏ điểm trùng
        seen.add(key);
        points.push({
          id: newId(),
          documentId,
          content: p.content.trim(),
          importance: p.importance,
          cognitive: p.cognitive,
          section: p.section.trim(),
          page: pages.has(p.page) ? p.page : (group[0]?.page ?? 1),
          sourceQuote: p.sourceQuote.trim(),
          selected: true,
          userAdded: false,
          order: points.length,
        });
      }
    }
    // Điểm quan trọng cao lên trước, giữ thứ tự xuất hiện trong tài liệu.
    points.sort((a, b) => (a.importance === b.importance ? a.order - b.order : a.importance === 'cao' ? -1 : 1));
    points.forEach((p, i) => (p.order = i));
    await db.transaction('rw', [db.knowledgePoints, db.documents], async () => {
      await db.knowledgePoints.where('documentId').equals(documentId).delete();
      await db.knowledgePoints.bulkAdd(points);
      await db.documents.update(documentId, { status: 'ready' });
    });
    return points.length;
  } catch (e) {
    await db.documents.update(documentId, { status: 'extracted', error: (e as Error).message });
    throw e;
  }
}
