import { describe, expect, it } from 'vitest';
import { apportion, planSlots, typeCounts, DIFFICULTY_PRESETS } from '../src/lib/allocation';
import type { KnowledgePointRecord } from '../src/schemas/domain';

const mk = (i: number, over: Partial<KnowledgePointRecord> = {}): KnowledgePointRecord => ({
  id: `p${i}`,
  documentId: 'd1',
  content: `điểm ${i}`,
  importance: 'trung bình',
  cognitive: 'nhớ',
  section: 'Chương 1',
  page: 1,
  sourceQuote: 'x',
  selected: true,
  userAdded: false,
  order: i,
  ...over,
});

describe('apportion', () => {
  it('tổng luôn bằng số câu', () => {
    for (const n of [1, 7, 10, 23]) {
      const r = apportion(n, DIFFICULTY_PRESETS.trungbinh);
      expect(r.nhớ + r.hiểu + r['vận dụng']).toBe(n);
    }
  });
  it('chia đúng tỉ lệ', () => expect(apportion(10, { a: 40, b: 40, c: 20 })).toEqual({ a: 4, b: 4, c: 2 }));
});

describe('typeCounts', () => {
  it('trắc nghiệm', () => expect(typeCounts('tracnghiem', 10, 50)).toEqual({ mcq: 10, fill: 0, short: 0 }));
  it('tự luận chia đôi điền khuyết / trả lời ngắn', () => expect(typeCounts('tuluan', 5, 50)).toEqual({ mcq: 0, fill: 2, short: 3 }));
  it('kết hợp theo tỉ lệ', () => expect(typeCounts('ketHop', 10, 60)).toEqual({ mcq: 6, fill: 2, short: 2 }));
});

describe('planSlots', () => {
  it('mỗi điểm kiến thức chỉ dùng một lần', () => {
    const pts = Array.from({ length: 12 }, (_, i) => mk(i));
    const slots = planSlots(pts, 10, 'ketHop', 50, DIFFICULTY_PRESETS.trungbinh);
    expect(slots).toHaveLength(10);
    expect(new Set(slots.map((s) => s.point.id)).size).toBe(10);
  });
  it('ưu tiên điểm quan trọng cao', () => {
    const pts = [mk(0), mk(1), mk(2, { importance: 'cao' }), mk(3, { importance: 'cao' })];
    const ids = planSlots(pts, 2, 'tracnghiem', 100, DIFFICULTY_PRESETS.de).map((s) => s.point.id);
    expect(ids.sort()).toEqual(['p2', 'p3']);
  });
  it('xen kẽ giữa các chương', () => {
    const pts = [mk(0), mk(1), mk(2), mk(3, { section: 'Chương 2' }), mk(4, { section: 'Chương 2' })];
    const sections = planSlots(pts, 2, 'tracnghiem', 100, DIFFICULTY_PRESETS.de).map((s) => s.point.section);
    expect(new Set(sections).size).toBe(2);
  });
  it('đúng số câu mỗi dạng và mỗi mức độ', () => {
    const pts = Array.from({ length: 10 }, (_, i) => mk(i, { cognitive: (['nhớ', 'hiểu', 'vận dụng'] as const)[i % 3] }));
    const slots = planSlots(pts, 10, 'ketHop', 60, DIFFICULTY_PRESETS.trungbinh);
    const count = (f: (s: (typeof slots)[number]) => boolean) => slots.filter(f).length;
    expect(count((s) => s.type === 'mcq')).toBe(6);
    expect(count((s) => s.type === 'fill')).toBe(2);
    expect(count((s) => s.type === 'short')).toBe(2);
    expect(count((s) => s.cognitive === 'nhớ')).toBe(4);
    expect(count((s) => s.cognitive === 'hiểu')).toBe(4);
    expect(count((s) => s.cognitive === 'vận dụng')).toBe(2);
  });
  it('không vượt quá số điểm kiến thức', () => {
    expect(planSlots([mk(0), mk(1)], 5, 'tracnghiem', 100, DIFFICULTY_PRESETS.de)).toHaveLength(2);
  });
});
