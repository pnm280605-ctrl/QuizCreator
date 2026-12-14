# QuizCreator – Làm đề thi trắc nghiệm và tự luận

Web app tĩnh để làm đề soạn sẵn: nhập file đề JSON → làm bài từng câu → **bấm Kiểm tra là biết ngay đúng/sai, đáp án và giải thích** → nộp bài để lưu điểm vào lịch sử.

- Không có máy chủ riêng; đề và bài làm lưu trong **IndexedDB** của trình duyệt.
- Ba dạng câu: trắc nghiệm, điền khuyết, trả lời ngắn. Mỗi câu có đáp án, giải thích song ngữ (English + Tiếng Việt), trích dẫn và nguồn (tên file, số trang).
- Không giới hạn và không tính thời gian làm bài.
- Giao diện tiếng Việt.

## Công nghệ

| Thành phần | Lựa chọn |
|---|---|
| Build | Vite + TypeScript + React (site tĩnh) |
| Validate JSON | Zod |
| Lưu trữ | Dexie (IndexedDB) |
| Chấm câu trả lời ngắn (tùy chọn) | Gemini API qua SDK `@google/genai` |
| Test | Vitest |

## Chạy cục bộ

Cần Node.js 20 trở lên.

```bash
npm install
npm run dev        # mở http://localhost:5173
npm test           # chạy test
npm run build      # build ra thư mục dist/
```

## Cách dùng

1. Mở app là có sẵn **10 đề Product Management** (50 câu mỗi đề: 35 trắc nghiệm, 8 điền khuyết, 7 trả lời ngắn; không gồm Ch1, Ch5, Ch10 6th và Ch12; các chương trước giữa kỳ Ch4, 6, 7, 8, 9 chỉ có trắc nghiệm). Muốn thêm đề khác: trang **Đề thi** → **Chọn file đề…** → chọn một hay nhiều file `.json` (định dạng ở dưới).
2. Bấm **Làm bài**. Mặc định hiện **từng câu** (chuyển sang **Cả đề** nếu muốn xem tất cả).
3. Trả lời rồi bấm **Kiểm tra** (bỏ trống thì nút là **Xem đáp án**). Câu được khóa lại và hiện ngay:
   - Trắc nghiệm: phương án đúng tô xanh, phương án bạn chọn sai tô đỏ.
   - Điền khuyết: câu trả lời của bạn và các đáp án chấp nhận. So khớp không phân biệt hoa/thường, có/không dấu, dấu câu, khoảng trắng thừa và mạo từ tiếng Anh ở đầu.
   - Trả lời ngắn: đáp án mẫu và các ý chính. Bạn **tự chấm** từng ý (*Không có* / *Một phần* / *Đủ ý* = 0 / 0,5 / 1 điểm) rồi bấm **Lưu điểm tự chấm**.
   - Giải thích song ngữ, trích dẫn và nguồn.
4. Thanh trên cùng cho biết số câu đã kiểm tra và điểm tạm tính. Ô số câu tô xanh (đúng), vàng (đúng một phần) hoặc đỏ (sai).
5. Bấm **Nộp bài** để xem trang kết quả (thang 100) và lưu vào lịch sử dưới tên đề.

## Chấm câu trả lời ngắn bằng Gemini (tùy chọn)

Câu trả lời ngắn chưa tự chấm sẽ được Gemini chấm theo từng ý chính khi nộp bài, nếu có API key:

1. Vào [Google AI Studio](https://aistudio.google.com/apikey), tạo API key.
2. Mở ứng dụng → **Cài đặt** → dán key → **Lưu key**.

- Key được lưu trong `localStorage` của **trình duyệt này**. Không dùng trên máy công cộng; dùng xong bấm **Xóa key**. Key không bao giờ nằm trong mã nguồn hay bản build.
- Nếu chưa có key hoặc hết hạn mức, ứng dụng ngừng gọi API sau lỗi đầu tiên, tạm tính 0 điểm cho các câu đó và hiện ô **Tự chấm** ở trang kết quả. Khi có hạn mức trở lại, bấm **Chấm lại**.
- Tên model nằm trong `src/config.ts`; prompt chấm nằm trong `src/prompts/grade.ts`.

## Deploy lên GitHub Pages

Workflow `.github/workflows/deploy.yml` tự chạy test, build và deploy mỗi khi push lên nhánh `main`.

1. Vào repo trên GitHub → **Settings** → **Pages**.
2. Ở **Build and deployment** → **Source**, chọn **GitHub Actions**.
3. Push code lên nhánh `main` (hoặc vào tab **Actions** → **Deploy lên GitHub Pages** → **Run workflow**).
4. Khi workflow xong, site có tại `https://<tên-người-dùng>.github.io/<tên-repo>/`.

Đường dẫn gốc (base path) được đặt tự động theo tên repo qua biến `BASE_PATH`. Ứng dụng dùng định tuyến dạng `#/...` nên tải lại trang không bị lỗi 404.

## Đề có sẵn

Mọi file `.json` trong `src/data/builtin/` được đóng gói vào app. Lần đầu mở app trên một trình duyệt, các đề này được nạp vào IndexedDB (`src/services/builtinQuizzes.ts`). Mỗi đề chỉ nạp một lần: xóa đề thì không bị nạp lại, và đề trùng tên với đề đã nhập tay sẽ được bỏ qua. Thêm đề có sẵn mới: chép file `.json` vào thư mục này rồi push lên `main`. Khi thay bộ đề, đặt tên đề mới khác tên cũ và thêm tên đề cũ vào `RETIRED_TITLES`: đề cũ chưa có bài làm sẽ tự bị xóa khỏi trình duyệt, đề đã có bài làm được giữ lại.

## Định dạng file đề

File được kiểm tra bằng Zod (`src/services/importQuiz.ts`); nếu sai định dạng, ứng dụng báo câu nào sai và sai ở đâu. `timerMinutes` vẫn được chấp nhận trong file nhưng không còn dùng.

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

## Cấu trúc thư mục

```
src/
  config.ts            cấu hình model, số lần thử lại
  prompts/             prompt chấm câu trả lời ngắn
  schemas/             kiểu dữ liệu + schema Zod
  services/            nhập đề, chấm bài, gọi Gemini
  lib/                 chuẩn hóa chuỗi, chấm điểm, API key, JSON
  db/                  IndexedDB (Dexie)
  pages/, components/  giao diện
tests/                 test Vitest
```
