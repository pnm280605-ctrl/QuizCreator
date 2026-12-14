import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBox } from '../components/common';
import { ReviewItem } from '../components/QuestionReview';
import { QuestionInput } from '../components/QuestionView';
import { db } from '../db/db';
import { errorMessage } from '../lib/errors';
import { gradeAuto, isBlank } from '../lib/grading';
import type { AnswerValue, Question, QuestionResult, QuizLanguage } from '../schemas/domain';
import { gradeAttempt, saveAttempt, selfGradeResult } from '../services/grade';

/**
 * Làm bài không giới hạn thời gian. Mỗi câu có nút "Kiểm tra": khóa câu trả lời và
 * hiện ngay đúng/sai, đáp án, giải thích. Câu trả lời ngắn được tự chấm theo ý chính
 * (hoặc để Gemini chấm khi nộp bài).
 */
export function TakeQuizPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const quiz = useLiveQuery(async () => (await db.quizzes.get(id)) ?? null, [id]);
  const questions = useLiveQuery(() => db.questions.where('quizId').equals(id).sortBy('order'), [id]);
  const [view, setView] = useState<'all' | 'one'>('one');
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  /** Kết quả của các câu đã bấm "Kiểm tra" (câu trả lời ngắn: chỉ khi đã tự chấm). */
  const [checked, setChecked] = useState<Record<string, QuestionResult | null>>({});
  const [startedAt] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (quiz === undefined || questions === undefined) return <p>Đang tải…</p>;
  if (!quiz) return <p>Không tìm thấy đề. <Link to="/">Danh sách đề</Link></p>;

  const language = quiz.settings.language;
  const checkedResults = Object.values(checked).filter((r): r is QuestionResult => r !== null);
  const checkedCount = Object.keys(checked).length;
  const points = checkedResults.reduce((s, r) => s + r.score, 0);
  const q = questions[current];

  const check = (qq: Question) => setChecked((c) => ({ ...c, [qq.id]: gradeAuto(qq, answers[qq.id]) }));

  async function submit() {
    if (!questions || !quiz) return;
    setSubmitting(true);
    setError(null);
    try {
      const selfGraded: Record<string, QuestionResult> = {};
      for (const qq of questions) {
        const r = checked[qq.id];
        if (qq.type === 'short' && r) selfGraded[qq.id] = r;
      }
      const results = await gradeAttempt(questions, answers, language, setProgress, selfGraded);
      const attempt = await saveAttempt(id, questions, answers, results, startedAt);
      navigate(`/ket-qua/${attempt.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setSubmitting(false);
    }
  }

  const item = (qq: Question, i: number) => (
    <QuestionItem
      key={qq.id}
      q={qq}
      index={i}
      language={language}
      answer={answers[qq.id]}
      onAnswer={(v) => setAnswers((a) => ({ ...a, [qq.id]: v }))}
      isChecked={qq.id in checked}
      result={checked[qq.id] ?? undefined}
      onCheck={() => check(qq)}
      onSelfGrade={(scores) =>
        qq.type === 'short' && setChecked((c) => ({ ...c, [qq.id]: selfGradeResult(qq, scores) }))
      }
    />
  );

  return (
    <>
      <h1>{quiz.title}</h1>
      {quiz.note && <div className="alert warn">{quiz.note}</div>}
      <div className="card row" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
        <span data-testid="progress">
          Đã kiểm tra {checkedCount}/{questions.length} · Điểm {formatPoints(points)}/{checkedResults.length}
        </span>
        <span className="spacer" />
        <label className="row small">
          <input type="radio" checked={view === 'one'} onChange={() => setView('one')} /> Từng câu
        </label>
        <label className="row small">
          <input type="radio" checked={view === 'all'} onChange={() => setView('all')} /> Cả đề
        </label>
        <button
          className="primary"
          disabled={submitting}
          onClick={() => {
            const left = questions.length - checkedCount;
            if (left > 0 && !confirm(`Còn ${left} câu chưa kiểm tra. Vẫn nộp bài?`)) return;
            void submit();
          }}
        >
          {submitting ? 'Đang chấm…' : 'Nộp bài'}
        </button>
      </div>
      {submitting && <div className="alert info">{progress || 'Đang chấm bài…'}</div>}
      <ErrorBox error={error} />

      {view === 'all' && questions.map(item)}

      {view === 'one' && q && (
        <>
          <div className="qnav card">
            {questions.map((qq, i) => (
              <button key={qq.id} className={`${i === current ? 'current' : ''} ${navClass(qq, answers, checked)}`} onClick={() => setCurrent(i)}>
                {i + 1}
              </button>
            ))}
          </div>
          {item(q, current)}
          <div className="row">
            <button disabled={current === 0} onClick={() => setCurrent((c) => c - 1)}>← Câu trước</button>
            <span className="spacer" />
            <button disabled={current === questions.length - 1} onClick={() => setCurrent((c) => c + 1)}>Câu sau →</button>
          </div>
        </>
      )}
    </>
  );
}

function QuestionItem({
  q,
  index,
  language,
  answer,
  onAnswer,
  isChecked,
  result,
  onCheck,
  onSelfGrade,
}: {
  q: Question;
  index: number;
  language: QuizLanguage;
  answer: AnswerValue | undefined;
  onAnswer: (v: AnswerValue) => void;
  isChecked: boolean;
  result: QuestionResult | undefined;
  onCheck: () => void;
  onSelfGrade: (scores: number[]) => void;
}) {
  if (isChecked) {
    return (
      <ReviewItem
        q={q}
        index={index}
        answer={answer}
        result={result}
        language={language}
        onSelfGrade={onSelfGrade}
        pending={q.type === 'short' && !result}
        inQuiz
      />
    );
  }
  return (
    <>
      <QuestionInput q={q} index={index} value={answer} onChange={onAnswer} language={language} />
      <div className="row" style={{ marginTop: '-0.5rem', marginBottom: '1rem' }}>
        <button className="primary" onClick={onCheck}>
          {isBlank(answer) ? 'Xem đáp án' : 'Kiểm tra'}
        </button>
      </div>
    </>
  );
}

function navClass(q: Question, answers: Record<string, AnswerValue>, checked: Record<string, QuestionResult | null>): string {
  if (q.id in checked) {
    const r = checked[q.id];
    if (!r) return 'answered';
    return r.score >= 1 ? 'right' : r.score > 0 ? 'partial' : 'wrong';
  }
  return isBlank(answers[q.id]) ? '' : 'answered';
}

function formatPoints(n: number): string {
  return (Math.round(n * 100) / 100).toLocaleString('vi-VN');
}
