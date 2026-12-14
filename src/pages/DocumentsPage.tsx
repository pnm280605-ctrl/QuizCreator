import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiKeyNotice, ErrorBox, ProgressBar } from '../components/common';
import { ACCEPTED_MIME } from '../config';
import { db, deleteDocument } from '../db/db';
import { errorMessage } from '../lib/errors';
import { updateJob, useJobs } from '../lib/jobs';
import type { DocumentRecord, DocumentStatus, FocusGroup } from '../schemas/domain';
import { addDocument, extractDocument } from '../services/extract';
import { checkFile } from '../services/files';
import { analyzeDocument } from '../services/knowledge';

const STATUS: Record<DocumentStatus, string> = {
  pending: 'Chờ trích xuất',
  extracting: 'Đang trích xuất…',
  extracted: 'Đã trích xuất, chưa chọn lọc kiến thức',
  analyzing: 'Đang chọn lọc kiến thức…',
  ready: 'Sẵn sàng tạo đề',
  error: 'Lỗi',
};

/** Trích xuất rồi chọn lọc kiến thức cho một tài liệu. */
export async function processDocument(doc: Pick<DocumentRecord, 'id' | 'fileName'>, fromStep: 'extract' | 'analyze') {
  updateJob(doc.id, { running: true, message: 'Bắt đầu…', fraction: 0, log: [] });
  try {
    if (fromStep === 'extract') {
      await extractDocument(doc.id, (m, f) => updateJob(doc.id, { message: m, fraction: f * 0.7 }));
    }
    await analyzeDocument(doc.id, (m) => updateJob(doc.id, { message: m, fraction: 0.8 }));
    updateJob(doc.id, { running: false, message: 'Hoàn tất.', fraction: 1 });
  } catch (e) {
    updateJob(doc.id, { running: false, message: `Lỗi: ${errorMessage(e)}`, fraction: 0 });
    await db.documents.update(doc.id, { error: errorMessage(e) });
  }
}

export function DocumentsPage() {
  const docs = useLiveQuery(() => db.documents.orderBy('createdAt').reverse().toArray(), []);
  const jobs = useJobs();
  const [errors, setErrors] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | File[]) => {
    const errs: string[] = [];
    const added: DocumentRecord[] = [];
    for (const file of Array.from(files)) {
      try {
        const mime = checkFile(file);
        added.push(await addDocument(file, ACCEPTED_MIME[mime]));
      } catch (e) {
        errs.push(errorMessage(e));
      }
    }
    setErrors(errs);
    // Xử lý lần lượt để tránh chạm giới hạn tốc độ của API.
    for (const d of added) await processDocument(d, 'extract');
  };

  return (
    <>
      <h1>Tài liệu</h1>
      <ApiKeyNotice />
      <div
        className={`dropzone card ${over ? 'over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
      >
        <p style={{ marginTop: 0 }}>Kéo thả file vào đây hoặc</p>
        <button className="primary" onClick={() => inputRef.current?.click()}>Chọn file</button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          multiple
          hidden
          data-testid="file-input"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <p className="small muted" style={{ marginBottom: 0 }}>
          Hỗ trợ PDF, JPG, PNG; chọn được nhiều file cùng lúc. PDF dài sẽ được chia nhỏ theo trang để xử lý.
        </p>
      </div>
      {errors.map((e, i) => (
        <ErrorBox key={i} error={e} />
      ))}

      {docs?.length === 0 && <p className="muted">Chưa có tài liệu nào.</p>}
      {docs?.map((d) => {
        const job = jobs.get(d.id);
        const busy = job?.running ?? false;
        return (
          <div className="card" key={d.id} data-testid="doc-card">
            <div className="row">
              <strong>{d.kind === 'pdf' ? '📄' : '🖼️'} {d.fileName}</strong>
              <span className="badge">{d.kind === 'pdf' ? `${d.pageCount} trang` : 'ảnh'}</span>
              <span className={`badge ${d.status === 'ready' ? 'ok' : d.status === 'error' ? 'bad' : ''}`}>{STATUS[d.status]}</span>
              <span className={`badge ${(d.focus ?? 'trongtam') === 'trongtam' ? 'high' : ''}`}>
                {(d.focus ?? 'trongtam') === 'trongtam' ? 'Trọng tâm' : 'Ít tập trung'}
              </span>
              <span className="spacer" />
              {(d.status === 'ready' || d.status === 'extracted') && <Link className="btn" to={`/tai-lieu/${d.id}`}>Xem / chọn kiến thức</Link>}
            </div>
            {job && (busy || job.message) && (
              <div style={{ marginTop: '0.6rem' }}>
                {busy && <ProgressBar value={job.fraction} />}
                <div className="small muted" style={{ marginTop: '0.3rem' }}>{job.message}</div>
              </div>
            )}
            {d.error && !busy && <ErrorBox error={d.error} />}
            <div className="row" style={{ marginTop: '0.6rem' }}>
              <label className="small row">
                <input
                  type="checkbox"
                  checked={d.includeSupplementary}
                  disabled={busy}
                  onChange={(e) => db.documents.update(d.id, { includeSupplementary: e.target.checked })}
                />
                Đưa phần "đọc thêm" vào
              </label>
              <label className="small row">
                Nhóm
                <select
                  value={d.focus ?? 'trongtam'}
                  onChange={(e) => db.documents.update(d.id, { focus: e.target.value as FocusGroup })}
                  aria-label={`Nhóm của ${d.fileName}`}
                >
                  <option value="trongtam">Trọng tâm (nhiều câu)</option>
                  <option value="it">Ít tập trung (ít câu)</option>
                </select>
              </label>
              <span className="spacer" />
              <button disabled={busy} onClick={() => processDocument(d, 'extract')}>
                {d.status === 'pending' || d.status === 'error' ? 'Trích xuất' : 'Trích xuất lại'}
              </button>
              {(d.status === 'extracted' || d.status === 'ready') && (
                <button disabled={busy} onClick={() => processDocument(d, 'analyze')}>
                  {d.status === 'ready' ? 'Chọn lọc lại kiến thức' : 'Chọn lọc kiến thức'}
                </button>
              )}
              <button
                className="danger"
                disabled={busy}
                onClick={() => {
                  if (confirm(`Xóa "${d.fileName}" và dữ liệu đã trích xuất?`)) void deleteDocument(d.id);
                }}
              >
                Xóa
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
}
