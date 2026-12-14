import { describe, expect, it } from 'vitest';
import { gradeAuto, gradeFill, gradeMcq, isBlank, shortScoreFromKeyPoints, totalScore } from '../src/lib/grading';
import type { FillQuestion, McqQuestion, ShortQuestion } from '../src/schemas/domain';

const base = {
  quizId: 'q',
  order: 0,
  knowledgePointId: 'k',
  cognitive: 'nhớ' as const,
  source: { documentId: 'd', fileName: 'a.pdf', page: 1, kind: 'pdf' as const },
  explanation: { en: '', vi: '' },
  sourceQuote: '',
};
const mcq: McqQuestion = { ...base, id: 'm1', type: 'mcq', question: '?', options: ['a', 'b', 'c', 'd'], correctIndex: 2 };
const fill: FillQuestion = { ...base, id: 'f1', type: 'fill', text: 'X là ____', acceptedAnswers: ['diệp lục'] };
const short: ShortQuestion = { ...base, id: 's1', type: 'short', question: '?', modelAnswer: '', keyPoints: ['a', 'b', 'c'] };

describe('chấm trắc nghiệm', () => {
  it('đúng được 1 điểm', () => expect(gradeMcq(mcq, { type: 'mcq', selectedIndex: 2 })).toMatchObject({ score: 1, correct: true }));
  it('sai được 0 điểm', () => expect(gradeMcq(mcq, { type: 'mcq', selectedIndex: 0 })).toMatchObject({ score: 0, correct: false }));
  it('bỏ trống được 0 điểm', () => {
    expect(gradeMcq(mcq, { type: 'mcq', selectedIndex: null }).score).toBe(0);
    expect(gradeMcq(mcq, undefined).score).toBe(0);
  });
});

describe('chấm điền khuyết', () => {
  it('khớp sau chuẩn hóa', () => expect(gradeFill(fill, { type: 'fill', text: 'Diep Luc' }).score).toBe(1));
  it('sai', () => expect(gradeFill(fill, { type: 'fill', text: 'lục lạp' }).score).toBe(0));
  it('câu trả lời sai kiểu dữ liệu được 0 điểm', () => expect(gradeFill(fill, { type: 'mcq', selectedIndex: 1 }).score).toBe(0));
});

describe('điểm tự luận ngắn theo ý chính', () => {
  it('chia đều cho các ý', () => {
    const s = shortScoreFromKeyPoints(
      [
        { keyPoint: 'a', score: 1, comment: '' },
        { keyPoint: 'b', score: 0.5, comment: '' },
        { keyPoint: 'c', score: 0, comment: '' },
      ],
      3,
    );
    expect(s).toBe(0.5);
  });
  it('đủ ý được 1 điểm', () => {
    expect(shortScoreFromKeyPoints(short.keyPoints.map((k) => ({ keyPoint: k, score: 1, comment: '' })), 3)).toBe(1);
  });
  it('kẹp điểm bất thường về khoảng 0..1', () => {
    expect(shortScoreFromKeyPoints([{ keyPoint: 'a', score: 5, comment: '' }], 1)).toBe(1);
    expect(shortScoreFromKeyPoints([{ keyPoint: 'a', score: -1, comment: '' }], 1)).toBe(0);
  });
  it('không có ý chính thì 0', () => expect(shortScoreFromKeyPoints([], 0)).toBe(0));
  it('gradeAuto không chấm câu tự luận', () => expect(gradeAuto(short, { type: 'short', text: 'x' })).toBeNull());
});

describe('tổng điểm thang 100', () => {
  it('quy đổi đúng', () => {
    const r = [
      { questionId: '1', score: 1, correct: true },
      { questionId: '2', score: 0, correct: false },
      { questionId: '3', score: 0.5, correct: false },
      { questionId: '4', score: 1, correct: true },
    ];
    expect(totalScore(r, 4)).toBe(62.5);
  });
  it('câu chưa có kết quả tính 0 điểm', () => {
    expect(totalScore([{ questionId: '1', score: 1, correct: true }], 2)).toBe(50);
  });
  it('đề rỗng', () => expect(totalScore([], 0)).toBe(0));
});

describe('isBlank', () => {
  it('nhận diện câu bỏ trống', () => {
    expect(isBlank(undefined)).toBe(true);
    expect(isBlank({ type: 'short', text: '  ' })).toBe(true);
    expect(isBlank({ type: 'fill', text: 'a' })).toBe(false);
  });
});
