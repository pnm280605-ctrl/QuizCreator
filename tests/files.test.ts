import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { checkFile, loadPdf, sniffMime, splitPdf } from '../src/services/files';
import { quoteIsGrounded, stripOptionPrefix } from '../src/services/generate';
import { normalizeLoose } from '../src/lib/normalize';

async function makePdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([200, 200]).drawText(`Trang ${i + 1}`);
  return doc.save();
}

describe('kiểm tra file', () => {
  it('nhận PDF / JPG / PNG theo đuôi file', () => {
    expect(checkFile({ name: 'a.PDF', type: '', size: 10 })).toBe('application/pdf');
    expect(checkFile({ name: 'a.jpeg', type: '', size: 10 })).toBe('image/jpeg');
  });
  it('từ chối loại khác, file rỗng, file quá lớn', () => {
    expect(() => checkFile({ name: 'a.docx', type: 'application/msword', size: 10 })).toThrow(/chỉ hỗ trợ/);
    expect(() => checkFile({ name: 'a.pdf', type: 'application/pdf', size: 0 })).toThrow(/rỗng/);
    expect(() => checkFile({ name: 'a.pdf', type: 'application/pdf', size: 999e6 })).toThrow(/lớn hơn/);
  });
  it('nhận diện chữ ký file', () => {
    expect(sniffMime(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe('application/pdf');
    expect(sniffMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
    expect(sniffMime(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
  it('báo lỗi PDF hỏng', async () => {
    await expect(loadPdf(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 1, 2, 3]), 'x.pdf')).rejects.toThrow(/hỏng/);
    await expect(loadPdf(new Uint8Array([1, 2, 3]), 'x.pdf')).rejects.toThrow(/không phải file PDF/);
  });
});

describe('chia nhỏ PDF', () => {
  it('chia theo số trang, giữ số trang gốc', async () => {
    const pdf = await loadPdf(await makePdf(35), 'a.pdf');
    const chunks = await splitPdf(pdf, 'a.pdf', 15);
    expect(chunks.map((c) => [c.startPage, c.endPage])).toEqual([
      [1, 15],
      [16, 30],
      [31, 35],
    ]);
    const second = await PDFDocument.load(chunks[1]!.bytes);
    expect(second.getPageCount()).toBe(15);
  });
  it('chia đôi tiếp khi vượt giới hạn dung lượng', async () => {
    const pdf = await loadPdf(await makePdf(8), 'a.pdf');
    const oneChunk = await splitPdf(pdf, 'a.pdf', 8);
    const limit = Math.floor(oneChunk[0]!.bytes.byteLength * 0.7);
    const chunks = await splitPdf(pdf, 'a.pdf', 8, limit);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.bytes.byteLength <= limit)).toBe(true);
    expect(chunks[0]!.startPage).toBe(1);
    expect(chunks.at(-1)!.endPage).toBe(8);
  });
});

describe('đối chiếu trích dẫn với tài liệu', () => {
  const page3 = normalizeLoose('Lục lạp là bào quan thực hiện chức năng quang hợp ở tế bào thực vật.');
  const ctx = { pageText: new Map([[3, page3]]), fullText: page3 };
  it('khớp nguyên cụm', () => expect(quoteIsGrounded('lục lạp là bào quan thực hiện chức năng quang hợp', ctx, 3)).toBe(true));
  it('khớp gần đúng (khác vài từ)', () =>
    expect(quoteIsGrounded('Lục lạp là bào quan thực hiện quang hợp ở tế bào thực vật', ctx, 3)).toBe(true));
  it('trích dẫn bịa thì không khớp', () => expect(quoteIsGrounded('Ti thể tạo ra năng lượng ATP cho tế bào', ctx, 3)).toBe(false));
});

describe('stripOptionPrefix', () => {
  it('bỏ tiền tố A. / B)', () => {
    expect(stripOptionPrefix('A. Lục lạp')).toBe('Lục lạp');
    expect(stripOptionPrefix('b) Ti thể')).toBe('Ti thể');
    expect(stripOptionPrefix('ATP')).toBe('ATP');
  });
});

describe('trích dẫn khớp với đoạn có Markdown', () => {
  it('bỏ qua ** khi đối chiếu', () => {
    const t = normalizeLoose('Bào quan thực hiện hô hấp là **ti thể**.');
    expect(quoteIsGrounded('Bào quan thực hiện hô hấp là ti thể', { pageText: new Map([[1, t]]), fullText: t }, 1)).toBe(true);
  });
});
