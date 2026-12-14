/**
 * Chuẩn hóa chuỗi để so khớp đáp án điền khuyết.
 */

/** Bỏ dấu tiếng Việt (kể cả đ/Đ). */
export function stripDiacritics(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Chuẩn hóa: Unicode NFC, chữ thường, bỏ dấu câu và ký hiệu Markdown (* # | ` ~ >),
 * gộp khoảng trắng. Giữ nguyên dấu tiếng Việt.
 */
export function normalizeAnswer(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[“”"'‘’`´*#|~>]/g, '')
    .replace(/[.,;:!?()[\]{}«»…–—\-_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chuẩn hóa và bỏ dấu, dùng để so khớp lỏng (có / không dấu). */
export function normalizeLoose(s: string): string {
  return stripDiacritics(normalizeAnswer(s));
}

/** Bỏ mạo từ tiếng Anh ở đầu (the / a / an) nếu sau nó còn từ khác. */
export function stripLeadingArticle(normalized: string): string {
  return normalized.replace(/^(the|an|a) (?=\S)/, '');
}

/** Dạng dùng để so khớp đáp án điền khuyết. */
export function answerKey(s: string): string {
  return stripLeadingArticle(normalizeLoose(s));
}

/**
 * Câu trả lời điền khuyết đúng nếu trùng một đáp án chấp nhận sau khi chuẩn hóa:
 * không phân biệt hoa/thường, có/không dấu, dấu câu, khoảng trắng thừa,
 * và mạo từ tiếng Anh ở đầu ("the mitochondria" = "mitochondria").
 */
export function matchesAnswer(answer: string, accepted: readonly string[]): boolean {
  const a = answerKey(answer);
  if (!a) return false;
  return accepted.some((acc) => answerKey(acc) === a);
}
