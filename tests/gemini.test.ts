import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const generateContent = vi.fn();
vi.mock('@google/genai', async (orig) => {
  const actual = await orig<typeof import('@google/genai')>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = { generateContent };
    },
  };
});
const keyState = { key: 'test-key' as string | null };
vi.mock('../src/lib/apiKey', () => ({ getApiKey: () => keyState.key }));
vi.mock('../src/config', async (orig) => {
  const actual = await orig<typeof import('../src/config')>();
  return { ...actual, CONFIG: { ...actual.CONFIG, retryBaseDelayMs: 1 } };
});

const { generateJson } = await import('../src/services/gemini');
const { ApiError } = await import('@google/genai');

const schema = z.object({ n: z.number() });
const reply = (text: string, finishReason = 'STOP') => ({ text, candidates: [{ finishReason }] });

describe('generateJson', () => {
  beforeEach(() => {
    generateContent.mockReset();
    keyState.key = 'test-key';
  });

  it('trả về dữ liệu hợp lệ', async () => {
    generateContent.mockResolvedValueOnce(reply('{"n": 1}'));
    await expect(generateJson({ system: '', parts: [], schema })).resolves.toEqual({ n: 1 });
  });

  it('sinh lại khi JSON sai schema, kèm mô tả lỗi', async () => {
    generateContent.mockResolvedValueOnce(reply('{"n": "abc"}')).mockResolvedValueOnce(reply('{"n": 2}'));
    await expect(generateJson({ system: '', parts: [], schema })).resolves.toEqual({ n: 2 });
    const secondParts = generateContent.mock.calls[1]![0].contents[0].parts;
    expect(secondParts.at(-1).text).toContain('KHÔNG hợp lệ');
  });

  it('báo lỗi sau khi sinh lại quá số lần cho phép', async () => {
    generateContent.mockResolvedValue(reply('không phải json'));
    await expect(generateJson({ system: '', parts: [], schema })).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
    expect(generateContent).toHaveBeenCalledTimes(3);
  });

  it('thử lại khi gặp giới hạn tốc độ 429', async () => {
    generateContent
      .mockRejectedValueOnce(new ApiError({ status: 429, message: 'RESOURCE_EXHAUSTED' }))
      .mockResolvedValueOnce(reply('{"n": 3}'));
    const progress: string[] = [];
    await expect(generateJson({ system: '', parts: [], schema, onProgress: (m) => progress.push(m) })).resolves.toEqual({ n: 3 });
    expect(progress.join(' ')).toMatch(/giới hạn tốc độ/);
  });

  it('thử lại khi mất mạng', async () => {
    generateContent.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(reply('{"n": 4}'));
    await expect(generateJson({ system: '', parts: [], schema })).resolves.toEqual({ n: 4 });
  });

  it('không thử lại khi API key sai', async () => {
    generateContent.mockRejectedValue(new ApiError({ status: 400, message: 'API key not valid. Please pass a valid API key.' }));
    await expect(generateJson({ system: '', parts: [], schema })).rejects.toMatchObject({ code: 'INVALID_API_KEY' });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('báo chưa nhập key', async () => {
    keyState.key = null;
    await expect(generateJson({ system: '', parts: [], schema })).rejects.toMatchObject({ code: 'NO_API_KEY' });
  });

  it('phản hồi bị cắt (MAX_TOKENS) thì sinh lại', async () => {
    generateContent.mockResolvedValueOnce(reply('{"n":', 'MAX_TOKENS')).mockResolvedValueOnce(reply('{"n": 5}'));
    await expect(generateJson({ system: '', parts: [], schema })).resolves.toEqual({ n: 5 });
  });

  it('kiểm tra bổ sung (extraCheck) không đạt thì sinh lại', async () => {
    generateContent.mockResolvedValueOnce(reply('{"n": -1}')).mockResolvedValueOnce(reply('{"n": 6}'));
    const r = await generateJson({ system: '', parts: [], schema, extraCheck: (d) => (d.n < 0 ? 'n âm' : null) });
    expect(r).toEqual({ n: 6 });
  });
});
