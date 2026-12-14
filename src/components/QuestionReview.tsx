import { useState } from 'react';
import type { AnswerValue, Question, QuestionResult, QuizLanguage, ShortQuestion } from '../schemas/domain';
import { BilingualText, sourceLabel } from './common';
import { LETTERS, renderBlank, TYPE_LABEL } from './QuestionView';

/** Đáp án, điểm và giải thích của một câu (dùng khi làm bài và ở trang kết quả). */
export function ReviewItem({
  q,
  index,
  answer,
  result,
  language,
  onSelfGrade,
  pending = false,
  inQuiz = false,
}: {
  q: Question;
  index: number;
  answer?: AnswerValue;
  result?: QuestionResult;
  language: QuizLanguage;
  onSelfGrade: (scores: number[]) => void;
  /** Câu trả lời ngắn chưa có điểm (đang làm bài): hiện ô tự chấm, chưa hiện điểm. */
  pending?: boolean;
  /** Đang làm bài (chưa nộp). */
  inQuiz?: boolean;
}) {
  const score = result?.score ?? 0;
  const status = score >= 1 ? 'ok' : score > 0 ? '' : 'bad';
  return (
    <div className="card" data-testid="review-item" lang={language}>
      <div className="row small">
        <span className="muted">Câu {index + 1} · {TYPE_LABEL[q.type]} · {q.cognitive}</span>
        <span className="spacer" />
        {pending ? (
          <span className="badge">Chưa chấm</span>
        ) : (
          <span className={`badge ${status}`} data-testid="question-score">{formatScore(score)}/1 điểm</span>
        )}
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
          {pending || result?.gradingError || result?.selfGraded ? (
            <SelfGrade q={q} result={result} onSave={onSelfGrade} inQuiz={inQuiz} />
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
function SelfGrade({
  q,
  result,
  onSave,
  inQuiz,
}: {
  q: ShortQuestion;
  result?: QuestionResult;
  onSave: (scores: number[]) => void;
  inQuiz: boolean;
}) {
  const [scores, setScores] = useState<number[]>(() =>
    q.keyPoints.map((_, i) => (result?.selfGraded ? (result.keyPointScores?.[i]?.score ?? 0) : 0)),
  );
  return (
    <div className="self-grade" data-testid="self-grade">
      <p className="small">
        <strong>Tự chấm:</strong> so câu trả lời của bạn với từng ý chính, mỗi ý 0 / 0,5 / 1 điểm.
        {inQuiz && ' Nếu không tự chấm, câu này sẽ được Gemini chấm khi nộp bài (cần API key).'}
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
