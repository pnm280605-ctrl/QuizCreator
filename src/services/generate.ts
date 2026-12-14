import { CONFIG } from '../config';
import { db, newId } from '../db/db';
import { planSlots, type Slot } from '../lib/allocation';
import { segmentsToText, topSection } from '../lib/docText';
import { AppError } from '../lib/errors';
import { normalizeLoose } from '../lib/normalize';
import { generateSystem, generateUserPrompt, type SlotSpec } from '../prompts/generate';
import { GenerationOutputSchema, type GeneratedQuestion } from '../schemas/ai';
import type {
  DocumentRecord,
  KnowledgePointRecord,
  Question,
  QuizRecord,
  QuizSettings,
  SegmentRecord,
} from '../schemas/domain';
import { generateJson } from './gemini';

export interface GenerateResult {
  quiz: QuizRecord;
  rejected: number;
}

/** Lấy các điểm kiến thức đang được chọn trong phạm vi đề. */
export async function pointsInScope(settings: Pick<QuizSettings, 'documentIds' | 'sections'>): Promise<KnowledgePointRecord[]> {
  const all = await db.knowledgePoints.where('documentId').anyOf(settings.documentIds).toArray();
  return all
    .filter((p) => p.selected)
    .filter((p) => settings.sections.length === 0 || settings.sections.includes(topSection(p.section)))
    .sort((a, b) => a.order - b.order);
}

interface DocContext {
  doc: DocumentRecord;
  segments: SegmentRecord[];
  /** Văn bản đã chuẩn hóa theo trang, để đối chiếu trích dẫn. */
  pageText: Map<number, string>;
  fullText: string;
}

async function loadContexts(documentIds: string[]): Promise<Map<string, DocContext>> {
  const map = new Map<string, DocContext>();
  for (const id of documentIds) {
    const doc = await db.documents.get(id);
    if (!doc) continue;
    const segments = (await db.segments.where('documentId').equals(id).sortBy('order')).filter(
      (s) => doc.includeSupplementary || !s.isSupplementary,
    );
    const pageText = new Map<number, string>();
    for (const s of segments) pageText.set(s.page, `${pageText.get(s.page) ?? ''} ${normalizeLoose(s.content)}`);
    map.set(id, { doc, segments, pageText, fullText: [...pageText.values()].join(' ') });
  }
  return map;
}

/**
 * Kiểm tra trích dẫn có thực sự nằm trong tài liệu: khớp nguyên cụm sau chuẩn hóa,
 * hoặc ít nhất 80% từ có nghĩa của trích dẫn xuất hiện ở trang nguồn / trang lân cận.
 */
export function quoteIsGrounded(quote: string, ctx: Pick<DocContext, 'pageText' | 'fullText'>, page: number): boolean {
  const q = normalizeLoose(quote);
  if (!q) return false;
  if (ctx.fullText.includes(q)) return true;
  const near = [page - 1, page, page + 1].map((p) => ctx.pageText.get(p) ?? '').join(' ');
  const words = q.split(' ').filter((w) => w.length > 1);
  if (words.length === 0) return false;
  const nearWords = new Set(near.split(' '));
  const hit = words.filter((w) => nearWords.has(w)).length;
  return hit / words.length >= 0.8;
}

