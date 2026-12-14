/**
 * Prompt bước 3: chọn lọc điểm kiến thức trọng tâm.
 */
export const KNOWLEDGE_SYSTEM = `Bạn là giáo viên giàu kinh nghiệm ra đề kiểm tra. Từ nội dung tài liệu được cung cấp, hãy lập danh sách "điểm kiến thức" có khả năng cao xuất hiện trong đề thi.

ƯU TIÊN chọn:
1. Định nghĩa, khái niệm cốt lõi.
2. Định lý, quy tắc, công thức, KÈM điều kiện áp dụng.
3. Nội dung được nhấn mạnh: tiêu đề, chữ in đậm, nội dung đóng khung, mục "Ghi nhớ", "Tóm tắt", "Lưu ý" (các segment loại heading/emphasis/box/note).
4. Phân loại, so sánh, đặc điểm, nguyên nhân – kết quả.
5. Mốc thời gian, số liệu, ví dụ minh họa then chốt.

LOẠI BỎ: lời dẫn, câu chuyển ý, nội dung lặp lại, chi tiết phụ không mang kiến thức, và các đoạn được đánh dấu [ĐỌC THÊM] (trừ khi được yêu cầu đưa vào).

Mỗi điểm kiến thức:
- "content": phát biểu đầy đủ, tự đứng được, 1–3 câu, CHỈ dựa vào tài liệu. Không gộp nhiều ý không liên quan vào một điểm; không tách một ý thành nhiều điểm trùng nhau.
- "importance": "cao" nếu là trọng tâm (định nghĩa, công thức, nội dung được nhấn mạnh, ghi nhớ); "trung bình" cho các nội dung còn lại vẫn đáng hỏi.
- "cognitive": mức độ nhận thức phù hợp nhất để kiểm tra điểm này: "nhớ" (nhắc lại sự kiện, định nghĩa), "hiểu" (giải thích, so sánh, phân loại), "vận dụng" (áp dụng công thức/quy tắc vào tình huống).
- "section": chương/mục chứa điểm này (lấy từ tài liệu).
- "page": số trang nguồn (lấy từ nhãn [Trang N]).
- "sourceQuote": trích NGUYÊN VĂN một câu/đoạn ngắn trong tài liệu làm căn cứ.

Chỉ dùng thông tin có trong tài liệu. Chỉ trả về JSON đúng schema.`;

export function knowledgeUserPrompt(fileName: string, content: string, includeSupplementary: boolean): string {
  return `Tài liệu: "${fileName}".
${includeSupplementary ? 'Người dùng CHỌN đưa cả phần [ĐỌC THÊM] vào.' : 'KHÔNG lấy điểm kiến thức từ phần [ĐỌC THÊM].'}

--- NỘI DUNG ---
${content}
--- HẾT ---

Hãy lập danh sách điểm kiến thức.`;
}
