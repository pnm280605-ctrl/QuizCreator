import { z } from 'zod';
import { db, newId } from '../db/db';
import { AppError } from '../lib/errors';
import { BLANK_MARKER, FORBIDDEN_OPTION_PATTERNS } from '../schemas/ai';
import { CognitiveSchema } from '../schemas/domain';
import type { Question, QuizMode, QuizRecord, QuizSettings } from '../schemas/domain';

/**
 * Định dạng file đề soạn sẵn (JSON), dùng để nạp đề vào app mà không cần gọi AI.
 * Mỗi câu ghi rõ nguồn (tên file, trang), đáp án và giải thích song ngữ.
 */
const text = z.string().trim().min(1);
const BilingualSchema = z.object({ en: text, vi: text });
const SourceSchema = z.object({ fileName: text, page: z.number().int().min(1) });

const Base = {
  explanation: BilingualSchema,
  source: SourceSchema,
  sourceQuote: z.string().default(''),
  cognitive: CognitiveSchema.default('nhớ'),
};

const McqSchema = z
  .object({
    type: z.literal('mcq'),
    question: text,
    options: z.tuple([text, text, text, text]),
    correctIndex: z.number().int().min(0).max(3),
    ...Base,
  })
  .superRefine((q, ctx) => {
    const keys = new Set(q.options.map((o) => o.toLowerCase()));
    if (keys.size !== 4) ctx.addIssue({ code: 'custom', message: 'Các phương án phải khác nhau.' });
    if (q.options.some((o) => FORBIDDEN_OPTION_PATTERNS.some((p) => p.test(o))))
      ctx.addIssue({ code: 'custom', message: 'Không dùng phương án kiểu "tất cả các ý trên".' });
  });

const FillSchema = z
  .object({
    type: z.literal('fill'),
    text: text,
    acceptedAnswers: z.array(text).min(1),
    ...Base,
  })
  .superRefine((q, ctx) => {
    if (q.text.split(BLANK_MARKER).length !== 2)
      ctx.addIssue({ code: 'custom', message: `Câu điền khuyết phải có đúng một chỗ trống "${BLANK_MARKER}".` });
  });

const ShortSchema = z.object({
  type: z.literal('short'),
  question: text,
  modelAnswer: text,
  keyPoints: z.array(text).min(1),
  ...Base,
});

export const QuizFileSchema = z.object({
  format: z.literal('quizcreator-quiz'),
  version: z.literal(1),
  title: text,
  language: z.enum(['en', 'vi']),
  timerMinutes: z.number().int().min(1).max(600).nullable().default(null),
  questions: z.array(z.discriminatedUnion('type', [McqSchema, FillSchema, ShortSchema])).min(1),
});
export type QuizFile = z.infer<typeof QuizFileSchema>;

function issuesToMessage(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((i) => {
      const path = i.path.map((p) => (typeof p === 'number' ? `#${p + 1}` : String(p))).join(' › ');
      return path ? `${path}: ${i.message}` : i.message;
    })
    .join('\n');
}

/** Đọc và kiểm tra nội dung file đề. Ném AppError nếu sai định dạng. */
export function parseQuizFile(raw: string): QuizFile {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new AppError('FILE_CORRUPT', 'File không phải JSON hợp lệ.');
  }
  const parsed = QuizFileSchema.safeParse(data);
  if (!parsed.success) {
    throw new AppError('FILE_CORRUPT', `File đề không đúng định dạng:\n${issuesToMessage(parsed.error)}`);
  }
  return parsed.data;
}

/** Chuyển file đề thành bản ghi đề và câu hỏi (chưa lưu). */
export function buildQuiz(file: QuizFile, now = Date.now()): { quiz: QuizRecord; questions: Question[] } {
  const quizId = newId();
  const questions: Question[] = file.questions.map((q, order) => {
    const base = {
      id: newId(),
      quizId,
      order,
      knowledgePointId: '',
      cognitive: q.cognitive,
      source: { documentId: '', fileName: q.source.fileName, page: q.source.page, kind: 'pdf' as const },
      explanation: q.explanation,
      sourceQuote: q.sourceQuote,
    };
    switch (q.type) {
      case 'mcq':
        return { ...base, type: 'mcq', question: q.question, options: q.options, correctIndex: q.correctIndex };
      case 'fill':
        return { ...base, type: 'fill', text: q.text, acceptedAnswers: q.acceptedAnswers };
      case 'short':
        return { ...base, type: 'short', question: q.question, modelAnswer: q.modelAnswer, keyPoints: q.keyPoints };
    }
  });

  const n = questions.length;
  const mcq = questions.filter((q) => q.type === 'mcq').length;
  const mode: QuizMode = mcq === n ? 'tracnghiem' : mcq === 0 ? 'tuluan' : 'ketHop';
  const pct = (c: string) => Math.round((questions.filter((q) => q.cognitive === c).length / n) * 100);
  const settings: QuizSettings = {
    mode,
    language: file.language,
    questionCount: n,
    mcqPercent: Math.round((mcq / n) * 100),
    difficulty: 'tuychinh',
    distribution: { nhớ: pct('nhớ'), hiểu: pct('hiểu'), 'vận dụng': pct('vận dụng') },
    documentIds: [],
    sections: [],
    timerMinutes: file.timerMinutes,
  };
  const quiz: QuizRecord = { id: quizId, title: file.title, settings, questionCount: n, createdAt: now };
  return { quiz, questions };
}

/** Nạp file đề vào IndexedDB. Trả về đề đã lưu. */
export async function importQuizFile(raw: string): Promise<QuizRecord> {
  const { quiz, questions } = buildQuiz(parseQuizFile(raw));
  await db.transaction('rw', [db.quizzes, db.questions], async () => {
    await db.quizzes.add(quiz);
    await db.questions.bulkAdd(questions);
  });
  return quiz;
}
