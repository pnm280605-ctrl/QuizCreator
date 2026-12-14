/**
 * Prompt bước 2: trích xuất nội dung từ PDF / ảnh, giữ cấu trúc và số trang.
 * Tài liệu có thể bằng tiếng Anh hoặc tiếng Việt; nội dung được chép nguyên ngôn ngữ gốc.
 */
export const EXTRACT_SYSTEM = `You digitize study materials (textbooks, slides, handwritten notes). The document may be in English or Vietnamese. Transcribe its content EXACTLY into structured segments. Do not summarize, paraphrase, translate, or add outside knowledge.

Rules:
- Copy text verbatim in its ORIGINAL language, with original spelling, capitalization and diacritics.
- Each segment is one coherent block of content, tagged with its correct page number.
- "section": the chapter/section path containing the segment, e.g. "Chapter 2 > 2.1 Definitions" or "Chương 2 > 2.1 Khái niệm". Use an empty string if the document has no sections.
- "type":
  - heading: chapter/section/lesson title
  - paragraph: normal paragraph
  - emphasis: emphasized sentence/passage (bold, italic, underlined, highlighted, colored)
  - box: boxed content, "Key points", "Remember", "Summary", "Key terms", "Conclusion", "Ghi nhớ", "Tóm tắt"
  - note: "Note", "Caution", "Important", "Tip", "Lưu ý", "Chú ý"
  - list: bulleted / numbered list
  - table: table, written as a Markdown table
  - formula: formula/equation in LaTeX inside $...$ or $$...$$, with symbol explanations if present
  - example: example, worked example, sample exercise
- "content": Markdown; keep **bold** for bold text in the document.
- "isSupplementary": true if the segment belongs to an optional section such as "Further reading", "Did you know?", "Extension", "Enrichment", "Fun fact", "Đọc thêm", "Em có biết", "Mở rộng"; otherwise false.
- Skip printed page numbers, repeated headers/footers and decorative images. For figures with text or captions, transcribe the text.
- If the image/page is too blurry, cut off, or has no readable text: set "readable" = false and briefly describe the problem in "problem". If readable, "readable" = true and "problem" = "".
- Return JSON matching the schema only.`;

export function extractPdfUserPrompt(fileName: string, startPage: number, endPage: number): string {
  return `Document: "${fileName}". The attached part contains pages ${startPage} to ${endPage} of the original file.
The first page of the attachment is page ${startPage}. The "page" field must be the page number in the ORIGINAL FILE (from ${startPage} to ${endPage}).
Extract all content.`;
}

export function extractImageUserPrompt(fileName: string): string {
  return `Image: "${fileName}" (photo of a textbook page, slide, or notebook). Set "page" = 1 for every segment.
Extract all readable content.`;
}
