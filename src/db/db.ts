import Dexie, { type EntityTable } from 'dexie';
import type {
  AttemptRecord,
  DocumentRecord,
  FileBlobRecord,
  KnowledgePointRecord,
  Question,
  QuizRecord,
  SegmentRecord,
} from '../schemas/domain';

/** Toàn bộ dữ liệu được lưu cục bộ trong IndexedDB của trình duyệt. */
export class QuizDb extends Dexie {
  documents!: EntityTable<DocumentRecord, 'id'>;
  files!: EntityTable<FileBlobRecord, 'documentId'>;
  segments!: EntityTable<SegmentRecord, 'id'>;
  knowledgePoints!: EntityTable<KnowledgePointRecord, 'id'>;
  quizzes!: EntityTable<QuizRecord, 'id'>;
  questions!: EntityTable<Question, 'id'>;
  attempts!: EntityTable<AttemptRecord, 'id'>;

  constructor(name = 'quizcreator') {
    super(name);
    this.version(1).stores({
      documents: 'id, createdAt',
      files: 'documentId',
      segments: 'id, documentId, [documentId+order]',
      knowledgePoints: 'id, documentId, [documentId+order]',
      quizzes: 'id, createdAt',
      questions: 'id, quizId, [quizId+order]',
      attempts: 'id, quizId, submittedAt',
    });
    // v2: giải thích và nhận xét song ngữ; đề có thêm ngôn ngữ.
    this.version(2).upgrade(async (tx) => {
      await tx.table('questions').toCollection().modify((q: { explanation: unknown }) => {
        if (typeof q.explanation === 'string') q.explanation = { en: '', vi: q.explanation };
      });
      await tx.table('quizzes').toCollection().modify((quiz: { settings: { language?: string } }) => {
        quiz.settings.language ??= 'vi';
      });
      await tx.table('attempts').toCollection().modify((a: { results: Record<string, { feedback?: unknown }> }) => {
        for (const r of Object.values(a.results)) {
          if (typeof r.feedback === 'string') r.feedback = { en: '', vi: r.feedback };
        }
      });
    });
    // v3: nhóm phân bổ câu hỏi cho tài liệu (mặc định trọng tâm).
    this.version(3).upgrade(async (tx) => {
      await tx.table('documents').toCollection().modify((d: { focus?: string }) => {
        d.focus ??= 'trongtam';
      });
    });
    // v4: tổng điểm chuyển từ thang 10 sang thang 100.
    this.version(4).upgrade(async (tx) => {
      await tx.table('attempts').toCollection().modify((a: { total: number }) => {
        a.total = Math.round(a.total * 10 * 100) / 100;
      });
    });
  }
}

export const db = new QuizDb();

export const newId = (): string => crypto.randomUUID();

/** Xóa một tài liệu và mọi dữ liệu trích xuất liên quan. */
export async function deleteDocument(documentId: string): Promise<void> {
  await db.transaction('rw', [db.documents, db.files, db.segments, db.knowledgePoints], async () => {
    await db.segments.where('documentId').equals(documentId).delete();
    await db.knowledgePoints.where('documentId').equals(documentId).delete();
    await db.files.delete(documentId);
    await db.documents.delete(documentId);
  });
}

export async function deleteQuiz(quizId: string): Promise<void> {
  await db.transaction('rw', [db.quizzes, db.questions, db.attempts], async () => {
    await db.questions.where('quizId').equals(quizId).delete();
    await db.attempts.where('quizId').equals(quizId).delete();
    await db.quizzes.delete(quizId);
  });
}
