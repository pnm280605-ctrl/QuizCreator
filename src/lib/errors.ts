export type AppErrorCode =
  | 'NO_API_KEY'
  | 'INVALID_API_KEY'
  | 'PERMISSION'
  | 'RATE_LIMIT'
  | 'NETWORK'
  | 'SERVER'
  | 'BAD_REQUEST'
  | 'FILE_TOO_LARGE'
  | 'FILE_TYPE'
  | 'FILE_CORRUPT'
  | 'UNREADABLE'
  | 'TOO_SHORT'
  | 'NOT_ENOUGH_CONTENT'
  | 'INVALID_OUTPUT'
  | 'BLOCKED'
  | 'CANCELLED';

/** Lỗi có thông báo tiếng Việt để hiển thị thẳng cho người dùng. */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly retryable: boolean;
  constructor(code: AppErrorCode, message: string, options?: { retryable?: boolean; cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = 'AppError';
    this.code = code;
    this.retryable = options?.retryable ?? false;
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof AppError) return e.message;
  if (e instanceof Error) return e.message;
  return String(e);
}
