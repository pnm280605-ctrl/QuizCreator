import { db, newId } from '../db/db';
import { AppError, errorMessage } from '../lib/errors';
import { gradeAuto, isBlank, shortScoreFromKeyPoints, totalScore } from '../lib/grading';
import { gradeSystem, gradeUserPrompt } from '../prompts/grade';
import { GradingOutputSchema } from '../schemas/ai';
import type {
  AnswerValue,
  AttemptRecord,
  KeyPointScore,
  Question,
  QuestionResult,
  QuizLanguage,
  ShortQuestion,
} from '../schemas/domain';
import { generateJson } from './gemini';

/** Chấm câu tự luận ngắn bằng Gemini. Câu bỏ trống được 0 điểm, không gọi API. */
export async function gradeShort(
  q: ShortQuestion,
  answer: AnswerValue | undefined,
  language: QuizLanguage,
): Promise<QuestionResult> {
  if (isBlank(answer) || answer?.type !== 'short') {
    return {
      questionId: q.id,
      score: 0,
      correct: false,
      keyPointScores: q.keyPoints.map((k) => ({
        keyPoint: k,
        score: 0,
        comment: language === 'en' ? 'Not answered.' : 'Chưa trả lời.',
      })),
      feedback: { en: 'You did not answer this question.', vi: 'Bạn chưa trả lời câu này.' },
    };
  }
  const out = await generateJson({
    system: gradeSystem(language),
    parts: [{ text: gradeUserPrompt(q.question, q.modelAnswer, q.keyPoints, answer.text) }],
    schema: GradingOutputSchema,
    extraCheck: (d) => (d.keyPoints.length === q.keyPoints.length ? null : `Phải chấm đủ ${q.keyPoints.length} ý chính.`),
  });
  const keyPointScores = q.keyPoints.map((k, i) => ({
    keyPoint: k,
    score: out.keyPoints[i]?.score ?? 0,
    comment: out.keyPoints[i]?.comment ?? '',
  }));
  const score = shortScoreFromKeyPoints(keyPointScores, q.keyPoints.length);
  return { questionId: q.id, score, correct: score >= 1, keyPointScores, feedback: { en: out.feedbackEn, vi: out.feedbackVi } };
}

const FATAL_CODES = new Set(['NO_API_KEY', 'INVALID_API_KEY', 'PERMISSION', 'RATE_LIMIT']);

/**
 * Chấm cả bài: trắc nghiệm, điền khuyết chấm trên trình duyệt; câu trả lời ngắn
 * dùng điểm tự chấm trong lúc làm bài (`selfGraded`) nếu có, còn lại gọi Gemini.
 */
export async function gradeAttempt(
  questions: Question[],
  answers: Record<string, AnswerValue>,
  language: QuizLanguage,
  onProgress: (msg: string) => void,
  selfGraded: Record<string, QuestionResult> = {},
): Promise<Record<string, QuestionResult>> {
  const results: Record<string, QuestionResult> = {};
  const shorts = questions.filter((q): q is ShortQuestion => q.type === 'short' && !selfGraded[q.id]);
  for (const q of questions) {
    if (q.type === 'short' && selfGraded[q.id]) results[q.id] = selfGraded[q.id]!;
  }
  for (const q of questions) {
    const r = gradeAuto(q, answers[q.id]);
    if (r) results[q.id] = r;
  }
  // Lỗi không thể tự hết trong lúc chấm (chưa có key, key sai, hết hạn mức): dừng gọi API cho các câu còn lại.
  let fatal: string | null = null;
  for (const [i, q] of shorts.entries()) {
    if (fatal && !isBlank(answers[q.id])) {
      results[q.id] = { questionId: q.id, score: 0, correct: false, gradingError: fatal };
      continue;
    }
    onProgress(`Đang chấm câu tự luận ${i + 1}/${shorts.length}…`);
    try {
      results[q.id] = await gradeShort(q, answers[q.id], language);
    } catch (e) {
      const msg = errorMessage(e);
      results[q.id] = { questionId: q.id, score: 0, correct: false, gradingError: msg };
      if (e instanceof AppError && FATAL_CODES.has(e.code)) fatal = msg;
    }
  }
  return results;
}

export async function saveAttempt(
  quizId: string,
  questions: Question[],
  answers: Record<string, AnswerValue>,
  results: Record<string, QuestionResult>,
  startedAt: number,
): Promise<AttemptRecord> {
  const submittedAt = Date.now();
  // Không tính thời gian làm bài.
  const attempt: AttemptRecord = {
    id: newId(),
    quizId,
    answers,
    results,
    total: totalScore(Object.values(results), questions.length),
    startedAt,
    submittedAt,
    durationSeconds: null,
  };
  await db.attempts.add(attempt);
  return attempt;
}

/** Chấm lại các câu tự luận bị lỗi khi chấm (ví dụ do mất mạng). */
export async function regradeFailed(
  attempt: AttemptRecord,
  questions: Question[],
  language: QuizLanguage,
): Promise<AttemptRecord> {
  const results = { ...attempt.results };
  for (const q of questions) {
    if (q.type === 'short' && results[q.id]?.gradingError) {
      try {
        results[q.id] = await gradeShort(q, attempt.answers[q.id], language);
      } catch (e) {
        results[q.id] = { questionId: q.id, score: 0, correct: false, gradingError: errorMessage(e) };
      }
    }
  }
  const updated = { ...attempt, results, total: totalScore(Object.values(results), questions.length) };
  await db.attempts.put(updated);
  return updated;
}

/**
 * Người làm bài tự chấm một câu trả lời ngắn theo từng ý chính (0 / 0,5 / 1),
 * dùng khi không chấm được bằng Gemini. Trả về bài làm đã cập nhật điểm (chưa lưu).
 */
export function applySelfGrade(
  attempt: AttemptRecord,
  questions: Question[],
  question: ShortQuestion,
  scores: number[],
): AttemptRecord {
  const results = { ...attempt.results, [question.id]: selfGradeResult(question, scores) };
  return { ...attempt, results, total: totalScore(Object.values(results), questions.length) };
}

/** Kết quả một câu trả lời ngắn do người làm bài tự chấm; điểm mỗi ý ngoài {0, 0.5, 1} tính là 0. */
export function selfGradeResult(question: ShortQuestion, scores: readonly number[]): QuestionResult {
  const keyPointScores: KeyPointScore[] = question.keyPoints.map((k, i) => ({
    keyPoint: k,
    score: [0, 0.5, 1].includes(scores[i] ?? -1) ? scores[i]! : 0,
    comment: 'Tự chấm',
  }));
  const score = shortScoreFromKeyPoints(keyPointScores, question.keyPoints.length);
  return { questionId: question.id, score, correct: score >= 1, keyPointScores, selfGraded: true };
}

export async function saveSelfGrade(
  attempt: AttemptRecord,
  questions: Question[],
  question: ShortQuestion,
  scores: number[],
): Promise<AttemptRecord> {
  const updated = applySelfGrade(attempt, questions, question, scores);
  await db.attempts.put(updated);
  return updated;
}
