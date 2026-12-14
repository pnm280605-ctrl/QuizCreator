import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/lib/errors';
import type { AttemptRecord, McqQuestion, ShortQuestion } from '../src/schemas/domain';

// Giả lập Gemini bằng hàm thường (không dùng vi.fn để lỗi ném ra không bị coi là chưa xử lý).
let impl: () => Promise<unknown> = async () => ({});
let calls = 0;
vi.mock('../src/services/gemini', () => ({
  generateJson: () => {
    calls++;
    return impl();
  },
}));
const { applySelfGrade, gradeAttempt, selfGradeResult } = await import('../src/services/grade');

const base = {
  quizId: 'z', knowledgePointId: '', cognitive: 'hiểu' as const, explanation: { en: 'e', vi: 'v' }, sourceQuote: '',
  source: { documentId: '', fileName: 'f.pdf', page: 1, kind: 'pdf' as const },
};
const mcq: McqQuestion = { ...base, id: 'm', order: 0, type: 'mcq', question: 'Q', options: ['a', 'b', 'c', 'd'], correctIndex: 0 };
const short = (id: string, order: number): ShortQuestion => ({
  ...base, id, order, type: 'short', question: 'Explain', modelAnswer: 'M', keyPoints: ['k1', 'k2'],
});

describe('tự chấm câu trả lời ngắn', () => {
  it('tính điểm theo ý chính và cập nhật tổng điểm', () => {
    const s = short('s', 1);
    const attempt: AttemptRecord = {
      id: 'a', quizId: 'z', answers: {}, startedAt: 0, submittedAt: 1, durationSeconds: 1, total: 50,
      results: { m: { questionId: 'm', score: 1, correct: true }, s: { questionId: 's', score: 0, correct: false, gradingError: 'quota' } },
    };
    const up = applySelfGrade(attempt, [mcq, s], s, [1, 0.5]);
    expect(up.results.s).toMatchObject({ score: 0.75, correct: false, selfGraded: true });
    expect(up.results.s!.gradingError).toBeUndefined();
    expect(up.total).toBe(87.5);
    // Giá trị lạ bị coi là 0
    expect(applySelfGrade(attempt, [mcq, s], s, [7, 1]).results.s!.score).toBe(0.5);
  });
});

describe('chấm bài khi Gemini lỗi', () => {
  beforeEach(() => {
    calls = 0;
  });

  it('dừng gọi API sau lỗi hết hạn mức, các câu còn lại chờ tự chấm', async () => {
    impl = async () => {
      throw new AppError('RATE_LIMIT', 'Hết hạn mức', { retryable: true });
    };
    const qs = [short('s1', 0), short('s2', 1), short('s3', 2)];
    const answers = Object.fromEntries(qs.map((q) => [q.id, { type: 'short' as const, text: 'my answer' }]));
    const res = await gradeAttempt(qs, answers, 'en', () => {});
    expect(calls).toBe(1);
    expect(qs.every((q) => res[q.id]!.gradingError === 'Hết hạn mức')).toBe(true);
  });

  it('lỗi mạng không dừng các câu sau', async () => {
    impl = async () => {
      if (calls === 1) throw new AppError('NETWORK', 'Mất mạng', { retryable: true });
      return { keyPoints: [{ keyPoint: 'k1', score: 1, comment: '' }, { keyPoint: 'k2', score: 1, comment: '' }], feedbackEn: 'ok', feedbackVi: 'ok' };
    };
    const qs = [short('s1', 0), short('s2', 1)];
    const answers = Object.fromEntries(qs.map((q) => [q.id, { type: 'short' as const, text: 'x' }]));
    const res = await gradeAttempt(qs, answers, 'en', () => {});
    expect(res.s1!.gradingError).toBe('Mất mạng');
    expect(res.s2!.score).toBe(1);
  });

  it('câu đã tự chấm lúc làm bài thì không gọi Gemini', async () => {
    impl = async () => {
      throw new AppError('RATE_LIMIT', 'Hết hạn mức', { retryable: true });
    };
    const s1 = short('s1', 1);
    const answers = { m: { type: 'mcq' as const, selectedIndex: 0 }, s1: { type: 'short' as const, text: 'x' } };
    const res = await gradeAttempt([mcq, s1], answers, 'en', () => {}, { s1: selfGradeResult(s1, [1, 1]) });
    expect(calls).toBe(0);
    expect(res.m!.score).toBe(1);
    expect(res.s1).toMatchObject({ score: 1, selfGraded: true });
  });
});
