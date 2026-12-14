import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../src/db/db';
import { gradeFill } from '../src/lib/grading';
import { buildQuiz, importQuizFile, parseQuizFile } from '../src/services/importQuiz';

const ex = { en: 'Because…', vi: 'Vì…' };
const src = { fileName: 'Ch11.pdf', page: 4 };

function file(questions: unknown[], extra: Record<string, unknown> = {}) {
  return JSON.stringify({ format: 'quizcreator-quiz', version: 1, title: 'PM', language: 'en', questions, ...extra });
}
const mcq = { type: 'mcq', question: 'Q?', options: ['A1', 'B1', 'C1', 'D1'], correctIndex: 2, explanation: ex, source: src };
const fill = { type: 'fill', text: 'The ____ matrix', acceptedAnswers: ['Ansoff'], explanation: ex, source: src, cognitive: 'hiểu' };

describe('nhập đề từ file JSON', () => {
  it('đọc file hợp lệ và dựng đề kết hợp', () => {
    const { quiz, questions } = buildQuiz(parseQuizFile(file([mcq, fill], { timerMinutes: 30 })));
    expect(quiz.questionCount).toBe(2);
    expect(quiz.settings.mode).toBe('ketHop');
    expect(quiz.settings.mcqPercent).toBe(50);
    expect(quiz.settings.timerMinutes).toBe(30);
    expect(quiz.settings.distribution).toEqual({ nhớ: 50, hiểu: 50, 'vận dụng': 0 });
    expect(questions[0]).toMatchObject({ type: 'mcq', correctIndex: 2, order: 0, quizId: quiz.id });
    expect(questions[1]!.source).toMatchObject({ fileName: 'Ch11.pdf', page: 4, kind: 'pdf' });
    const q = questions[1]!;
    if (q.type !== 'fill') throw new Error('sai loại');
    expect(gradeFill(q, { type: 'fill', text: 'ansoff' }).correct).toBe(true);
  });

  it('báo lỗi khi không phải JSON', () => {
    expect(() => parseQuizFile('{oops')).toThrow(/JSON/);
  });

  it('báo lỗi khi sai định dạng, nêu vị trí câu', () => {
    expect(() => parseQuizFile(file([mcq, { ...fill, text: 'No blank' }]))).toThrow(/#2/);
    expect(() => parseQuizFile(file([{ ...mcq, options: ['A', 'A', 'B', 'C'] }]))).toThrow(/khác nhau/);
    expect(() => parseQuizFile(file([{ ...mcq, options: ['A', 'B', 'C', 'All of the above'] }]))).toThrow();
    expect(() => parseQuizFile(file([{ ...mcq, explanation: { en: 'x' } }]))).toThrow();
    expect(() => parseQuizFile(JSON.stringify({ format: 'khac', version: 1 }))).toThrow();
  });

  it('lưu đề vào IndexedDB', async () => {
    const quiz = await importQuizFile(file([mcq, fill]));
    expect(await db.quizzes.get(quiz.id)).toBeTruthy();
    expect(await db.questions.where('quizId').equals(quiz.id).count()).toBe(2);
  });
});
