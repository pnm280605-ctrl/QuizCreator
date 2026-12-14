import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CognitiveBadge, ImportanceBadge, RichText, sourceLabel } from '../components/common';
import { db, newId } from '../db/db';
import type { Cognitive, Importance, KnowledgePointRecord } from '../schemas/domain';

export function DocumentDetailPage() {
  const { id = '' } = useParams();
  const doc = useLiveQuery(() => db.documents.get(id), [id]);
  const points = useLiveQuery(() => db.knowledgePoints.where('documentId').equals(id).sortBy('order'), [id]);
  const segments = useLiveQuery(() => db.segments.where('documentId').equals(id).sortBy('order'), [id]);
  const [tab, setTab] = useState<'kp' | 'content'>('kp');

  if (doc === undefined) return <p>Đang tải…</p>;
  if (!doc) return <p>Không tìm thấy tài liệu. <Link to="/">Quay lại</Link></p>;

  const selected = points?.filter((p) => p.selected).length ?? 0;
  const setAll = (v: boolean) => db.knowledgePoints.where('documentId').equals(id).modify({ selected: v });

  return (
    <>
      <p><Link to="/">← Tài liệu</Link></p>
      <h1>{doc.fileName}</h1>
      <div className="tabs">
        <button className={tab === 'kp' ? 'active' : ''} onClick={() => setTab('kp')}>
          Điểm kiến thức ({selected}/{points?.length ?? 0})
        </button>
        <button className={tab === 'content' ? 'active' : ''} onClick={() => setTab('content')}>
          Nội dung trích xuất ({segments?.length ?? 0} đoạn)
        </button>
      </div>

      {tab === 'kp' && (
        <>
          {points?.length === 0 && (
            <div className="alert info">Chưa có điểm kiến thức. Quay lại trang Tài liệu và bấm "Chọn lọc kiến thức".</div>
          )}
          {points && points.length > 0 && (
            <div className="card">
              <div className="row">
                <span className="small muted">Bỏ chọn những điểm không muốn đưa vào đề.</span>
                <span className="spacer" />
                <button onClick={() => setAll(true)}>Chọn tất cả</button>
                <button onClick={() => setAll(false)}>Bỏ chọn tất cả</button>
              </div>
              <ul className="plain">
                {points.map((p) => (
                  <KnowledgeItem key={p.id} p={p} kind={doc.kind} fileName={doc.fileName} />
                ))}
              </ul>
            </div>
          )}
          <AddPointForm documentId={id} pageCount={doc.pageCount} nextOrder={points?.length ?? 0} />
          <Link className="btn primary" to={`/tao-de?doc=${id}`}>Tạo đề từ tài liệu này →</Link>
        </>
      )}

      {tab === 'content' && (
        <div className="card">
          {segments?.map((s) => (
            <div key={s.id} style={{ marginBottom: '0.6rem' }}>
              <div className="small muted">
                Trang {s.page} · {s.type}
                {s.section ? ` · ${s.section}` : ''}
                {s.isSupplementary ? ' · đọc thêm' : ''}
              </div>
              <div style={s.type === 'heading' ? { fontWeight: 700 } : undefined}>
                <RichText text={s.content} />
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function KnowledgeItem({ p, kind, fileName }: { p: KnowledgePointRecord; kind: 'pdf' | 'image'; fileName: string }) {
  return (
    <li className={`kp ${p.selected ? '' : 'off'}`} data-testid="kp-item">
      <input
        type="checkbox"
        checked={p.selected}
        onChange={(e) => db.knowledgePoints.update(p.id, { selected: e.target.checked })}
        aria-label="Chọn điểm kiến thức"
      />
      <div style={{ flex: 1 }}>
        <div>{p.content}</div>
        <div className="row small" style={{ marginTop: '0.2rem' }}>
          <ImportanceBadge value={p.importance} />
          <CognitiveBadge value={p.cognitive} />
          <span className="muted">{sourceLabel({ fileName, page: p.page, kind })}</span>
          {p.section && <span className="muted">· {p.section}</span>}
          {p.userAdded && <span className="badge">do bạn thêm</span>}
        </div>
        {p.sourceQuote && p.sourceQuote !== p.content && <div className="quote small">“{p.sourceQuote}”</div>}
      </div>
      {p.userAdded && (
        <button className="danger small" onClick={() => db.knowledgePoints.delete(p.id)}>Xóa</button>
      )}
    </li>
  );
}

function AddPointForm({ documentId, pageCount, nextOrder }: { documentId: string; pageCount: number; nextOrder: number }) {
  const [content, setContent] = useState('');
  const [importance, setImportance] = useState<Importance>('cao');
  const [cognitive, setCognitive] = useState<Cognitive>('nhớ');
  const [page, setPage] = useState(1);
  const [section, setSection] = useState('');

  const add = async () => {
    if (!content.trim()) return;
    await db.knowledgePoints.add({
      id: newId(),
      documentId,
      content: content.trim(),
      importance,
      cognitive,
      section: section.trim(),
      page: Math.min(pageCount, Math.max(1, page)),
      // Điểm do người dùng thêm: chính nội dung là căn cứ; câu hỏi vẫn phải có trích dẫn từ tài liệu.
      sourceQuote: content.trim(),
      selected: true,
      userAdded: true,
      order: nextOrder,
    });
    setContent('');
  };

  return (
    <details className="card">
      <summary>Thêm điểm kiến thức</summary>
      <p className="small muted">Nội dung nên lấy từ tài liệu; câu hỏi sinh ra vẫn phải có căn cứ trong tài liệu.</p>
      <label className="field">
        Nội dung
        <textarea value={content} onChange={(e) => setContent(e.target.value)} />
      </label>
      <div className="row">
        <label className="row small">
          Quan trọng
          <select value={importance} onChange={(e) => setImportance(e.target.value as Importance)}>
            <option value="cao">cao</option>
            <option value="trung bình">trung bình</option>
          </select>
        </label>
        <label className="row small">
          Mức độ
          <select value={cognitive} onChange={(e) => setCognitive(e.target.value as Cognitive)}>
            <option value="nhớ">nhớ</option>
            <option value="hiểu">hiểu</option>
            <option value="vận dụng">vận dụng</option>
          </select>
        </label>
        <label className="row small">
          Trang
          <input type="number" min={1} max={pageCount} value={page} onChange={(e) => setPage(Number(e.target.value))} style={{ width: 70 }} />
        </label>
        <label className="row small">
          Mục
          <input type="text" value={section} onChange={(e) => setSection(e.target.value)} placeholder="VD: Chương 1" />
        </label>
        <button className="primary" onClick={add} disabled={!content.trim()}>Thêm</button>
      </div>
    </details>
  );
}
