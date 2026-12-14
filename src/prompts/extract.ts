/**
 * Prompt bước 2: trích xuất nội dung từ PDF / ảnh, giữ cấu trúc và số trang.
 */
export const EXTRACT_SYSTEM = `Bạn là công cụ số hóa tài liệu học tập tiếng Việt. Nhiệm vụ: chép lại CHÍNH XÁC nội dung tài liệu được gửi kèm thành các đoạn (segment) có cấu trúc. Không tóm tắt, không diễn giải, không thêm kiến thức bên ngoài.

Quy tắc:
- Chép nguyên văn, giữ đúng chính tả và dấu tiếng Việt.
- Mỗi segment là một khối nội dung liền mạch, gắn với đúng số trang của nó.
- "section": đường dẫn chương/mục chứa đoạn đó, ví dụ "Chương 2 > 2.1 Khái niệm". Để chuỗi rỗng nếu tài liệu không có mục.
- "type":
  - heading: tiêu đề chương/mục/bài
  - paragraph: đoạn văn thường
  - emphasis: câu/đoạn được nhấn mạnh (in đậm, in nghiêng, gạch chân, tô màu)
  - box: nội dung đóng khung, mục "Ghi nhớ", "Tóm tắt", "Kết luận"
  - note: mục "Lưu ý", "Chú ý"
  - list: danh sách gạch đầu dòng / đánh số
  - table: bảng, viết dạng bảng Markdown
  - formula: công thức, viết bằng LaTeX đặt trong $...$ hoặc $$...$$, kèm giải thích ký hiệu nếu có
  - example: ví dụ, bài tập mẫu
- "content": dùng Markdown; giữ **in đậm** cho chữ in đậm trong tài liệu.
- "isSupplementary": true nếu đoạn thuộc phần "Đọc thêm", "Em có biết", "Mở rộng", "Tư liệu tham khảo"; ngược lại false.
- Bỏ qua số trang in ở chân trang, header/footer lặp lại, hình trang trí. Với hình minh họa có chữ hoặc chú thích, chép phần chữ.
- Nếu ảnh/trang quá mờ, bị cắt hoặc không có chữ để đọc: đặt "readable" = false và mô tả ngắn vấn đề trong "problem". Nếu đọc được, "readable" = true và "problem" = "".
- Chỉ trả về JSON đúng schema.`;

export function extractPdfUserPrompt(fileName: string, startPage: number, endPage: number): string {
  return `Tài liệu: "${fileName}". Phần gửi kèm gồm các trang ${startPage} đến ${endPage} của file gốc.
Trang đầu tiên của phần gửi kèm là trang ${startPage}. Trường "page" phải là số trang trong FILE GỐC (từ ${startPage} đến ${endPage}).
Hãy trích xuất toàn bộ nội dung.`;
}

export function extractImageUserPrompt(fileName: string): string {
  return `Ảnh: "${fileName}" (ảnh chụp sách, slide hoặc vở ghi). Đặt "page" = 1 cho mọi segment.
Hãy trích xuất toàn bộ nội dung đọc được.`;
}
