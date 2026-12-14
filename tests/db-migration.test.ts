import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { QuizDb } from '../src/db/db';

describe('nâng cấp IndexedDB lên v2, v3, v4', () => {
  it('chuyển giải thích / nhận xét dạng chuỗi sang song ngữ và thêm ngôn ngữ đề', async () => {
    const name = 'migration-test';
    const old = new Dexie(name);
    old.version(1).stores({
      documents: 'id, createdAt', files: 'documentId', segments: 'id, documentId, [documentId+order]',
      knowledgePoints: 'id, documentId, [documentId+order]', quizzes: 'id, createdAt',
      questions: 'id, quizId, [quizId+order]', attempts: 'id, quizId, submittedAt',
    });
    await old.table('documents').add({ id: 'd', fileName: 'a.pdf', createdAt: 1 });
    await old.table('quizzes').add({ id: 'z', title: 't', settings: { mode: 'tracnghiem' }, questionCount: 1, createdAt: 1 });
    await old.table('questions').add({ id: 'q', quizId: 'z', order: 0, explanation: 'Giải thích cũ' });
    await old.table('attempts').add({ id: 'a', quizId: 'z', results: { q: { feedback: 'Nhận xét cũ' } }, total: 8.75 });
    old.close();

    const db = new QuizDb(name);
    const q = (await db.questions.get('q'))!;
    expect(q.explanation).toEqual({ en: '', vi: 'Giải thích cũ' });
    expect((await db.quizzes.get('z'))!.settings.language).toBe('vi');
    expect((await db.attempts.get('a'))!.results.q!.feedback).toEqual({ en: '', vi: 'Nhận xét cũ' });
    expect((await db.documents.get('d'))!.focus).toBe('trongtam');
    expect((await db.attempts.get('a'))!.total).toBe(87.5);
    db.close();
  });
});
