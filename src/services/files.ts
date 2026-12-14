import { PDFDocument } from 'pdf-lib';
import { ACCEPTED_MIME, CONFIG, type AcceptedMime } from '../config';
import { AppError } from '../lib/errors';

export interface PdfChunk {
  /** Trang đầu tiên (đánh số từ 1) của phần này trong file gốc. */
  startPage: number;
  endPage: number;
  bytes: Uint8Array;
}

/** Kiểm tra loại file và kích thước trước khi xử lý. */
export function checkFile(file: { name: string; type: string; size: number }): AcceptedMime {
  const mime = normalizeMime(file);
  if (!mime) {
    throw new AppError('FILE_TYPE', `"${file.name}": chỉ hỗ trợ PDF, JPG và PNG.`);
  }
  if (file.size === 0) throw new AppError('FILE_CORRUPT', `"${file.name}": file rỗng.`);
  if (file.size > CONFIG.maxFileBytes) {
    const mb = Math.round(CONFIG.maxFileBytes / 1024 / 1024);
    throw new AppError('FILE_TOO_LARGE', `"${file.name}" lớn hơn ${mb} MB. Hãy tách file hoặc nén lại.`);
  }
  return mime;
}

function normalizeMime(file: { name: string; type: string }): AcceptedMime | null {
  if (file.type in ACCEPTED_MIME) return file.type as AcceptedMime;
  const ext = file.name.toLowerCase().split('.').pop();
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  return null;
}

/** Kiểm tra chữ ký đầu file để phát hiện file hỏng hoặc sai định dạng. */
export function sniffMime(bytes: Uint8Array): AcceptedMime | null {
  const b = bytes;
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'application/pdf'; // %PDF
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  return null;
}

export async function loadPdf(bytes: Uint8Array, fileName: string): Promise<PDFDocument> {
  if (sniffMime(bytes) !== 'application/pdf') {
    throw new AppError('FILE_CORRUPT', `"${fileName}" không phải file PDF hợp lệ hoặc đã bị hỏng.`);
  }
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    if (doc.getPageCount() === 0) throw new Error('0 trang');
    return doc;
  } catch (e) {
    const encrypted = /encrypt/i.test((e as Error).message);
    throw new AppError(
      'FILE_CORRUPT',
      encrypted
        ? `"${fileName}" được đặt mật khẩu. Hãy gỡ mật khẩu rồi tải lại.`
        : `Không mở được "${fileName}": file PDF bị hỏng.`,
      { cause: e },
    );
  }
}

/**
 * Chia PDF thành nhiều phần, mỗi phần tối đa `pagesPerChunk` trang
 * và không vượt quá `maxBytes`. Phần quá lớn sẽ được chia đôi tiếp.
 */
export async function splitPdf(
  source: PDFDocument,
  fileName: string,
  pagesPerChunk: number = CONFIG.pdfPagesPerChunk,
  maxBytes: number = CONFIG.maxInlineBytes,
): Promise<PdfChunk[]> {
  const total = source.getPageCount();
  if (total > CONFIG.maxPdfPages) {
    throw new AppError('FILE_TOO_LARGE', `"${fileName}" có ${total} trang, vượt giới hạn ${CONFIG.maxPdfPages} trang.`);
  }
  const chunks: PdfChunk[] = [];
  const build = async (start: number, end: number): Promise<void> => {
    const out = await PDFDocument.create();
    const indices = Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i);
    const pages = await out.copyPages(source, indices);
    pages.forEach((p) => out.addPage(p));
    const bytes = await out.save();
    if (bytes.byteLength > maxBytes) {
      if (start === end) {
        throw new AppError(
          'FILE_TOO_LARGE',
          `Trang ${start} của "${fileName}" quá nặng (${(bytes.byteLength / 1024 / 1024).toFixed(1)} MB). Hãy nén PDF rồi thử lại.`,
        );
      }
      const mid = Math.floor((start + end) / 2);
      await build(start, mid);
      await build(mid + 1, end);
      return;
    }
    chunks.push({ startPage: start, endPage: end, bytes });
  };
  for (let s = 1; s <= total; s += pagesPerChunk) {
    await build(s, Math.min(total, s + pagesPerChunk - 1));
  }
  return chunks;
}

/**
 * Thu nhỏ ảnh nếu vượt quá giới hạn gửi lên (chỉ chạy trong trình duyệt).
 * Cũng dùng để phát hiện ảnh hỏng: ảnh không giải mã được sẽ báo lỗi.
 */
export async function prepareImage(blob: Blob, fileName: string): Promise<{ blob: Blob; mimeType: string }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch (e) {
    throw new AppError('FILE_CORRUPT', `Không mở được ảnh "${fileName}": file bị hỏng.`, { cause: e });
  }
  if (blob.size <= CONFIG.maxInlineBytes) {
    bitmap.close();
    return { blob, mimeType: blob.type || 'image/jpeg' };
  }
  const scale = Math.sqrt(CONFIG.maxInlineBytes / blob.size) * 0.9;
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new AppError('FILE_CORRUPT', `Không xử lý được ảnh "${fileName}".`);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  return { blob: out, mimeType: 'image/jpeg' };
}
