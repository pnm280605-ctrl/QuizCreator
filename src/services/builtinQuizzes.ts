import { db, deleteQuiz } from '../db/db';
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

/**
 * Tên các đề có sẵn của các phiên bản cũ: bản đầu (có Ch1, Ch5, Ch10 6th, Ch12) và bản v2
 * (chương trước giữa kỳ còn tự luận). Xóa khỏi trình duyệt nếu chưa có bài làm;
 * đề đã có bài làm được giữ để không mất lịch sử.
 */
export const RETIRED_TITLES: readonly string[] = ['', ' v2'].flatMap((v) =>
  Array.from({ length: 10 }, (_, i) => `Product Management – Đề ${String(i + 1).padStart(2, '0')}${v} (35 TN + 15 TL)`),
);

/** Xóa các đề cũ chưa có bài làm. Trả về số đề đã xóa. */
export async function retireQuizzes(titles: readonly string[]): Promise<number> {
  const set = new Set(titles);
  let removed = 0;
  for (const quiz of await db.quizzes.toArray()) {
    if (!set.has(quiz.title)) continue;
    if ((await db.attempts.where('quizId').equals(quiz.id).count()) > 0) continue;
    await deleteQuiz(quiz.id);
    removed++;
  }
  return removed;
}

let running: Promise<number> | null = null;

/** Nạp đề có sẵn khi mở app (chỉ chạy một lần mỗi phiên). */
export function seedBuiltinQuizzes(): Promise<number> {
  running ??= retireQuizzes(RETIRED_TITLES)
    .then(() =>
      seedQuizzes(
        Object.entries(BUILTIN).map(([path, load]) => ({ key: path.split('/').pop()!, load })),
        localStorage,
      ),
    )
    .catch((e: unknown) => {
    console.error('Không nạp được đề có sẵn', e);
    return 0;
  });
  return running;
}
