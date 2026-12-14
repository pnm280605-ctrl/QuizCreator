# QuizCreator – Tạo đề thi từ tài liệu bài học

Web app tĩnh: tải lên PDF hoặc ảnh (sách, slide, vở ghi) → Gemini đọc nội dung → chọn lọc **điểm kiến thức trọng tâm** → sinh đề **trắc nghiệm / tự luận / kết hợp** bám sát tài liệu → làm bài và chấm điểm ngay trên web.

- Không có máy chủ riêng: trình duyệt gọi thẳng Gemini API bằng key của bạn.
- Tài liệu, đề thi và bài làm lưu trong **IndexedDB** của trình duyệt.
- Mỗi câu hỏi có đáp án, giải thích, trích dẫn nguyên văn và nguồn (tên file, số trang).
- Tài liệu tiếng Anh hoặc tiếng Việt. Chọn **ngôn ngữ đề** (English / Tiếng Việt, mặc định English) khi tạo đề. Phần **giải thích luôn có cả tiếng Anh và tiếng Việt**. Giao diện ứng dụng bằng tiếng Việt.

## Công nghệ

| Thành phần | Lựa chọn |
|---|---|
| Build | Vite + TypeScript + React (site tĩnh) |
| AI | Gemini API qua SDK chính thức `@google/genai` |
| Validate JSON | Zod (dùng chung làm schema gửi cho Gemini) |
| Lưu trữ | Dexie (IndexedDB) |
| Chia nhỏ PDF | pdf-lib |
| Test | Vitest |

## Chạy cục bộ

Cần Node.js 20 trở lên.

```bash
npm install
npm run dev        # mở http://localhost:5173
npm test           # chạy test
npm run build      # build ra thư mục dist/
```

Có sẵn tài liệu mẫu trong `samples/` để thử: tiếng Anh (`photosynthesis.pdf`, `respiration.png`) và tiếng Việt (`quang-hop.pdf`, `ho-hap.png`).

## Lấy và nhập Gemini API key

