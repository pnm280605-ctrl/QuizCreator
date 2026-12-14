import { describe, expect, it } from 'vitest';
import { extractJsonText, parseAndValidate } from '../src/lib/json';
import {
  ExtractionOutputSchema,
  GeneratedQuestionSchema,
  GenerationOutputSchema,
  GradingOutputSchema,
  KnowledgeOutputSchema,
  toResponseSchema,
} from '../src/schemas/ai';

const okMcq = {
  slot: 0,
  type: 'mcq',
  question: 'Bào quan nào thực hiện quang hợp?',
  options: ['Lục lạp', 'Ti thể', 'Ribôxôm', 'Không bào'],
  correctIndex: 0,
  acceptedAnswers: [],
  modelAnswer: '',
  keyPoints: [],
  explanationEn: 'According to the document, chloroplasts carry out photosynthesis.',
  explanationVi: 'Theo tài liệu, lục lạp là nơi diễn ra quang hợp.',
  sourceQuote: 'Lục lạp là bào quan thực hiện chức năng quang hợp.',
  page: 3,
  check: { grounded: true, unambiguous: true, note: '' },
};

describe('trích JSON từ phản hồi', () => {
  it('JSON thuần', () => expect(extractJsonText('{"a":1}')).toBe('{"a":1}'));
  it('JSON trong khối ```json', () => expect(extractJsonText('Đây:\n```json\n{"a":1}\n```')).toBe('{"a":1}'));
  it('có chữ thừa xung quanh', () => expect(extractJsonText('ok {"a":{"b":2}} xong')).toBe('{"a":{"b":2}}'));
  it('không có JSON', () => expect(extractJsonText('xin chào')).toBeNull());
  it('chuỗi rỗng', () => expect(extractJsonText('')).toBeNull());
});

describe('parseAndValidate', () => {
  it('chấp nhận câu trắc nghiệm hợp lệ', () => {
    const r = parseAndValidate(JSON.stringify({ questions: [okMcq] }), GenerationOutputSchema);
    expect(r.ok).toBe(true);
  });
  it('báo lỗi JSON hỏng', () => {
    const r = parseAndValidate('{"questions": [', GenerationOutputSchema);
    expect(r).toMatchObject({ ok: false });
  });
  it('báo lỗi thiếu trường', () => {
    const r = parseAndValidate(JSON.stringify({ questions: [{ ...okMcq, explanationVi: undefined }] }), GenerationOutputSchema);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('explanationVi');
  });
  it('báo lỗi sai kiểu enum', () => {
    const r = parseAndValidate(
      JSON.stringify({ points: [{ content: 'x', importance: 'thấp', cognitive: 'nhớ', section: '', page: 1, sourceQuote: 'x' }] }),
      KnowledgeOutputSchema,
    );
    expect(r.ok).toBe(false);
  });
});

describe('ràng buộc riêng từng dạng câu hỏi', () => {
  const check = (q: object) => GeneratedQuestionSchema.safeParse(q).success;
  it('trắc nghiệm phải có đúng 4 phương án', () => expect(check({ ...okMcq, options: ['a', 'b', 'c'] })).toBe(false));
  it('trắc nghiệm không được trùng phương án', () => expect(check({ ...okMcq, options: ['a', 'A', 'c', 'd'] })).toBe(false));
  it('correctIndex phải trong 0..3', () => expect(check({ ...okMcq, correctIndex: 4 })).toBe(false));
  it('cấm "tất cả các đáp án trên"', () => {
    expect(check({ ...okMcq, options: ['a', 'b', 'c', 'Tất cả các đáp án trên'] })).toBe(false);
    expect(check({ ...okMcq, options: ['a', 'b', 'c', 'Cả A, B và C'] })).toBe(false);
    expect(check({ ...okMcq, options: ['a', 'b', 'c', 'Không có đáp án nào đúng'] })).toBe(false);
  });
  it('cấm phương án gộp kiểu tiếng Anh', () => {
    for (const bad of ['All of the above', 'None of the above', 'all of these', 'Both A and B', 'A and C', 'A, B and C are correct', 'Neither A nor B'])
      expect(check({ ...okMcq, options: ['Mitochondria', 'Ribosome', 'Nucleus', bad] }), bad).toBe(false);
  });
  it('không chặn nhầm phương án hợp lệ có chữ A/B', () => {
    expect(check({ ...okMcq, options: ['Vitamin A and B12', 'Type A blood', 'Plan B', 'Chlorophyll a'] })).toBe(true);
  });
  it('điền khuyết phải có đúng một chỗ trống', () => {
    const fill = { ...okMcq, type: 'fill', options: [], correctIndex: -1, acceptedAnswers: ['lục lạp'] };
    expect(check({ ...fill, question: 'Quang hợp diễn ra ở ____.' })).toBe(true);
    expect(check({ ...fill, question: 'Quang hợp diễn ra ở lục lạp.' })).toBe(false);
    expect(check({ ...fill, question: '____ diễn ra ở ____.' })).toBe(false);
    expect(check({ ...fill, question: 'Quang hợp diễn ra ở ____.', acceptedAnswers: [' '] })).toBe(false);
  });
  it('tự luận ngắn cần đáp án mẫu và ý chính', () => {
    const short = { ...okMcq, type: 'short', options: [], correctIndex: -1, modelAnswer: 'abc', keyPoints: ['ý 1'] };
    expect(check(short)).toBe(true);
    expect(check({ ...short, keyPoints: [] })).toBe(false);
    expect(check({ ...short, modelAnswer: '' })).toBe(false);
  });
});

describe('schema chấm điểm và trích xuất', () => {
  it('điểm ý chính chỉ nhận 0, 0.5, 1', () => {
    const mk = (score: number) => ({ keyPoints: [{ keyPoint: 'a', score, comment: '' }], feedbackEn: '', feedbackVi: '' });
    expect(GradingOutputSchema.safeParse(mk(0.5)).success).toBe(true);
    expect(GradingOutputSchema.safeParse(mk(0.7)).success).toBe(false);
  });
  it('đoạn trích xuất phải có nội dung', () => {
    const seg = { page: 1, section: '', type: 'paragraph', content: '  ', isSupplementary: false };
    expect(ExtractionOutputSchema.safeParse({ readable: true, problem: '', segments: [seg] }).success).toBe(false);
  });
});

describe('toResponseSchema', () => {
  it('tạo JSON Schema không chứa $schema / additionalProperties', () => {
    const s = JSON.stringify(toResponseSchema(GenerationOutputSchema));
    expect(s).not.toContain('$schema');
    expect(s).not.toContain('additionalProperties');
    expect(s).toContain('"questions"');
    expect(s).toContain('"enum"');
  });
});
