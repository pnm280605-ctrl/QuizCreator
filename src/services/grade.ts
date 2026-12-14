import { db, newId } from '../db/db';
import { errorMessage } from '../lib/errors';
import { gradeAuto, isBlank, shortScoreFromKeyPoints, totalOnTen } from '../lib/grading';
import { gradeSystem, gradeUserPrompt } from '../prompts/grade';
import { GradingOutputSchema } from '../schemas/ai';
import type { AnswerValue, AttemptRecord, Question, QuestionResult, QuizLanguage, ShortQuestion } from '../schemas/domain';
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

/** Chấm cả bài: tự động trên trình duyệt, câu tự luận ngắn gọi Gemini. */
export async function gradeAttempt(
  questions: Question[],
  answers: Record<string, AnswerValue>,
  language: QuizLanguage,
  onProgress: (msg: string) => void,
): Promise<Record<string, QuestionResult>> {
  const results: Record<string, QuestionResult> = {};
  const shorts = questions.filter((q): q is ShortQuestion => q.type === 'short');
  for (const q of questions) {
    const r = gradeAuto(q, answers[q.id]);
    if (r) results[q.id] = r;
  }
  for (const [i, q] of shorts.entries()) {
    onProgress(`Đang chấm câu tự luận ${i + 1}/${shorts.length}…`);
    try {
      results[q.id] = await gradeShort(q, answers[q.id], language);
    } catch (e) {
      results[q.id] = { questionId: q.id, score: 0, correct: false, gradingError: errorMessage(e) };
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
  const attempt: AttemptRecord = {
    id: newId(),
    quizId,
    answers,
    results,
    total: totalOnTen(Object.values(results), questions.length),
    startedAt,
    submittedAt,
    durationSeconds: Math.round((submittedAt - startedAt) / 1000),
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
  const updated = { ...attempt, results, total: totalOnTen(Object.values(results), questions.length) };
  await db.attempts.put(updated);
  return updated;
}
