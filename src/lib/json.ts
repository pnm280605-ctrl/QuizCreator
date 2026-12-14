import type { z } from 'zod';

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Lấy JSON từ văn bản model trả về (chấp nhận cả khi bị bọc trong ```json ... ```),
 * rồi validate bằng schema Zod.
 */
export function parseAndValidate<T>(text: string, schema: z.ZodType<T>): ValidationResult<T> {
  const raw = extractJsonText(text);
  if (raw === null) return { ok: false, error: 'Phản hồi không chứa JSON.' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return { ok: false, error: `JSON không hợp lệ: ${(e as Error).message}` };
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issues = result.error.issues
      .slice(0, 8)
      .map((i) => `${i.path.join('.') || '(gốc)'}: ${i.message}`)
      .join('; ');
    return { ok: false, error: `Sai schema: ${issues}` };
  }
  return { ok: true, data: result.data };
}

export function extractJsonText(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced?.[1]) return fenced[1].trim();
  const start = trimmed.search(/[[{]/);
  if (start < 0) return null;
  const open = trimmed[start];
  const end = trimmed.lastIndexOf(open === '{' ? '}' : ']');
  if (end <= start) return null;
  return trimmed.slice(start, end + 1);
}
