import { ApiError, GoogleGenAI, type Part } from '@google/genai';
import type { z } from 'zod';
import { CONFIG } from '../config';
import { getApiKey } from '../lib/apiKey';
import { AppError } from '../lib/errors';
import { uint8ToBase64 } from '../lib/base64';
import { parseAndValidate } from '../lib/json';
import { toResponseSchema } from '../schemas/ai';

export type ProgressFn = (message: string) => void;

export interface JsonRequest<T> {
  /** Hướng dẫn hệ thống (system instruction). */
  system: string;
  /** Nội dung gửi kèm: văn bản, PDF, ảnh. */
  parts: Part[];
  schema: z.ZodType<T>;
  onProgress?: ProgressFn;
  signal?: AbortSignal;
  /** Kiểm tra bổ sung sau khi qua schema; trả về chuỗi lỗi nếu không đạt. */
  extraCheck?: (data: T) => string | null;
}

let cached: { key: string; client: GoogleGenAI } | null = null;

function client(): GoogleGenAI {
  const key = getApiKey();
  if (!key) {
    throw new AppError('NO_API_KEY', 'Chưa nhập Gemini API key. Vào trang Cài đặt để nhập key.');
  }
  if (cached?.key !== key) cached = { key, client: new GoogleGenAI({ apiKey: key }) };
  return cached.client;
}

/**
 * Gọi Gemini và nhận JSON đã validate theo schema.
 * - Lỗi mạng / 429 / 5xx: thử lại với độ trễ tăng dần.
 * - JSON sai schema: gửi lại kèm mô tả lỗi để model sửa (tối đa CONFIG.maxJsonRetries lần).
 */
export async function generateJson<T>(req: JsonRequest<T>): Promise<T> {
  const responseJsonSchema = toResponseSchema(req.schema);
  let lastError = '';
  for (let attempt = 0; attempt <= CONFIG.maxJsonRetries; attempt++) {
    const parts: Part[] = [...req.parts];
    if (lastError) {
      parts.push({
        text:
          `Lần trả lời trước KHÔNG hợp lệ: ${lastError}\n` +
          'Hãy trả lời lại, đúng schema JSON đã cho và tuân thủ mọi quy tắc.',
      });
      req.onProgress?.(`Kết quả chưa hợp lệ, đang yêu cầu sinh lại (lần ${attempt}/${CONFIG.maxJsonRetries})…`);
    }
    let text: string;
    try {
      text = await callWithRetry(
      () =>
        client().models.generateContent({
          model: CONFIG.model,
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction: req.system,
            responseMimeType: 'application/json',
            responseJsonSchema,
            maxOutputTokens: CONFIG.maxOutputTokens,
            abortSignal: req.signal,
          },
        }),
      req.onProgress,
      req.signal,
    );
    } catch (e) {
      if (e instanceof AppError && e.code === 'INVALID_OUTPUT') {
        lastError = `${e.message} Hãy trả lời ngắn gọn hơn.`;
        continue;
      }
      throw e;
    }
    const result = parseAndValidate(text, req.schema);
    if (result.ok) {
      const extra = req.extraCheck?.(result.data) ?? null;
      if (!extra) return result.data;
      lastError = extra;
    } else {
      lastError = result.error;
    }
  }
  throw new AppError('INVALID_OUTPUT', `Gemini trả về dữ liệu không hợp lệ sau nhiều lần thử. Chi tiết: ${lastError}`);
}

type GenerateResponse = Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>;

async function callWithRetry(
  fn: () => Promise<GenerateResponse>,
  onProgress?: ProgressFn,
  signal?: AbortSignal,
): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw new AppError('CANCELLED', 'Đã hủy.');
    try {
      const res = await fn();
      return readText(res);
    } catch (e) {
      const err = toAppError(e);
      if (!err.retryable || attempt >= CONFIG.maxNetworkRetries) throw err;
      const delay = CONFIG.retryBaseDelayMs * 2 ** attempt;
      onProgress?.(`${err.message} Thử lại sau ${Math.round(delay / 1000)} giây (lần ${attempt + 1}/${CONFIG.maxNetworkRetries})…`);
      await sleep(delay, signal);
    }
  }
}

function readText(res: GenerateResponse): string {
  const blocked = res.promptFeedback?.blockReason;
  if (blocked) {
    throw new AppError('BLOCKED', `Gemini từ chối xử lý nội dung này (lý do: ${blocked}).`);
  }
  const finish = res.candidates?.[0]?.finishReason;
  if (finish === 'SAFETY' || finish === 'PROHIBITED_CONTENT' || finish === 'BLOCKLIST') {
    throw new AppError('BLOCKED', `Gemini dừng trả lời do bộ lọc an toàn (${finish}).`);
  }
  if (finish === 'MAX_TOKENS') {
    throw new AppError('INVALID_OUTPUT', 'Phản hồi bị cắt do quá dài.');
  }
  return res.text ?? '';
}

export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  if (e instanceof DOMException && e.name === 'AbortError') return new AppError('CANCELLED', 'Đã hủy.');
  if (e instanceof ApiError) {
    const msg = e.message ?? '';
    const s = e.status;
    if (s === 400 && /api[_ ]?key/i.test(msg)) {
      return new AppError('INVALID_API_KEY', 'API key không hợp lệ. Kiểm tra lại key trong trang Cài đặt.', { cause: e });
    }
    if (s === 401 || s === 403) {
      return new AppError(
        'PERMISSION',
        'API key không có quyền dùng model này hoặc đã bị vô hiệu. Kiểm tra key và tên model trong cấu hình.',
        { cause: e },
      );
    }
    if (s === 404) {
      return new AppError('BAD_REQUEST', `Không tìm thấy model "${CONFIG.model}". Đổi tên model trong src/config.ts.`, { cause: e });
    }
    if (s === 413) {
      return new AppError('FILE_TOO_LARGE', 'Dữ liệu gửi đi quá lớn so với giới hạn của Gemini API.', { cause: e });
    }
    if (s === 429) {
      return new AppError('RATE_LIMIT', 'Đã chạm giới hạn tốc độ hoặc hạn mức miễn phí của Gemini API.', {
        cause: e,
        retryable: true,
      });
    }
    if (s >= 500) {
      return new AppError('SERVER', 'Máy chủ Gemini đang lỗi hoặc quá tải.', { cause: e, retryable: true });
    }
    return new AppError('BAD_REQUEST', `Gemini API báo lỗi (${s}): ${msg.slice(0, 300)}`, { cause: e });
  }
  if (e instanceof TypeError) {
    // fetch() ném TypeError khi mất mạng hoặc bị chặn.
    return new AppError('NETWORK', 'Lỗi mạng: không kết nối được tới Gemini API.', { cause: e, retryable: true });
  }
  return new AppError('NETWORK', `Lỗi không xác định: ${(e as Error)?.message ?? String(e)}`, { cause: e, retryable: true });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new AppError('CANCELLED', 'Đã hủy.'));
    });
  });
}

/** Chuyển Blob sang base64 (không có tiền tố data:). */
export async function blobToBase64(blob: Blob): Promise<string> {
  return uint8ToBase64(new Uint8Array(await blob.arrayBuffer()));
}
