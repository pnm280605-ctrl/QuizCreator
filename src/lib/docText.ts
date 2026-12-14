import type { SegmentRecord, SegmentType } from '../schemas/domain';

const TYPE_TAG: Partial<Record<SegmentType, string>> = {
  heading: 'TIÊU ĐỀ',
  emphasis: 'NHẤN MẠNH',
  box: 'KHUNG/GHI NHỚ',
  note: 'LƯU Ý',
  table: 'BẢNG',
  formula: 'CÔNG THỨC',
  example: 'VÍ DỤ',
};

/** Định dạng các đoạn thành văn bản có nhãn trang / mục / loại để gửi cho model. */
export function segmentsToText(segments: SegmentRecord[], fileName?: string): string {
  const lines: string[] = [];
  if (fileName) lines.push(`### File: ${fileName}`);
  let lastPage = -1;
  let lastSection = '';
  for (const s of segments) {
    if (s.page !== lastPage) {
      lines.push(`\n[Trang ${s.page}]`);
      lastPage = s.page;
    }
    if (s.section && s.section !== lastSection) {
      lines.push(`[Mục: ${s.section}]`);
      lastSection = s.section;
    }
    const tags = [TYPE_TAG[s.type], s.isSupplementary ? 'ĐỌC THÊM' : undefined].filter(Boolean);
    lines.push(tags.length ? `[${tags.join(', ')}] ${s.content}` : s.content);
  }
  return lines.join('\n');
}

/** Chia danh sách đoạn thành các nhóm có tổng số ký tự không quá maxChars. */
export function chunkSegments(segments: SegmentRecord[], maxChars: number): SegmentRecord[][] {
  const groups: SegmentRecord[][] = [];
  let current: SegmentRecord[] = [];
  let size = 0;
  for (const s of segments) {
    const len = s.content.length + 40;
    if (current.length && size + len > maxChars) {
      groups.push(current);
      current = [];
      size = 0;
    }
    current.push(s);
    size += len;
  }
  if (current.length) groups.push(current);
  return groups;
}

/** Tên mục cấp cao nhất (chương), dùng cho bộ lọc phạm vi. */
export function topSection(section: string): string {
  return section.split('>')[0]?.trim() ?? '';
}
