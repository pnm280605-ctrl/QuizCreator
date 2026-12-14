import { describe, expect, it } from 'vitest';
import { matchesAnswer, normalizeAnswer, normalizeLoose, stripDiacritics } from '../src/lib/normalize';

describe('chuẩn hóa chuỗi', () => {
  it('bỏ dấu tiếng Việt, kể cả đ/Đ', () => {
    expect(stripDiacritics('Quang hợp ở thực vật')).toBe('Quang hop o thuc vat');
    expect(stripDiacritics('Đường đi')).toBe('Duong di');
  });

  it('chữ thường, gộp khoảng trắng, bỏ dấu câu', () => {
    expect(normalizeAnswer('  Diệp   Lục.  ')).toBe('diệp lục');
    expect(normalizeAnswer('"Ti thể"!')).toBe('ti thể');
    expect(normalizeAnswer('ATP-ase')).toBe('atp ase');
  });

  it('thống nhất dạng Unicode tổ hợp (NFD) và dựng sẵn (NFC)', () => {
    const nfd = 'Hóa học'.normalize('NFD');
    expect(normalizeAnswer(nfd)).toBe(normalizeAnswer('Hóa học'));
  });

  it('normalizeLoose bỏ cả dấu', () => {
    expect(normalizeLoose('Lục Lạp')).toBe('luc lap');
  });
});

describe('so khớp đáp án điền khuyết', () => {
  const accepted = ['lục lạp', 'chloroplast'];
  it('không phân biệt hoa/thường', () => expect(matchesAnswer('LỤC LẠP', accepted)).toBe(true));
  it('chấp nhận không dấu', () => expect(matchesAnswer('luc lap', accepted)).toBe(true));
  it('chấp nhận khoảng trắng và dấu câu thừa', () => expect(matchesAnswer('  lục   lạp. ', accepted)).toBe(true));
  it('chấp nhận từ đồng nghĩa trong danh sách', () => expect(matchesAnswer('Chloroplast', accepted)).toBe(true));
  it('từ khác thì sai', () => expect(matchesAnswer('ti thể', accepted)).toBe(false));
  it('bỏ trống thì sai', () => {
    expect(matchesAnswer('', accepted)).toBe(false);
    expect(matchesAnswer('   ', accepted)).toBe(false);
  });
  it('không chấp nhận khớp một phần', () => expect(matchesAnswer('lục', accepted)).toBe(false));
});

describe('bỏ ký hiệu Markdown', () => {
  it('**in đậm** khớp với chữ thường', () => {
    expect(normalizeLoose('Bào quan thực hiện hô hấp là **ti thể**.')).toBe(normalizeLoose('Bào quan thực hiện hô hấp là ti thể'));
  });
  it('đáp án điền khuyết có ký hiệu Markdown vẫn khớp', () => expect(matchesAnswer('**ti thể**', ['ti thể'])).toBe(true));
});

describe('đáp án tiếng Anh', () => {
  const accepted = ['mitochondria', 'mitochondrion'];
  it('không phân biệt hoa/thường', () => expect(matchesAnswer('MITOCHONDRIA', accepted)).toBe(true));
  it('bỏ mạo từ ở đầu', () => {
    expect(matchesAnswer('the mitochondria', accepted)).toBe(true);
    expect(matchesAnswer('A mitochondrion', accepted)).toBe(true);
    expect(matchesAnswer('the cell membrane', ['cell membrane'])).toBe(true);
  });
  it('giữ chữ "a" khi nó là đáp án duy nhất', () => {
    expect(matchesAnswer('a', ['a'])).toBe(true);
    expect(matchesAnswer('Chlorophyll a', ['chlorophyll a'])).toBe(true);
  });
  it('gạch nối và khoảng trắng tương đương', () => expect(matchesAnswer('light-dependent', ['light dependent'])).toBe(true));
  it('dấu nháy cong và thẳng tương đương', () => expect(matchesAnswer('Newton’s first law', ["Newton's first law"])).toBe(true));
  it('từ khác thì sai', () => expect(matchesAnswer('ribosome', accepted)).toBe(false));
});
