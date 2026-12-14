import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBox } from '../components/common';
import { db, deleteQuiz } from '../db/db';
import { errorMessage } from '../lib/errors';
import { MAX_TOTAL } from '../lib/grading';
import { importQuizFile } from '../services/importQuiz';

/** Nạp đề soạn sẵn từ file JSON (không gọi AI). */
function ImportQuiz() {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function onFiles(files: File[]) {
    if (files.length === 0) return;
    setError(null);
    setDone(null);
    const ok: string[] = [];
    const failed: string[] = [];
    for (const file of files) {
      try {
        const quiz = await importQuizFile(await file.text());
        ok.push(`"${quiz.title}" (${quiz.questionCount} câu)`);
      } catch (e) {
        failed.push(`${file.name}: ${errorMessage(e)}`);
      }
    }
    if (input.current) input.current.value = '';
    if (ok.length) setDone(`Đã nhập ${ok.length} đề:\n${ok.join('\n')}`);
    if (failed.length) setError(`Không nhập được ${failed.length} file:\n${failed.join('\n')}`);
  }

  return (
    <div className="card">
      <div className="row">
        <strong>Nhập đề từ file</strong>
        <span className="small muted">File .json soạn sẵn theo định dạng của app, chọn được nhiều file cùng lúc. Không cần API key.</span>
        <span className="spacer" />
        <button onClick={() => input.current?.click()}>Chọn file đề…</button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          multiple
          hidden
          aria-label="File đề JSON"
          onChange={(e) => void onFiles(Array.from(e.target.files ?? []))}
        />
      </div>
      {done && <div className="alert ok" role="status">{done}</div>}
      <ErrorBox error={error} />
    </div>
  );
}

export function HistoryPage() {
  const quizzes = useLiveQuery(() => db.quizzes.orderBy('createdAt').reverse().toArray(), []);
  const attempts = useLiveQuery(() => db.attempts.toArray(), []);

  if (!quizzes || !attempts) return <p>Đang tải…</p>;
  return (
    <>
      <h1>Đề thi</h1>
      <ImportQuiz />
      {quizzes.length === 0 && <p className="muted">Chưa có đề nào. Bấm "Chọn file đề…" để nhập file đề .json.</p>}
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
                      {new Date(a.submittedAt ?? a.startedAt).toLocaleString('vi-VN')}: {a.total.toLocaleString('vi-VN')}/{MAX_TOTAL}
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
