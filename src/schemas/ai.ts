/**
 * Schema cho dữ liệu JSON mà Gemini trả về ở từng bước.
 * Cùng một schema dùng để: (1) gửi kèm request làm responseJsonSchema,
 * (2) validate kết quả trước khi lưu.
 */
import { z } from 'zod';
import { CognitiveSchema, ImportanceSchema, SegmentTypeSchema } from './domain';

const nonEmpty = z.string().trim().min(1);

// ---------- Bước 2: trích xuất ----------
export const ExtractionSegmentSchema = z.object({
  page: z.number().int().min(1),
  section: z.string(),
  type: SegmentTypeSchema,
  content: nonEmpty,
  isSupplementary: z.boolean(),
});

export const ExtractionOutputSchema = z.object({
  readable: z.boolean(),
  problem: z.string(),
  segments: z.array(ExtractionSegmentSchema),
});
export type ExtractionOutput = z.infer<typeof ExtractionOutputSchema>;

// ---------- Bước 3: điểm kiến thức ----------
export const KnowledgePointOutputSchema = z.object({
  content: nonEmpty,
  importance: ImportanceSchema,
  cognitive: CognitiveSchema,
  section: z.string(),
  page: z.number().int().min(1),
  sourceQuote: nonEmpty,
});

export const KnowledgeOutputSchema = z.object({
  points: z.array(KnowledgePointOutputSchema),
});
export type KnowledgeOutput = z.infer<typeof KnowledgeOutputSchema>;

// ---------- Bước 4: câu hỏi ----------
/** Các cụm từ bị cấm trong phương án trắc nghiệm. */
export const FORBIDDEN_OPTION_PATTERNS: RegExp[] = [
  /t[aấ]t\s*c[aả]\s*(c[aá]c)?\s*(đ[aá]p\s*[aá]n|ph[uư][oơ]ng\s*[aá]n|[yý])/i,
  /kh[oô]ng\s*c[oó]\s*(đ[aá]p\s*[aá]n|ph[uư][oơ]ng\s*[aá]n)\s*n[aà]o/i,
  /c[aả]\s*[A-D]\s*(,|và)\s*[A-D]/i,
  /\b(all|none)\s+of\s+(the\s+)?(above|these|them)\b/i,
  /\ball\s+the\s+above\b/i,
  /\bneither\s+[A-D]\s+nor\s+[A-D]\b/i,
  // Phương án chỉ gồm các chữ cái: "Both A and B", "A and C", "A, B and C are correct"
  /^\s*(both\s+)?[A-D]\s*(,|and|&|và)\s*[A-D](\s*(,|and|&|và)\s*[A-D])*\s*(are\s+(correct|true)|đều\s+đúng)?\s*\.?\s*$/i,
];

export const BLANK_MARKER = '____';

/**
 * Câu hỏi dạng phẳng (mọi trường đều có) để schema gửi cho Gemini đơn giản;
 * ràng buộc riêng từng dạng được kiểm tra trong superRefine.
 */
export const GeneratedQuestionSchema = z
  .object({
    slot: z.number().int().min(0),
    type: z.enum(['mcq', 'fill', 'short']),
    question: z.string(),
    options: z.array(z.string()),
    correctIndex: z.number().int(),
    acceptedAnswers: z.array(z.string()),
    modelAnswer: z.string(),
    keyPoints: z.array(z.string()),
    explanationEn: nonEmpty,
    explanationVi: nonEmpty,
    sourceQuote: nonEmpty,
    page: z.number().int().min(1),
    check: z.object({
      grounded: z.boolean(),
      unambiguous: z.boolean(),
      note: z.string(),
    }),
  })
  .superRefine((q, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (!q.question.trim()) issue('Thiếu nội dung câu hỏi');
    if (q.type === 'mcq') {
      if (q.options.length !== 4) issue('Câu trắc nghiệm phải có đúng 4 phương án');
      if (q.options.some((o) => !o.trim())) issue('Có phương án rỗng');
      const uniq = new Set(q.options.map((o) => o.trim().toLowerCase()));
      if (uniq.size !== q.options.length) issue('Có phương án trùng nhau');
      if (q.correctIndex < 0 || q.correctIndex > 3) issue('correctIndex phải từ 0 đến 3');
      if (q.options.some((o) => FORBIDDEN_OPTION_PATTERNS.some((p) => p.test(o))))
        issue('Không dùng phương án kiểu "tất cả các đáp án trên"');
    }
    if (q.type === 'fill') {
      const count = q.question.split(BLANK_MARKER).length - 1;
      if (count !== 1) issue(`Câu điền khuyết phải có đúng 1 chỗ trống "${BLANK_MARKER}"`);
      if (q.acceptedAnswers.filter((a) => a.trim()).length === 0) issue('Thiếu đáp án chấp nhận');
    }
    if (q.type === 'short') {
      if (!q.modelAnswer.trim()) issue('Thiếu đáp án mẫu');
      if (q.keyPoints.filter((k) => k.trim()).length === 0) issue('Thiếu các ý chính');
    }
  });
export type GeneratedQuestion = z.infer<typeof GeneratedQuestionSchema>;

export const GenerationOutputSchema = z.object({
  questions: z.array(GeneratedQuestionSchema),
});
export type GenerationOutput = z.infer<typeof GenerationOutputSchema>;

// ---------- Bước 5: chấm tự luận ----------
export const GradingOutputSchema = z.object({
  keyPoints: z.array(
    z.object({
      keyPoint: z.string(),
      score: z.union([z.literal(0), z.literal(0.5), z.literal(1)]),
      comment: z.string(),
    }),
  ),
  feedbackEn: z.string(),
  feedbackVi: z.string(),
});
export type GradingOutput = z.infer<typeof GradingOutputSchema>;

/**
 * Chuyển schema Zod sang JSON Schema để gửi làm responseJsonSchema.
 * Bỏ các từ khóa không cần thiết; kết quả vẫn được validate lại bằng Zod.
 */
export function toResponseSchema(schema: z.ZodType): unknown {
  const json = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
  return stripKeys(json, new Set(['$schema', 'additionalProperties']));
}

function stripKeys(value: unknown, keys: Set<string>): unknown {
  if (Array.isArray(value)) return value.map((v) => stripKeys(v, keys));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (!keys.has(k)) out[k] = stripKeys(v, keys);
    }
    return out;
  }
  return value;
}
