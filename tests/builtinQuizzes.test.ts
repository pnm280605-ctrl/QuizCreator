import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db/db';
import { retireQuizzes, seedQuizzes } from '../src/services/builtinQuizzes';
import { importQuizFile } from '../src/services/importQuiz';

const file = (title: string) =>
  JSON.stringify({
    format: 'quizcreator-quiz',
    version: 1,
    title,
    language: 'en',
    questions: [
      {
        type: 'fill', text: 'A ____ b.', acceptedAnswers: ['x'], explanation: { en: 'e', vi: 'v' },
        source: { fileName: 'f.pdf', page: 1 },
      },
    ],
  });

function memoryStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('đề có sẵn', () => {
  beforeEach(async () => {
    await db.quizzes.clear();
    await db.questions.clear();
    await db.attempts.clear();
  });

  it('xóa đề cũ chưa có bài làm, giữ đề cũ đã có bài làm', async () => {
    const a = await importQuizFile(file('Cũ A'));
    const b = await importQuizFile(file('Cũ B'));
    await importQuizFile(file('Khác'));
    await db.attempts.add({ id: 'x', quizId: b.id, answers: {}, results: {}, total: 0, startedAt: 0, submittedAt: 1, durationSeconds: null });
    expect(await retireQuizzes(['Cũ A', 'Cũ B'])).toBe(1);
    expect(await db.quizzes.get(a.id)).toBeUndefined();
    expect(await db.questions.where('quizId').equals(a.id).count()).toBe(0);
    expect((await db.quizzes.toArray()).map((q) => q.title).sort()).toEqual(['Cũ B', 'Khác']);
  });

  it('nạp một lần, đề 01 hiện trên cùng, không nạp lại sau khi xóa', async () => {
    const store = memoryStore();
    const entries = [
      { key: 'De_02.json', load: async () => file('Đề 02') },
      { key: 'De_01.json', load: async () => file('Đề 01') },
    ];
    expect(await seedQuizzes(entries, store)).toBe(2);
    const list = await db.quizzes.orderBy('createdAt').reverse().toArray();
    expect(list.map((q) => q.title)).toEqual(['Đề 01', 'Đề 02']);
    expect(await db.questions.count()).toBe(2);

    expect(await seedQuizzes(entries, store)).toBe(0);
    await db.quizzes.delete(list[0]!.id);
    expect(await seedQuizzes(entries, store)).toBe(0);
    expect(await db.quizzes.count()).toBe(1);
  });

  it('bỏ qua đề trùng tên với đề đã nhập tay', async () => {
    await importQuizFile(file('Đề 01'));
    expect(await seedQuizzes([{ key: 'De_01.json', load: async () => file('Đề 01') }], memoryStore())).toBe(0);
    expect(await db.quizzes.count()).toBe(1);
  });
});

describe('file đề có sẵn trong src/data/builtin', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { parseQuizFile } = await import('../src/services/importQuiz');
  const dir = new URL('../src/data/builtin/', import.meta.url);
  const names = readdirSync(dir).filter((f) => f.endsWith('.json'));
  it('có đề', () => expect(names.length).toBeGreaterThan(0));
  it.each(names)('%s hợp lệ, không có chương bị loại, chương trước giữa kỳ chỉ trắc nghiệm', (n) => {
    const quiz = parseQuizFile(readFileSync(new URL(n, dir), 'utf8'));
    const files = quiz.questions.map((q) => q.source.fileName);
    expect(files.some((f) => /^(Ch01|Ch05|Ch12|Ch10_6th)/.test(f))).toBe(false);
    // Chương trước giữa kỳ (Ch4, 6, 7, 8, 9) chỉ có trắc nghiệm.
    const before = quiz.questions.filter((q) => /^Ch0[46789]/.test(q.source.fileName));
    expect(before.every((q) => q.type === 'mcq')).toBe(true);
  });
});