export async function generateQuiz(
  settings: QuizSettings,
  title: string,
  onProgress: (msg: string, fraction: number) => void,
  signal?: AbortSignal,
): Promise<GenerateResult> {
  const points = await pointsInScope(settings);
  if (points.length === 0) {
    throw new AppError('NOT_ENOUGH_CONTENT', 'Không có điểm kiến thức nào trong phạm vi đã chọn.');
  }
  if (settings.questionCount > points.length) {
    throw new AppError(
      'NOT_ENOUGH_CONTENT',
      `Phạm vi đã chọn chỉ có ${points.length} điểm kiến thức, nên tạo được tối đa ${points.length} câu (mỗi câu một ý, không trùng). ` +
        `Hãy giảm số câu xuống ${points.length}, mở rộng phạm vi hoặc thêm điểm kiến thức.`,
    );
  }
  const contexts = await loadContexts(settings.documentIds);
  const docText = [...contexts.values()].map((c) => segmentsToText(c.segments, c.doc.fileName)).join('\n\n');

  const isFocus = (p: KnowledgePointRecord) => (contexts.get(p.documentId)?.doc.focus ?? 'trongtam') === 'trongtam';
  const split = settings.focusPercent !== undefined ? { isFocus, percent: settings.focusPercent } : undefined;
  const slots = planSlots(points, settings.questionCount, settings.mode, settings.mcqPercent, settings.distribution, split);
  const usedPointIds = new Set(slots.map((s) => s.point.id));
  const spare = points.filter((p) => !usedPointIds.has(p.id));
  /** Lấy điểm dự phòng cùng nhóm (trọng tâm / ít tập trung) với điểm bị thay. */
  const takeSpare = (replaced: KnowledgePointRecord): KnowledgePointRecord | undefined => {
    const i = spare.findIndex((p) => isFocus(p) === isFocus(replaced));
    return i >= 0 ? spare.splice(i, 1)[0] : spare.shift();
  };

  const accepted: { slot: Slot; q: GeneratedQuestion }[] = [];
  const seenQuestions = new Set<string>();
  let rejected = 0;
  let pending: Slot[] = slots;

  // Vòng 0: sinh lần đầu; vòng 1: sinh lại câu bị loại; vòng 2: thay bằng điểm kiến thức dự phòng.
  for (let round = 0; round < 3 && pending.length > 0; round++) {
    const failed: Slot[] = [];
    const batches = chunk(pending, CONFIG.questionsPerBatch);
    for (const [bi, batch] of batches.entries()) {
      const label = round === 0 ? 'Đang sinh câu hỏi' : 'Đang sinh lại câu chưa đạt';
      const fraction = round === 0 ? bi / batches.length : 0.95;
      onProgress(`${label} (lô ${bi + 1}/${batches.length})…`, fraction);
      const specs: SlotSpec[] = batch.map((s, i) => ({
        slot: i,
        type: s.type,
        cognitive: s.cognitive,
        knowledgePoint: s.point.content,
        section: s.point.section,
        page: s.point.page,
      }));
      const out = await generateJson({
        system: generateSystem(settings.language),
        parts: [{ text: generateUserPrompt(docText, specs, accepted.map((a) => questionStem(a.q))) }],
        schema: GenerationOutputSchema,
        onProgress: (m) => onProgress(m, fraction),
        signal,
        extraCheck: (data) => {
          const missing = specs.filter((s) => !data.questions.some((q) => q.slot === s.slot));
          if (missing.length) return `Thiếu câu cho slot ${missing.map((m) => m.slot).join(', ')}.`;
          const wrongType = data.questions.filter((q) => specs[q.slot] && specs[q.slot]!.type !== q.type);
          if (wrongType.length) return `Sai dạng câu ở slot ${wrongType.map((q) => q.slot).join(', ')}.`;
          return null;
        },
      });
      for (const [i, slot] of batch.entries()) {
        const q = out.questions.find((x) => x.slot === i);
        const ctx = contexts.get(slot.point.documentId);
        const stem = q ? normalizeLoose(questionStem(q)) : '';
        const ok =
          q &&
          ctx &&
          q.check.grounded &&
          q.check.unambiguous &&
          quoteIsGrounded(q.sourceQuote, ctx, q.page) &&
          !seenQuestions.has(stem);
        if (ok) {
          seenQuestions.add(stem);
          accepted.push({ slot, q });
        } else {
          rejected += 1;
          failed.push(slot);
        }
      }
    }
    if (round === 1) {
      // Thay điểm kiến thức của các câu vẫn không đạt bằng điểm dự phòng (nếu còn).
      pending = failed.flatMap((s) => {
        const p = takeSpare(s.point);
        return p ? [{ ...s, point: p }] : [];
      });
    } else {
      pending = failed;
    }
  }

  if (accepted.length === 0) {
    throw new AppError('INVALID_OUTPUT', 'Không tạo được câu hỏi nào đạt yêu cầu kiểm tra. Hãy thử lại hoặc chọn phạm vi khác.');
  }

  // Giữ thứ tự theo kế hoạch ban đầu.
  const order = new Map(slots.map((s, i) => [s.point.id, i]));
  accepted.sort((a, b) => (order.get(a.slot.point.id) ?? 999) - (order.get(b.slot.point.id) ?? 999));

  const quizId = newId();
  const questions: Question[] = accepted.map(({ slot, q }, i) => toQuestion(quizId, i, slot, q, contexts));
  const note =
    accepted.length < settings.questionCount
      ? `Chỉ tạo được ${accepted.length}/${settings.questionCount} câu đạt yêu cầu kiểm tra (đã loại ${rejected} câu không có căn cứ rõ hoặc mơ hồ).`
      : undefined;
  const quiz: QuizRecord = {
    id: quizId,
    title,
    settings,
    questionCount: questions.length,
    createdAt: Date.now(),
    note,
  };
  await db.transaction('rw', [db.quizzes, db.questions], async () => {
    await db.quizzes.add(quiz);
    await db.questions.bulkAdd(questions);
  });
  onProgress('Hoàn tất.', 1);
  return { quiz, rejected };
}

function questionStem(q: GeneratedQuestion): string {
  return q.question;
}

function toQuestion(
  quizId: string,
  order: number,
  slot: Slot,
  q: GeneratedQuestion,
  contexts: Map<string, DocContext>,
): Question {
  const ctx = contexts.get(slot.point.documentId);
  const doc = ctx?.doc;
  const pageCount = doc?.pageCount ?? 1;
  const base = {
    id: newId(),
    quizId,
    order,
    knowledgePointId: slot.point.id,
    cognitive: slot.cognitive,
    source: {
      documentId: slot.point.documentId,
      fileName: doc?.fileName ?? '',
      page: Math.min(pageCount, Math.max(1, q.page)),
      kind: doc?.kind ?? 'pdf',
    },
    explanation: { en: q.explanationEn.trim(), vi: q.explanationVi.trim() },
    sourceQuote: q.sourceQuote.trim(),
  };
  if (q.type === 'mcq') {
    const [a = '', b = '', c = '', d = ''] = q.options.map((o) => stripOptionPrefix(o));
    return { ...base, type: 'mcq', question: q.question.trim(), options: [a, b, c, d], correctIndex: q.correctIndex };
  }
  if (q.type === 'fill') {
    return {
      ...base,
      type: 'fill',
      text: q.question.trim(),
      acceptedAnswers: [...new Set(q.acceptedAnswers.map((a) => a.trim()).filter(Boolean))],
    };
  }
  return {
    ...base,
    type: 'short',
    question: q.question.trim(),
    modelAnswer: q.modelAnswer.trim(),
    keyPoints: q.keyPoints.map((k) => k.trim()).filter(Boolean),
  };
}

/** Bỏ tiền tố "A.", "B)" nếu model lỡ thêm vào. */
export function stripOptionPrefix(s: string): string {
  return s.trim().replace(/^[A-Da-d]\s*[.)\]:]\s+/, '');
}

function chunk<T>(arr: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
