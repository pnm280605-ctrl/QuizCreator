import type {
  Cognitive,
  CognitiveDistribution,
  Difficulty,
  KnowledgePointRecord,
  QuestionType,
  QuizMode,
} from '../schemas/domain';

export const DIFFICULTY_PRESETS: Record<Exclude<Difficulty, 'tuychinh'>, CognitiveDistribution> = {
  de: { nhớ: 60, hiểu: 30, 'vận dụng': 10 },
  trungbinh: { nhớ: 40, hiểu: 40, 'vận dụng': 20 },
  kho: { nhớ: 20, hiểu: 40, 'vận dụng': 40 },
};

export const COGNITIVE_LEVELS: Cognitive[] = ['nhớ', 'hiểu', 'vận dụng'];

export interface Slot {
  point: KnowledgePointRecord;
  type: QuestionType;
  cognitive: Cognitive;
}

/**
 * Số câu tối đa = số điểm kiến thức được chọn, vì mỗi câu gắn với
 * đúng một điểm và không hỏi trùng ý.
 */
export function maxQuestions(points: readonly KnowledgePointRecord[]): number {
  return points.length;
}

/** Chia `total` theo tỉ lệ phần trăm, dùng phương pháp phần dư lớn nhất để tổng khớp. */
export function apportion<K extends string>(total: number, weights: Record<K, number>): Record<K, number> {
  const keys = Object.keys(weights) as K[];
  const sumW = keys.reduce((s, k) => s + Math.max(0, weights[k]), 0);
  const result = {} as Record<K, number>;
  if (sumW <= 0 || total <= 0) {
    keys.forEach((k, i) => (result[k] = i === 0 ? Math.max(0, total) : 0));
    return result;
  }
  const raw = keys.map((k) => ({ k, v: (Math.max(0, weights[k]) / sumW) * total }));
  raw.forEach(({ k, v }) => (result[k] = Math.floor(v)));
  let rest = total - raw.reduce((s, { v }) => s + Math.floor(v), 0);
  [...raw]
    .sort((a, b) => b.v - Math.floor(b.v) - (a.v - Math.floor(a.v)))
    .forEach(({ k }) => {
      if (rest > 0) {
        result[k] += 1;
        rest -= 1;
      }
    });
  return result;
}

/** Số câu mỗi dạng theo kiểu đề. */
export function typeCounts(mode: QuizMode, total: number, mcqPercent: number): Record<QuestionType, number> {
  if (mode === 'tracnghiem') return { mcq: total, fill: 0, short: 0 };
  const mcq = mode === 'ketHop' ? Math.round((total * Math.min(100, Math.max(0, mcqPercent))) / 100) : 0;
  const essay = total - mcq;
  const fill = Math.floor(essay / 2);
  return { mcq, fill, short: essay - fill };
}

/**
 * Chọn điểm kiến thức: ưu tiên mức quan trọng "cao", rồi xen kẽ giữa
 * các tài liệu / mục để câu hỏi trải đều nội dung.
 */
export function pickPoints(points: readonly KnowledgePointRecord[], n: number): KnowledgePointRecord[] {
  const ordered = [
    ...roundRobin(points.filter((p) => p.importance === 'cao')),
    ...roundRobin(points.filter((p) => p.importance !== 'cao')),
  ];
  return ordered.slice(0, n);
}

function roundRobin(points: readonly KnowledgePointRecord[]): KnowledgePointRecord[] {
  const groups = new Map<string, KnowledgePointRecord[]>();
  for (const p of points) {
    const key = `${p.documentId}|${p.section}`;
    const g = groups.get(key) ?? [];
    g.push(p);
    groups.set(key, g);
  }
  const lists = [...groups.values()].map((g) => [...g].sort((a, b) => a.order - b.order));
  const out: KnowledgePointRecord[] = [];
  for (let i = 0; out.length < points.length; i++) {
    for (const l of lists) {
      const item = l[i];
      if (item) out.push(item);
    }
  }
  return out;
}

/**
 * Lập kế hoạch các "ô câu hỏi": mỗi ô gồm điểm kiến thức, dạng câu và mức độ nhận thức.
 */
export function planSlots(
  points: readonly KnowledgePointRecord[],
  count: number,
  mode: QuizMode,
  mcqPercent: number,
  distribution: CognitiveDistribution,
): Slot[] {
  const chosen = pickPoints(points, Math.min(count, points.length));
  const n = chosen.length;
  if (n === 0) return [];

  // 1) Gán mức độ nhận thức, ưu tiên khớp với mức gợi ý của điểm kiến thức.
  const levelCounts = apportion(n, { ...distribution });
  const cognitive = new Map<KnowledgePointRecord, Cognitive>();
  for (const level of COGNITIVE_LEVELS) {
    for (const p of chosen) {
      if (levelCounts[level] <= 0) break;
      if (!cognitive.has(p) && p.cognitive === level) {
        cognitive.set(p, level);
        levelCounts[level] -= 1;
      }
    }
  }
  for (const p of chosen) {
    if (cognitive.has(p)) continue;
    const level = COGNITIVE_LEVELS.find((l) => levelCounts[l] > 0) ?? p.cognitive;
    cognitive.set(p, level);
    levelCounts[level] = Math.max(0, levelCounts[level] - 1);
  }

  // 2) Gán dạng câu: điền khuyết hợp với "nhớ", tự luận ngắn hợp với "hiểu"/"vận dụng".
  const tc = typeCounts(mode, n, mcqPercent);
  const rank = (order: Cognitive[]) => (p: KnowledgePointRecord) => order.indexOf(cognitive.get(p)!);
  const types = new Map<KnowledgePointRecord, QuestionType>();
  const assign = (type: QuestionType, k: number, order: Cognitive[]) => {
    const r = rank(order);
    const candidates = chosen.filter((p) => !types.has(p)).sort((a, b) => r(a) - r(b));
    candidates.slice(0, k).forEach((p) => types.set(p, type));
  };
  assign('fill', tc.fill, ['nhớ', 'hiểu', 'vận dụng']);
  assign('short', tc.short, ['vận dụng', 'hiểu', 'nhớ']);
  assign('mcq', tc.mcq, ['nhớ', 'hiểu', 'vận dụng']);

  return chosen.map((point) => ({ point, type: types.get(point) ?? 'mcq', cognitive: cognitive.get(point)! }));
}
