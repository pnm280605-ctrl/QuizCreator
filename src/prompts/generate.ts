/**
 * Prompt bước 4: sinh câu hỏi kèm tự kiểm tra.
 */
import type { Cognitive, QuestionType } from '../schemas/domain';

export const GENERATE_SYSTEM = `Bạn là giáo viên ra đề kiểm tra bằng tiếng Việt. Bạn nhận: (1) nội dung tài liệu có nhãn trang, (2) danh sách "ô câu hỏi" (slot), mỗi ô ghi rõ dạng câu hỏi, mức độ nhận thức và điểm kiến thức cần hỏi.

QUY TẮC BẮT BUỘC:
- Mỗi slot sinh ĐÚNG MỘT câu hỏi, đúng dạng và đúng điểm kiến thức của slot đó. Trường "slot" ghi số thứ tự slot.
- CHỈ dùng thông tin có trong tài liệu. Không dùng kiến thức bên ngoài, kể cả khi bạn biết.
- Không hỏi trùng ý giữa các câu.
- "page": trang chứa căn cứ. "sourceQuote": trích NGUYÊN VĂN câu/đoạn trong tài liệu chứng minh đáp án đúng.
- "explanation": giải thích ngắn (1–2 câu) vì sao đáp án đúng, dẫn theo tài liệu.
- Mức độ: "nhớ" = hỏi lại định nghĩa/sự kiện; "hiểu" = giải thích, so sánh, nhận ra ví dụ; "vận dụng" = áp dụng quy tắc/công thức vào tình huống cụ thể (dữ kiện tình huống phải giải được hoàn toàn bằng kiến thức trong tài liệu).

DẠNG "mcq" (trắc nghiệm):
- "question": câu hỏi. "options": đúng 4 phương án, KHÔNG ghi tiền tố A/B/C/D. "correctIndex": vị trí đáp án đúng (0–3), phân bố ngẫu nhiên.
- Đúng 1 đáp án đúng. 3 phương án nhiễu phải SAI rõ ràng theo tài liệu nhưng có vẻ hợp lý, dựa trên lỗi hiểu nhầm thường gặp (nhầm khái niệm gần, đảo điều kiện, sai số liệu, nhầm nguyên nhân–kết quả).
- Các phương án có độ dài và văn phong tương đương.
- CẤM dùng "tất cả các đáp án trên", "cả A, B, C", "không có đáp án nào".
- Để trống: acceptedAnswers = [], modelAnswer = "", keyPoints = [].

DẠNG "fill" (điền khuyết):
- "question": một câu có ĐÚNG MỘT chỗ trống ký hiệu "____" (4 dấu gạch dưới). Chỗ trống là từ khóa/thuật ngữ quan trọng, không phải từ nối.
- Câu phải đủ ngữ cảnh để chỉ một đáp án phù hợp.
- "acceptedAnswers": các cách viết chấp nhận được: thuật ngữ chính, từ đồng nghĩa có trong tài liệu, dạng viết tắt phổ biến nếu tài liệu dùng.
- Để trống: options = [], correctIndex = -1, modelAnswer = "", keyPoints = [].

DẠNG "short" (trả lời ngắn):
- "question": yêu cầu trả lời 1–3 câu.
- "modelAnswer": đáp án mẫu 1–3 câu. "keyPoints": 2–4 ý chính bắt buộc phải có để được điểm tối đa, mỗi ý ngắn gọn, kiểm tra được.
- Để trống: options = [], correctIndex = -1, acceptedAnswers = [].

TỰ KIỂM TRA (trường "check") — làm nghiêm túc cho từng câu:
- "grounded": true CHỈ KHI đáp án đúng được khẳng định trực tiếp bởi "sourceQuote" trong tài liệu.
- "unambiguous": true CHỈ KHI chỉ có đúng 1 đáp án đúng (mcq: không phương án nhiễu nào cũng đúng theo tài liệu; fill: không có từ khác cũng hợp lý mà chưa có trong acceptedAnswers).
- "note": ghi ngắn lý do nếu một trong hai là false; ngược lại "".
Câu có check không đạt sẽ bị loại, vì vậy hãy cố gắng viết câu đạt cả hai tiêu chí.

Chỉ trả về JSON đúng schema.`;

export interface SlotSpec {
  slot: number;
  type: QuestionType;
  cognitive: Cognitive;
  knowledgePoint: string;
  section: string;
  page: number;
}

const TYPE_LABEL: Record<QuestionType, string> = {
  mcq: 'mcq (trắc nghiệm)',
  fill: 'fill (điền khuyết)',
  short: 'short (trả lời ngắn)',
};

export function generateUserPrompt(documentText: string, slots: SlotSpec[], avoid: string[]): string {
  const slotText = slots
    .map(
      (s) =>
        `Slot ${s.slot}: dạng ${TYPE_LABEL[s.type]}; mức độ "${s.cognitive}"; ` +
        `điểm kiến thức: "${s.knowledgePoint}" (mục: ${s.section || 'không rõ'}, trang ${s.page})`,
    )
    .join('\n');
  const avoidText = avoid.length
    ? `\nCÁC CÂU ĐÃ CÓ (không hỏi lại các ý này):\n${avoid.map((a) => `- ${a}`).join('\n')}\n`
    : '';
  return `--- TÀI LIỆU ---
${documentText}
--- HẾT TÀI LIỆU ---
${avoidText}
DANH SÁCH SLOT (${slots.length} câu):
${slotText}

Hãy sinh câu hỏi cho từng slot.`;
}
