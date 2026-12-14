import { db } from '../db/db';
import { buildQuiz, parseQuizFile } from './importQuiz';

/** Đề có sẵn trong app: mọi file .json trong src/data/builtin (tải khi cần, không nằm trong bundle chính). */
const BUILTIN = import.meta.glob<string>('../data/builtin/*.json', { query: '?raw', import: 'default' });

const SEEN_KEY = 'quizcreator.builtinSeeded';

export interface SeenStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Nạp các đề có sẵn vào IndexedDB, mỗi đề một lần trên mỗi trình duyệt.
 * Bỏ qua đề đã nạp trước đó (kể cả khi người dùng đã xóa nó) và đề trùng tên với đề đã nhập tay.
 * Trả về số đề vừa nạp.
 */
export async function seedQuizzes(
  entries: Array<{ key: string; load: () => Promise<string> }>,
  store: SeenStore,
  now = Date.now(),
): Promise<number> {
  const seen = new Set<string>(readSeen(store));
  const titles = new Set((await db.quizzes.toArray()).map((q) => q.title));
  const sorted = [...entries].sort((a, b) => a.key.localeCompare(b.key));
  let added = 0;
  for (const [i, e] of sorted.entries()) {
    if (seen.has(e.key)) continue;
    const file = parseQuizFile(await e.load());
    if (!titles.has(file.title)) {
      // Đề đầu danh sách có createdAt lớn nhất để hiện trên cùng.
      const { quiz, questions } = buildQuiz(file, now - i);
      await db.transaction('rw', [db.quizzes, db.questions], async () => {
        await db.quizzes.add(quiz);
        await db.questions.bulkAdd(questions);
      });
      titles.add(file.title);
      added++;
    }
    seen.add(e.key);
    store.setItem(SEEN_KEY, JSON.stringify([...seen]));
  }
  return added;
}

function readSeen(store: SeenStore): string[] {
  try {
    const v: unknown = JSON.parse(store.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

let running: Promise<number> | null = null;

/** Nạp đề có sẵn khi mở app (chỉ chạy một lần mỗi phiên). */
export function seedBuiltinQuizzes(): Promise<number> {
  running ??= seedQuizzes(
    Object.entries(BUILTIN).map(([path, load]) => ({ key: path.split('/').pop()!, load })),
    localStorage,
  ).catch((e: unknown) => {
    console.error('Không nạp được đề có sẵn', e);
    return 0;
  });
  return running;
}
