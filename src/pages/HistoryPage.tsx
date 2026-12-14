import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { db, deleteQuiz } from '../db/db';

export function HistoryPage() {
  const quizzes = useLiveQuery(() => db.quizzes.orderBy('createdAt').reverse().toArray(), []);
  const attempts = useLiveQuery(() => db.attempts.toArray(), []);

  if (!quizzes || !attempts) return <p>Đang tải…</p>;
  return (
    <>
      <h1>Lịch sử</h1>
      {quizzes.length === 0 && <p className="muted">Chưa có đề nào. <Link to="/tao-de">Tạo đề</Link></p>}
      {quizzes.map((quiz) => {
        const list = attempts.filter((a) => a.quizId === quiz.id).sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0));
        return (
          <div className="card" key={quiz.id}>
            <div className="row">
              <strong>{quiz.title}</strong>
              <span className="badge">{quiz.questionCount} câu</span>
              <span className="small muted">{new Date(quiz.createdAt).toLocaleString('vi-VN')}</span>
              <span className="spacer" />
              <Link className="btn primary" to={`/de/${quiz.id}`}>Làm bài</Link>
              <button
                className="danger"
                onClick={() => {
                  if (confirm('Xóa đề này và mọi bài làm?')) void deleteQuiz(quiz.id);
                }}
              >
                Xóa
              </button>
            </div>
            {list.length > 0 && (
              <ul className="small">
                {list.map((a) => (
                  <li key={a.id}>
                    <Link to={`/ket-qua/${a.id}`}>
                      {new Date(a.submittedAt ?? a.startedAt).toLocaleString('vi-VN')}: {a.total.toLocaleString('vi-VN')}/10
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </>
  );
}
