import type {
  AnswerValue,
  FillQuestion,
  KeyPointScore,
  McqQuestion,
  Question,
  QuestionResult,
} from '../schemas/domain';
import { matchesAnswer } from './normalize';

/** Chấm câu trắc nghiệm: đúng 1 điểm, sai hoặc bỏ trống 0 điểm. */
export function gradeMcq(q: McqQuestion, answer: AnswerValue | undefined): QuestionResult {
  const selected = answer?.type === 'mcq' ? answer.selectedIndex : null;
  const correct = selected === q.correctIndex;
  return { questionId: q.id, score: correct ? 1 : 0, correct };
}

/** Chấm câu điền khuyết bằng so khớp chuỗi sau chuẩn hóa. */
export function gradeFill(q: FillQuestion, answer: AnswerValue | undefined): QuestionResult {
  const text = answer?.type === 'fill' ? answer.text : '';
  const correct = matchesAnswer(text, q.acceptedAnswers);
  return { questionId: q.id, score: correct ? 1 : 0, correct };
}

/**
 * Điểm câu tự luận ngắn: trung bình điểm các ý chính (mỗi ý 0 / 0.5 / 1),
 * tức mỗi câu tối đa 1 điểm, chia đều cho các ý.
 */
export function shortScoreFromKeyPoints(scores: readonly KeyPointScore[], keyPointCount: number): number {
  if (keyPointCount <= 0) return 0;
  const sum = scores.slice(0, keyPointCount).reduce((acc, k) => acc + clampScore(k.score), 0);
  return round2(sum / keyPointCount);
}

function clampScore(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

/** Chấm tự động các câu chấm được trên trình duyệt (trắc nghiệm, điền khuyết). */
export function gradeAuto(q: Question, answer: AnswerValue | undefined): QuestionResult | null {
  if (q.type === 'mcq') return gradeMcq(q, answer);
  if (q.type === 'fill') return gradeFill(q, answer);
  return null;
}

/** Điểm tối đa của một bài. */
export const MAX_TOTAL = 100;

/** Tổng điểm quy về thang 100. */
export function totalScore(results: readonly QuestionResult[], questionCount: number): number {
  if (questionCount <= 0) return 0;
  const sum = results.reduce((acc, r) => acc + clampScore(r.score), 0);
  return round2((sum / questionCount) * MAX_TOTAL);
}

export function isBlank(answer: AnswerValue | undefined): boolean {
  if (!answer) return true;
  if (answer.type === 'mcq') return answer.selectedIndex === null;
  return answer.text.trim() === '';
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
