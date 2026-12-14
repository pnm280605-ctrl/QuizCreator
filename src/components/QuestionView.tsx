import { BLANK_MARKER } from '../schemas/ai';
import type { AnswerValue, Question, QuizLanguage } from '../schemas/domain';

export const LETTERS = ['A', 'B', 'C', 'D'];

export const TYPE_LABEL: Record<Question['type'], string> = {
  mcq: 'Trắc nghiệm',
  fill: 'Điền khuyết',
  short: 'Trả lời ngắn',
};

/** Hiển thị và nhập câu trả lời cho một câu hỏi. */
export function QuestionInput({
  q,
  index,
  value,
  onChange,
  language,
}: {
  q: Question;
  index: number;
  value: AnswerValue | undefined;
  onChange: (v: AnswerValue) => void;
  language: QuizLanguage;
}) {
  return (
    <div className="card" data-testid="question" lang={language}>
      <div className="small muted">
        Câu {index + 1} · {TYPE_LABEL[q.type]} · {q.cognitive}
      </div>
      {q.type === 'mcq' && (
        <>
          <p><strong>{q.question}</strong></p>
          {q.options.map((opt, i) => {
            const selected = value?.type === 'mcq' && value.selectedIndex === i;
            return (
              <label key={i} className={`option ${selected ? 'selected' : ''}`}>
                <input type="radio" name={q.id} checked={selected} onChange={() => onChange({ type: 'mcq', selectedIndex: i })} />
                <span><strong>{LETTERS[i]}.</strong> {opt}</span>
              </label>
            );
          })}
        </>
      )}
      {q.type === 'fill' && (
        <>
          <p><strong>{renderBlank(q.text)}</strong></p>
          <input
            type="text"
            placeholder="Điền vào chỗ trống"
            value={value?.type === 'fill' ? value.text : ''}
            onChange={(e) => onChange({ type: 'fill', text: e.target.value })}
            style={{ width: '100%' }}
            aria-label={`Câu ${index + 1}`}
          />
        </>
      )}
      {q.type === 'short' && (
        <>
          <p><strong>{q.question}</strong></p>
          <textarea
            placeholder="Trả lời ngắn gọn trong 1–3 câu"
            value={value?.type === 'short' ? value.text : ''}
            onChange={(e) => onChange({ type: 'short', text: e.target.value })}
            aria-label={`Câu ${index + 1}`}
          />
        </>
      )}
    </div>
  );
}

export function renderBlank(text: string, filled?: string) {
  const [before, after] = text.split(BLANK_MARKER);
  return (
    <>
      {before}
      <span style={{ borderBottom: '2px solid currentColor', padding: '0 1.5rem' }}>{filled ?? ' '}</span>
      {after}
    </>
  );
}
