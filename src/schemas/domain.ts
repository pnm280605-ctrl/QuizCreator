import { z } from 'zod';

/** Mức độ quan trọng của điểm kiến thức. */
export const ImportanceSchema = z.enum(['cao', 'trung bình']);
export type Importance = z.infer<typeof ImportanceSchema>;

/** Mức độ nhận thức. */
export const CognitiveSchema = z.enum(['nhớ', 'hiểu', 'vận dụng']);
export type Cognitive = z.infer<typeof CognitiveSchema>;

export const SegmentTypeSchema = z.enum([
  'heading',
  'paragraph',
  'emphasis',
  'box',
  'list',
  'table',
  'formula',
  'note',
  'example',
]);
export type SegmentType = z.infer<typeof SegmentTypeSchema>;

/** Nguồn của một nội dung: tên file và số trang (PDF) hoặc số ảnh. */
export interface SourceRef {
  documentId: string;
  fileName: string;
  /** Số trang trong PDF; với ảnh luôn là 1. */
  page: number;
  kind: DocumentKind;
}

export type DocumentKind = 'pdf' | 'image';

/** Nhóm tài liệu khi phân bổ câu hỏi. */
export type FocusGroup = 'trongtam' | 'it';
export type DocumentStatus = 'pending' | 'extracting' | 'extracted' | 'analyzing' | 'ready' | 'error';

export interface DocumentRecord {
  id: string;
  fileName: string;
  kind: DocumentKind;
  mimeType: string;
  size: number;
  pageCount: number;
  status: DocumentStatus;
  error?: string;
  /** Có đưa phần "đọc thêm" vào khi lọc kiến thức hay không. */
  includeSupplementary: boolean;
  /** Nhóm phân bổ câu hỏi: "trongtam" được nhiều câu hơn, "it" được ít câu hơn. */
  focus: FocusGroup;
  createdAt: number;
}

export interface FileBlobRecord {
  documentId: string;
  blob: Blob;
}

export interface SegmentRecord {
  id: string;
  documentId: string;
  order: number;
  page: number;
  /** Chương / mục chứa đoạn này, ví dụ "Chương 2 > 2.1 Khái niệm". */
  section: string;
  type: SegmentType;
  /** Nội dung dạng Markdown (giữ in đậm, bảng, công thức LaTeX). */
  content: string;
  isSupplementary: boolean;
}

export interface KnowledgePointRecord {
  id: string;
  documentId: string;
  content: string;
  importance: Importance;
  cognitive: Cognitive;
  section: string;
  page: number;
  /** Trích dẫn nguyên văn từ tài liệu làm căn cứ. */
  sourceQuote: string;
  selected: boolean;
  userAdded: boolean;
  order: number;
}

export type QuestionType = 'mcq' | 'fill' | 'short';

/** Ngôn ngữ của đề (câu hỏi, phương án, đáp án). */
export type QuizLanguage = 'en' | 'vi';

/** Nội dung song ngữ: giải thích, nhận xét luôn có cả tiếng Anh và tiếng Việt. */
export interface Bilingual {
  en: string;
  vi: string;
}

interface QuestionBase {
  id: string;
  quizId: string;
  order: number;
  type: QuestionType;
  knowledgePointId: string;
  cognitive: Cognitive;
  source: SourceRef;
  /** Giải thích đáp án, song ngữ. */
  explanation: Bilingual;
  /** Trích nguyên văn từ tài liệu (giữ ngôn ngữ gốc). */
  sourceQuote: string;
}

export interface McqQuestion extends QuestionBase {
  type: 'mcq';
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export interface FillQuestion extends QuestionBase {
  type: 'fill';
  /** Câu có đúng một chỗ trống, ký hiệu bằng "____". */
  text: string;
  acceptedAnswers: string[];
}

export interface ShortQuestion extends QuestionBase {
  type: 'short';
  question: string;
  modelAnswer: string;
  keyPoints: string[];
}

export type Question = McqQuestion | FillQuestion | ShortQuestion;

export type QuizMode = 'tracnghiem' | 'tuluan' | 'ketHop';
export type Difficulty = 'de' | 'trungbinh' | 'kho' | 'tuychinh';

export interface CognitiveDistribution {
  nhớ: number;
  hiểu: number;
  'vận dụng': number;
}

export interface QuizSettings {
  mode: QuizMode;
  language: QuizLanguage;
  questionCount: number;
  /** Tỉ lệ % câu trắc nghiệm khi mode = ketHop. */
  mcqPercent: number;
  difficulty: Difficulty;
  distribution: CognitiveDistribution;
  documentIds: string[];
  /** Rỗng = tất cả chương/mục. */
  sections: string[];
  timerMinutes: number | null;
  /**
   * Tỉ lệ % câu hỏi dành cho nhóm "trọng tâm" khi phạm vi có cả hai nhóm.
   * Không có (đề cũ) = không phân nhóm.
   */
  focusPercent?: number;
}

export interface QuizRecord {
  id: string;
  title: string;
  settings: QuizSettings;
  questionCount: number;
  createdAt: number;
  /** Ghi chú khi số câu tạo được ít hơn yêu cầu. */
  note?: string;
}

export type AnswerValue =
  | { type: 'mcq'; selectedIndex: number | null }
  | { type: 'fill'; text: string }
  | { type: 'short'; text: string };

export interface KeyPointScore {
  keyPoint: string;
  /** 0, 0.5 hoặc 1. */
  score: number;
  comment: string;
}

export interface QuestionResult {
  questionId: string;
  /** Điểm của câu, từ 0 đến 1. */
  score: number;
  correct: boolean;
  keyPointScores?: KeyPointScore[];
  /** Nhận xét chung cho câu trả lời ngắn, song ngữ. */
  feedback?: Bilingual;
  /** Lỗi khi chấm (ví dụ không gọi được API để chấm câu tự luận). */
  gradingError?: string;
  /** Người làm bài tự chấm theo ý chính (khi không chấm được bằng AI). */
  selfGraded?: boolean;
}

export interface AttemptRecord {
  id: string;
  quizId: string;
  answers: Record<string, AnswerValue>;
  results: Record<string, QuestionResult>;
  /** Điểm thang 100 (bài làm cũ thang 10 được đổi khi nâng cấp DB v4). */
  total: number;
  startedAt: number;
  submittedAt: number | null;
  durationSeconds: number | null;
}
