import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BilingualText, ErrorBox, sourceLabel } from '../components/common';
import { LETTERS, renderBlank, TYPE_LABEL } from '../components/QuestionView';
import { db } from '../db/db';
import { errorMessage } from '../lib/errors';
import type { AnswerValue, Question, QuestionResult, QuizLanguage, ShortQuestion } from '../schemas/domain';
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
          <div className="score-big" data-testid="score">{attempt.total.toLocaleString('vi-VN')}/10</div>
          <div className="muted small">
            Đúng hoàn toàn {correct}/{questions.length} câu
            {attempt.durationSeconds !== null && ` · Thời gian ${Math.floor(attempt.durationSeconds / 60)} phút ${attempt.durationSeconds % 60} giây`}
          </div>
        </div>
        <span className="spacer" />
        <Link className="btn" to={`/de/${attempt.quizId}`}>Làm lại</Link>
        <Link className="btn" to="/lich-su">Lịch sử</Link>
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

function ReviewItem({
  q,
  index,
  answer,
  result,
  language,
  onSelfGrade,
}: {
  q: Question;
  index: number;
  answer?: AnswerValue;
  result?: QuestionResult;
  language: QuizLanguage;
  onSelfGrade: (scores: number[]) => void;
}) {
  const score = result?.score ?? 0;
  const status = score >= 1 ? 'ok' : score > 0 ? '' : 'bad';
  return (
    <div className="card" data-testid="review-item" lang={language}>
      <div className="row small">
        <span className="muted">Câu {index + 1} · {TYPE_LABEL[q.type]} · {q.cognitive}</span>
        <span className="spacer" />
        <span className={`badge ${status}`}>{formatScore(score)}/1 điểm</span>
      </div>

      {q.type === 'mcq' && (
        <>
          <p><strong>{q.question}</strong></p>
          {q.options.map((opt, i) => {
            const chosen = answer?.type === 'mcq' && answer.selectedIndex === i;
            const cls = i === q.correctIndex ? 'correct' : chosen ? 'wrong' : '';
            return (
              <div key={i} className={`option ${cls}`}>
                <span><strong>{LETTERS[i]}.</strong> {opt}</span>
                <span className="spacer" />
                {i === q.correctIndex && <span className="badge ok">Đáp án đúng</span>}
                {chosen && <span className="badge info">Bạn chọn</span>}
              </div>
            );
          })}
          {(answer?.type !== 'mcq' || answer.selectedIndex === null) && <p className="muted small">Bạn chưa chọn đáp án.</p>}
        </>
      )}

      {q.type === 'fill' && (
        <>
          <p><strong>{renderBlank(q.text)}</strong></p>
          <p>Bạn trả lời: <strong>{answer?.type === 'fill' && answer.text.trim() ? answer.text : '(bỏ trống)'}</strong></p>
          <p>Đáp án chấp nhận: {q.acceptedAnswers.join(' / ')}</p>
        </>
      )}

      {q.type === 'short' && (
        <>
          <p><strong>{q.question}</strong></p>
          <p className="pre">Bạn trả lời: {answer?.type === 'short' && answer.text.trim() ? answer.text : '(bỏ trống)'}</p>
          <p><strong>Đáp án mẫu:</strong> {q.modelAnswer}</p>
          {result?.gradingError && <div className="alert error">Lỗi khi chấm: {result.gradingError}</div>}
          {result?.gradingError || result?.selfGraded ? (
            <SelfGrade q={q} result={result} onSave={onSelfGrade} />
          ) : (
            <table className="simple small">
              <thead>
                <tr><th>Ý chính</th><th>Điểm</th><th>Nhận xét</th></tr>
              </thead>
              <tbody>
                {q.keyPoints.map((k, i) => {
                  const s = result?.keyPointScores?.[i];
                  return (
                    <tr key={i}>
                      <td>{k}</td>
                      <td>{s ? formatScore(s.score) : '–'}</td>
                      <td>{s?.comment ?? ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {result?.feedback && <BilingualText label="Nhận xét" value={result.feedback} first={language} />}
        </>
      )}

      <BilingualText label="Giải thích" value={q.explanation} first={language} />
      <div className="quote small">“{q.sourceQuote}”</div>
      <div className="small muted" style={{ marginTop: '0.3rem' }}>Nguồn: {sourceLabel(q.source)}</div>
    </div>
  );
}

const SELF_OPTIONS: Array<[number, string]> = [
  [0, 'Không có'],
  [0.5, 'Một phần'],
  [1, 'Đủ ý'],
];

/** Tự chấm câu trả lời ngắn theo từng ý chính, so với đáp án mẫu. */
function SelfGrade({ q, result, onSave }: { q: ShortQuestion; result?: QuestionResult; onSave: (scores: number[]) => void }) {
  const [scores, setScores] = useState<number[]>(() =>
    q.keyPoints.map((_, i) => (result?.selfGraded ? (result.keyPointScores?.[i]?.score ?? 0) : 0)),
  );
  return (
    <div className="self-grade" data-testid="self-grade">
      <p className="small">
        <strong>Tự chấm:</strong> so câu trả lời của bạn với từng ý chính, mỗi ý 0 / 0,5 / 1 điểm.
        {result?.selfGraded && <span className="badge ok" style={{ marginLeft: '0.5rem' }}>Đã tự chấm</span>}
      </p>
      <table className="simple small">
        <thead>
          <tr><th>Ý chính</th><th>Bài của bạn có ý này?</th></tr>
        </thead>
        <tbody>
          {q.keyPoints.map((k, i) => (
            <tr key={i}>
              <td>{k}</td>
              <td>
                <div className="row" role="radiogroup" aria-label={`Ý ${i + 1}`}>
                  {SELF_OPTIONS.map(([v, label]) => (
                    <label key={v} className="small">
                      <input
                        type="radio"
                        name={`self-${q.id}-${i}`}
                        checked={scores[i] === v}
                        onChange={() => setScores((old) => old.map((x, j) => (j === i ? v : x)))}
                      />{' '}
                      {label}
                    </label>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="primary" onClick={() => onSave(scores)}>Lưu điểm tự chấm</button>
    </div>
  );
}

function formatScore(n: number): string {
  return (Math.round(n * 100) / 100).toLocaleString('vi-VN');
}
