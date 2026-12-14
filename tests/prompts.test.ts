import { describe, expect, it } from 'vitest';
import { generateSystem } from '../src/prompts/generate';
import { gradeSystem } from '../src/prompts/grade';

describe('prompt theo ngôn ngữ đề', () => {
  it('đề tiếng Anh yêu cầu viết câu hỏi bằng English và giải thích song ngữ', () => {
    const p = generateSystem('en');
    expect(p).toContain('QUIZ LANGUAGE: English');
    expect(p).toContain('explanationEn');
    expect(p).toContain('explanationVi');
  });
  it('đề tiếng Việt', () => expect(generateSystem('vi')).toContain('QUIZ LANGUAGE: Vietnamese'));
  it('chấm bài: nhận xét theo ngôn ngữ đề, nhận xét chung song ngữ', () => {
    const p = gradeSystem('en');
    expect(p).toContain('written in English');
    expect(p).toContain('feedbackEn');
    expect(p).toContain('feedbackVi');
  });
});
