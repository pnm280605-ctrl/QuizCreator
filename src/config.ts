/**
 * Cấu hình chung. Đổi model hoặc giới hạn ở đây.
 */
export const CONFIG = {
  /** Model Gemini dùng cho mọi bước. Đổi tên model tại đây. */
  model: 'gemini-3.8-flash',

  /** Dung lượng tối đa của một file người dùng tải lên. */
  maxFileBytes: 50 * 1024 * 1024,

  /**
   * Dung lượng tối đa của phần dữ liệu gửi kèm trong một request (inline).
   * Đặt thấp hơn giới hạn request của Gemini API để còn chỗ cho prompt.
   */
  maxInlineBytes: 15 * 1024 * 1024,

  /** Số trang PDF tối đa trong một lần trích xuất. File dài hơn sẽ được chia nhỏ. */
  pdfPagesPerChunk: 15,

  /** Số trang PDF tối đa của một file. */
  maxPdfPages: 1000,

  /** Số ký tự nội dung tối đa gửi trong một lần lọc điểm kiến thức. */
  knowledgeCharsPerChunk: 40_000,

  /** Số câu hỏi sinh trong một request. */
  questionsPerBatch: 8,

  /** Số lần sinh lại khi JSON trả về sai schema. */
  maxJsonRetries: 2,

  /** Số lần thử lại khi gặp lỗi mạng / giới hạn tốc độ / lỗi máy chủ. */
  maxNetworkRetries: 4,

  /** Độ trễ ban đầu (ms) khi thử lại; tăng gấp đôi mỗi lần. */
  retryBaseDelayMs: 2_000,

  /** Số token đầu ra tối đa cho mỗi request. */
  maxOutputTokens: 32_768,

  /** Số ký tự tối thiểu của tài liệu để có thể tạo đề. */
  minDocumentChars: 200,
} as const;

export const ACCEPTED_MIME = {
  'application/pdf': 'pdf',
  'image/jpeg': 'image',
  'image/png': 'image',
} as const;

export type AcceptedMime = keyof typeof ACCEPTED_MIME;
