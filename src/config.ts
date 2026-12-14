/**
 * Cấu hình chung. Đổi model hoặc giới hạn ở đây.
 */
export const CONFIG = {
  /** Model Gemini dùng để chấm câu trả lời ngắn. Đổi tên model tại đây. */
  model: 'gemini-3.8-flash',

  /** Số lần gọi lại khi JSON trả về sai schema. */
  maxJsonRetries: 2,

  /** Số lần thử lại khi gặp lỗi mạng / giới hạn tốc độ / lỗi máy chủ. */
  maxNetworkRetries: 4,

  /** Độ trễ ban đầu (ms) khi thử lại; tăng gấp đôi mỗi lần. */
  retryBaseDelayMs: 2_000,

  /** Số token đầu ra tối đa cho mỗi request. */
  maxOutputTokens: 32_768,
} as const;
