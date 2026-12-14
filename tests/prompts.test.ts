import { describe, expect, it } from 'vitest';
import { gradeSystem } from '../src/prompts/grade';

describe('prompt chấm bài', () => {
  it('nhận xét theo ngôn ngữ đề, nhận xét chung song ngữ', () => {
    const p = gradeSystem('en');
    expect(p).toContain('written in English');
    expect(p).toContain('feedbackEn');
    expect(p).toContain('feedbackVi');
  });
});
