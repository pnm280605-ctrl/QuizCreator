import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBox } from '../components/common';
import { QuestionInput } from '../components/QuestionView';
import { db } from '../db/db';
import { errorMessage } from '../lib/errors';
import { isBlank } from '../lib/grading';
import type { AnswerValue } from '../schemas/domain';
import { gradeAttempt, saveAttempt } from '../services/grade';

export function TakeQuizPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const quiz = useLiveQuery(async () => (await db.quizzes.get(id)) ?? null, [id]);
  const questions = useLiveQuery(() => db.questions.where('quizId').equals(id).sortBy('order'), [id]);
  const [view, setView] = useState<'all' | 'one'>('all');
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submittedRef = useRef(false);

  const deadline = quiz?.settings.timerMinutes ? startedAt + quiz.settings.timerMinutes * 60_000 : null;
  const remaining = deadline ? Math.max(0, Math.round((deadline - now) / 1000)) : null;

  const submit = useCallback(async () => {
    if (!questions || !quiz || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const results = await gradeAttempt(questions, answers, quiz!.settings.language, setProgress);
      const attempt = await saveAttempt(id, questions, answers, results, startedAt);
      navigate(`/ket-qua/${attempt.id}`);
    } catch (e) {
      submittedRef.current = false;
      setError(errorMessage(e));
      setSubmitting(false);
    }
  }, [questions, answers, quiz, id, startedAt, navigate]);

  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline]);

  useEffect(() => {
    if (remaining === 0) void submit(); // hết giờ: tự nộp bài
  }, [remaining, submit]);

  if (quiz === undefined || questions === undefined) return <p>Đang tải…</p>;
  if (!quiz) return <p>Không tìm thấy đề. <Link to="/lich-su">Lịch sử</Link></p>;

  const answered = questions.filter((q) => !isBlank(answers[q.id])).length;
  const setAnswer = (qid: string, v: AnswerValue) => setAnswers((a) => ({ ...a, [qid]: v }));
  const q = questions[current];

  return (
    <>
      <h1>{quiz.title}</h1>
      {quiz.note && <div className="alert warn">{quiz.note}</div>}
      <div className="card row" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
        <span>Đã làm {answered}/{questions.length}</span>
        {remaining !== null && (
          <span className={`timer ${remaining < 60 ? 'low' : ''}`}>
            ⏱ {String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}
          </span>
        )}
        <span className="spacer" />
        <label className="row small">
          <input type="radio" checked={view === 'all'} onChange={() => setView('all')} /> Cả đề
        </label>
        <label className="row small">
          <input type="radio" checked={view === 'one'} onChange={() => setView('one')} /> Từng câu
        </label>
        <button
          className="primary"
          disabled={submitting}
          onClick={() => {
            if (answered < questions.length && !confirm(`Còn ${questions.length - answered} câu chưa làm. Vẫn nộp bài?`)) return;
            void submit();
          }}
        >
          {submitting ? 'Đang chấm…' : 'Nộp bài'}
        </button>
      </div>
      {submitting && <div className="alert info">{progress || 'Đang chấm bài…'}</div>}
      <ErrorBox error={error} />

      {view === 'all' &&
        questions.map((qq, i) => (
          <QuestionInput
            key={qq.id}
            q={qq}
            index={i}
            value={answers[qq.id]}
            onChange={(v) => setAnswer(qq.id, v)}
            language={quiz.settings.language}
          />
        ))}

      {view === 'one' && q && (
        <>
          <div className="qnav card">
            {questions.map((qq, i) => (
              <button
                key={qq.id}
                className={`${i === current ? 'current' : ''} ${isBlank(answers[qq.id]) ? '' : 'answered'}`}
                onClick={() => setCurrent(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <QuestionInput
            q={q}
            index={current}
            value={answers[q.id]}
            onChange={(v) => setAnswer(q.id, v)}
            language={quiz.settings.language}
          />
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
