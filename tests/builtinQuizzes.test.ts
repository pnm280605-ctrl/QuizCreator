import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db/db';
import { seedQuizzes } from '../src/services/builtinQuizzes';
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
  it.each(names)('%s hợp lệ', (n) => {
    expect(() => parseQuizFile(readFileSync(new URL(n, dir), 'utf8'))).not.toThrow();
  });
});
