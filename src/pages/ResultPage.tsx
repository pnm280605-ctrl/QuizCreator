import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorBox } from '../components/common';
import { ReviewItem } from '../components/QuestionReview';
import { db } from '../db/db';
import { errorMessage } from '../lib/errors';
import { MAX_TOTAL } from '../lib/grading';
import type { ShortQuestion } from '../schemas/domain';
import { regradeFailed, saveSelfGrade } from '../services/grade';

export function ResultPage() {
  const { id = '' } = useParams();
  const attempt = useLiveQuery(async () => (await db.attempts.get(id)) ?? null, [id]);
  const quiz = useLiveQuery(async () => (attempt ? ((await db.quizzes.get(attempt.quizId)) ?? null) : undefined), [attempt?.quizId]);
  const questions = useLiveQuery(
    () => (attempt ? db.questions.where('quizId').equals(attempt.quizId).sortBy('order') : []),
    [attempt?.quizId],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (attempt === null || (attempt && quiz === null)) return <p>Không tìm thấy bài làm.</p>;
  if (!attempt || !quiz || !questions) return <p>Đang tải…</p>;
  const language = quiz.settings.language;

  const failed = questions.filter((q) => attempt.results[q.id]?.gradingError);
  const correct = questions.filter((q) => (attempt.results[q.id]?.score ?? 0) >= 1).length;

  return (
    <>
      <h1>Kết quả: {quiz.title}</h1>
      <div className="card row">
        <div>
          <div className="score-big" data-testid="score">{attempt.total.toLocaleString('vi-VN')}/{MAX_TOTAL}</div>
          <div className="muted small">
            Đúng hoàn toàn {correct}/{questions.length} câu
          </div>
        </div>
        <span className="spacer" />
        <Link className="btn" to={`/de/${attempt.quizId}`}>Làm lại</Link>
        <Link className="btn" to="/">Danh sách đề</Link>
      </div>
      {failed.length > 0 && (
        <div className="alert warn row">
          {failed.length} câu trả lời ngắn chưa chấm được bằng Gemini (đang tạm tính 0 điểm). Bấm Chấm lại khi có key/hạn mức, hoặc tự chấm theo ý chính ở từng câu bên dưới.
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await regradeFailed(attempt, questions, language);
              } catch (e) {
                setError(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Đang chấm lại…' : 'Chấm lại'}
          </button>
        </div>
      )}
      <ErrorBox error={error} />
      {questions.map((q, i) => (
        <ReviewItem
          key={q.id}
          q={q}
          index={i}
          answer={attempt.answers[q.id]}
          result={attempt.results[q.id]}
          language={language}
          onSelfGrade={(scores) => void saveSelfGrade(attempt, questions, q as ShortQuestion, scores)}
        />
      ))}
    </>
  );
}