1. Vào [Google AI Studio](https://aistudio.google.com/apikey), đăng nhập tài khoản Google.
2. Bấm **Create API key** và sao chép key.
3. Mở ứng dụng → **Cài đặt** → dán key → **Lưu key**.

Lưu ý:
- Key được lưu trong `localStorage` của **trình duyệt này**. Không dùng trên máy công cộng; dùng xong bấm **Xóa key**.
- Key không bao giờ nằm trong mã nguồn hay bản build.
- Gói miễn phí của Gemini có giới hạn số request mỗi phút và mỗi ngày (Google thay đổi hạn mức theo thời gian). Tạo một đề cần khoảng 3–6 request. Khi chạm giới hạn, ứng dụng tự thử lại; nếu vẫn lỗi, đợi rồi thử lại sau.
- Theo điều khoản của Google, dữ liệu gửi qua gói miễn phí có thể được dùng để cải thiện sản phẩm. Không tải lên tài liệu nhạy cảm.

## Deploy lên GitHub Pages

Workflow `.github/workflows/deploy.yml` tự chạy test, build và deploy mỗi khi push lên nhánh `main`.

1. Vào repo trên GitHub → **Settings** → **Pages**.
2. Ở **Build and deployment** → **Source**, chọn **GitHub Actions**.
3. Push code lên nhánh `main` (hoặc vào tab **Actions** → **Deploy lên GitHub Pages** → **Run workflow**).
4. Khi workflow xong, site có tại `https://<tên-người-dùng>.github.io/<tên-repo>/`.

Đường dẫn gốc (base path) được đặt tự động theo tên repo qua biến `BASE_PATH`. Ứng dụng dùng định tuyến dạng `#/...` nên tải lại trang không bị lỗi 404.

## Cấu hình

Mọi thiết lập nằm trong `src/config.ts`:

- `model`: tên model Gemini (mặc định `gemini-3.8-flash`). Nếu báo lỗi không tìm thấy model hoặc hết hạn mức, đổi sang model khác có trong gói của bạn.
- `pdfPagesPerChunk`, `maxInlineBytes`: PDF dài hoặc nặng được chia thành nhiều phần, mỗi phần một request, có thanh tiến trình.
- `maxFileBytes`, `maxPdfPages`: giới hạn file tải lên.
- `questionsPerBatch`, `maxJsonRetries`, `maxNetworkRetries`: số câu mỗi lần sinh, số lần sinh lại khi JSON sai, số lần thử lại khi lỗi mạng hoặc giới hạn tốc độ.

Các prompt gửi cho Gemini nằm riêng trong `src/prompts/` để dễ chỉnh sửa.

## Cách hoạt động

1. **Trích xuất** (`src/services/extract.ts`): gửi PDF (theo từng phần trang) hoặc ảnh cho Gemini. Kết quả là các đoạn có số trang, chương/mục và loại (tiêu đề, in đậm, khung ghi nhớ, lưu ý, bảng, công thức, ví dụ, đọc thêm). Ảnh mờ hoặc không có chữ sẽ được báo lỗi.
2. **Chọn lọc kiến thức** (`src/services/knowledge.ts`): tạo danh sách điểm kiến thức gồm nội dung, mức quan trọng, mức độ nhận thức, nguồn và trích dẫn. Bạn bỏ chọn hoặc thêm điểm trước khi tạo đề.
3. **Sinh câu hỏi** (`src/services/generate.ts`):
   - Mỗi tài liệu thuộc nhóm **Trọng tâm** hoặc **Ít tập trung** (chọn ở trang Tài liệu). Khi phạm vi đề có cả hai nhóm, trang Tạo đề có thanh chỉnh tỉ lệ câu hỏi (mặc định 70% trọng tâm / 30% ít tập trung). Nhóm nào thiếu điểm kiến thức thì phần câu dư chuyển sang nhóm kia.
   - Mỗi câu gắn với một điểm kiến thức. Ưu tiên điểm quan trọng cao và rải đều giữa các chương, không hỏi trùng ý. Số câu tối đa bằng số điểm kiến thức đã chọn.
   - Câu hỏi, phương án và đáp án viết bằng ngôn ngữ đề đã chọn; trích dẫn giữ nguyên ngôn ngữ của tài liệu; giải thích song ngữ.
   - Gemini trả JSON theo schema cố định, được validate bằng Zod; sai thì sinh lại.
   - Mỗi câu kèm phần tự kiểm tra (có căn cứ? có mơ hồ?). Ứng dụng còn đối chiếu trích dẫn với nội dung đã trích xuất. Câu không đạt bị loại và sinh lại; nếu vẫn thiếu, ứng dụng báo rõ số câu tạo được.
4. **Chấm điểm** (`src/lib/grading.ts`, `src/services/grade.ts`):
   - Trắc nghiệm và điền khuyết chấm ngay trên trình duyệt. Điền khuyết so khớp sau khi chuẩn hóa: không phân biệt hoa/thường, có/không dấu, bỏ dấu câu, khoảng trắng thừa và mạo từ tiếng Anh ở đầu ("the mitochondria" = "mitochondria"). Các biến thể như British/American, số ít/số nhiều được Gemini liệt kê sẵn trong danh sách đáp án chấp nhận.
   - Trả lời ngắn do Gemini chấm từng ý chính (0 / 0,5 / 1). Bài làm bằng tiếng Anh hay tiếng Việt đều được chấp nhận. Nhận xét từng ý theo ngôn ngữ đề; nhận xét chung song ngữ. Mỗi câu tối đa 1 điểm, chia đều cho các ý.
   - Tổng điểm quy về thang 10.

## Nhập đề soạn sẵn (không cần API key)

Ở trang **Lịch sử**, bấm **Chọn file đề…** để nạp đề soạn sẵn ở dạng JSON (chọn được nhiều file cùng lúc). Bước này không gọi Gemini, nên dùng được cả khi hết hạn mức. Trắc nghiệm và điền khuyết vẫn chấm ngay trên trình duyệt; riêng câu trả lời ngắn vẫn cần key để chấm. File được kiểm tra bằng Zod (`src/services/importQuiz.ts`); nếu sai định dạng, ứng dụng báo câu nào sai và sai ở đâu.

```json
{
  "format": "quizcreator-quiz",
  "version": 1,
  "title": "Tên đề",
  "language": "en",
  "timerMinutes": 60,
  "questions": [
    {
      "type": "mcq",
      "question": "…?",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": { "en": "…", "vi": "…" },
      "source": { "fileName": "Ch11.pdf", "page": 4 },
      "sourceQuote": "trích nguyên văn",
      "cognitive": "nhớ"
    },
    { "type": "fill", "text": "Câu có một chỗ trống ____.", "acceptedAnswers": ["đáp án"], "explanation": { "en": "…", "vi": "…" }, "source": { "fileName": "Ch11.pdf", "page": 5 } },
    { "type": "short", "question": "…?", "modelAnswer": "…", "keyPoints": ["ý 1", "ý 2"], "explanation": { "en": "…", "vi": "…" }, "source": { "fileName": "Ch11.pdf", "page": 6 } }
  ]
}
```

### Câu trả lời ngắn khi không dùng được Gemini

Trắc nghiệm và điền khuyết luôn được chấm ngay trên trình duyệt. Câu trả lời ngắn được Gemini chấm theo từng ý chính. Nếu chưa có key hoặc đã hết hạn mức, ứng dụng ngừng gọi API sau lỗi đầu tiên, tạm tính 0 điểm cho các câu đó và hiện ô **Tự chấm** ở trang kết quả. Ở mỗi ý chính, chọn *Không có* / *Một phần* / *Đủ ý* (0 / 0,5 / 1 điểm) rồi bấm **Lưu điểm tự chấm**. Tổng điểm được tính lại và lưu vào lịch sử. Khi có hạn mức trở lại, có thể bấm **Chấm lại** để Gemini chấm.

## Cấu trúc thư mục

```
src/
  config.ts            cấu hình model, giới hạn
  prompts/             prompt cho từng bước
  schemas/             kiểu dữ liệu + schema Zod
  services/            gọi Gemini, xử lý file, trích xuất, chọn lọc, sinh đề, chấm
  lib/                 chuẩn hóa chuỗi, chấm điểm, phân bổ câu hỏi, JSON
  db/                  IndexedDB (Dexie)
  pages/, components/  giao diện
tests/                 test Vitest
samples/               tài liệu mẫu
```
