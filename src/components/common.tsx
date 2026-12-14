import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getApiKey } from '../lib/apiKey';
import type { Cognitive, Importance, SourceRef } from '../schemas/domain';

export function ErrorBox({ error }: { error: string | null | undefined }) {
  if (!error) return null;
  return <div className="alert error" role="alert">{error}</div>;
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${Math.max(2, Math.min(100, value * 100))}%` }} />
    </div>
  );
}

export function ImportanceBadge({ value }: { value: Importance }) {
  return <span className={`badge ${value === 'cao' ? 'high' : ''}`}>Quan trọng: {value}</span>;
}

export function CognitiveBadge({ value }: { value: Cognitive }) {
  return <span className="badge info">{value}</span>;
}

export function sourceLabel(s: Pick<SourceRef, 'fileName' | 'page' | 'kind'>): string {
  return s.kind === 'image' ? `${s.fileName} (ảnh)` : `${s.fileName}, trang ${s.page}`;
}

/** Hiển thị Markdown tối giản: giữ xuống dòng, in đậm **...**. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <span className="pre">
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : <Fragment key={i}>{p}</Fragment>,
      )}
    </span>
  );
}

export function ApiKeyNotice(): ReactNode {
  if (getApiKey()) return null;
  return (
    <div className="alert warn">
      Chưa có Gemini API key. <Link to="/cai-dat">Vào Cài đặt để nhập key</Link> trước khi xử lý tài liệu.
    </div>
  );
}
