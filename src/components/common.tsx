import type { Bilingual, QuizLanguage, SourceRef } from '../schemas/domain';

export function ErrorBox({ error }: { error: string | null | undefined }) {
  if (!error) return null;
  return <div className="alert error" role="alert">{error}</div>;
}

export function sourceLabel(s: Pick<SourceRef, 'fileName' | 'page' | 'kind'>): string {
  return s.kind === 'image' ? `${s.fileName} (ảnh)` : `${s.fileName}, trang ${s.page}`;
}

/** Hiển thị nội dung song ngữ: ngôn ngữ của đề trước, ngôn ngữ còn lại sau. */
export function BilingualText({ label, value, first }: { label: string; value: Bilingual; first: QuizLanguage }) {
  const order: QuizLanguage[] = first === 'en' ? ['en', 'vi'] : ['vi', 'en'];
  const lines = order.filter((l) => value[l]?.trim());
  if (lines.length === 0) return null;
  return (
    <div className="small" style={{ marginBottom: '0.3rem' }}>
      <strong>{label}:</strong>
      {lines.map((l) => (
        <div key={l} lang={l} className="row" style={{ alignItems: 'baseline', flexWrap: 'nowrap' }}>
          <span className="badge">{l === 'en' ? 'EN' : 'VI'}</span>
          <span>{value[l]}</span>
        </div>
      ))}
    </div>
  );
}
