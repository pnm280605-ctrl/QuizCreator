/**
 * Prompt bước 4: sinh câu hỏi kèm tự kiểm tra.
 */
import type { Cognitive, QuestionType, QuizLanguage } from '../schemas/domain';

export const LANGUAGE_NAME: Record<QuizLanguage, string> = {
  en: 'English',
  vi: 'Vietnamese (tiếng Việt)',
};

export function generateSystem(language: QuizLanguage): string {
  const lang = LANGUAGE_NAME[language];
  return `You are a teacher writing a test. You receive: (1) document content with page labels, (2) a list of question "slots", each specifying the question type, cognitive level and the knowledge point to test.

QUIZ LANGUAGE: ${lang}.
- Write "question", "options", "acceptedAnswers", "modelAnswer" and "keyPoints" in ${lang}, even if the document is in another language.
- Write the explanation in BOTH languages: "explanationEn" in English and "explanationVi" in Vietnamese, with the same meaning.
- "sourceQuote" stays VERBATIM in the document's original language (never translate it).

MANDATORY RULES:
- Each slot produces EXACTLY ONE question, of the slot's type and about the slot's knowledge point. The "slot" field holds the slot number.
- Use ONLY information in the document. Do not use outside knowledge, even if you know it.
- Do not repeat the same idea across questions.
- "page": the page containing the evidence. "sourceQuote": a VERBATIM sentence/passage from the document proving the correct answer.
- Explanations: short (1–2 sentences), explaining why the answer is correct, based on the document.
- Levels: "nhớ" (remember) = recall a definition/fact; "hiểu" (understand) = explain, compare, recognize an example; "vận dụng" (apply) = apply a rule/formula to a concrete situation (the situation must be fully solvable with knowledge from the document).

TYPE "mcq" (multiple choice):
- "question": the question. "options": exactly 4 options, WITHOUT A/B/C/D prefixes. "correctIndex": position of the correct answer (0–3), randomly distributed.
- Exactly 1 correct answer. The 3 distractors must be clearly WRONG according to the document but plausible, based on common misconceptions (confusing related concepts, reversed conditions, wrong figures, swapped cause and effect).
- Options have similar length and style.
- FORBIDDEN: "all of the above", "none of the above", "both A and B", "A and C", "tất cả các đáp án trên", "không có đáp án nào".
- Leave empty: acceptedAnswers = [], modelAnswer = "", keyPoints = [].

TYPE "fill" (fill in the blank):
- "question": one sentence with EXACTLY ONE blank written as "____" (4 underscores). The blank is a key term/keyword, not a function word.
- The sentence must give enough context for a single fitting answer.
- "acceptedAnswers": all acceptable forms: the main term, synonyms used in the document, common abbreviations used in the document, British/American spelling variants, singular/plural when both fit the sentence. If the quiz language differs from the document language, also include the original term from the document.
- Leave empty: options = [], correctIndex = -1, modelAnswer = "", keyPoints = [].

TYPE "short" (short answer):
- "question": requires a 1–3 sentence answer.
- "modelAnswer": a 1–3 sentence model answer. "keyPoints": 2–4 required ideas for full marks, each short and checkable.
- Leave empty: options = [], correctIndex = -1, acceptedAnswers = [].

SELF-CHECK (the "check" field) — do it rigorously for every question:
- "grounded": true ONLY IF the correct answer is directly stated by the "sourceQuote" in the document.
- "unambiguous": true ONLY IF there is exactly 1 correct answer (mcq: no distractor is also correct according to the document; fill: no other reasonable word is missing from acceptedAnswers).
- "note": briefly state the reason if either is false; otherwise "".
Questions failing the check will be discarded, so write questions that pass both criteria.

Return JSON matching the schema only.`;
}

export interface SlotSpec {
  slot: number;
  type: QuestionType;
  cognitive: Cognitive;
  knowledgePoint: string;
  section: string;
  page: number;
}

const TYPE_LABEL: Record<QuestionType, string> = {
  mcq: 'mcq (multiple choice)',
  fill: 'fill (fill in the blank)',
  short: 'short (short answer)',
};

export function generateUserPrompt(documentText: string, slots: SlotSpec[], avoid: string[]): string {
  const slotText = slots
    .map(
      (s) =>
        `Slot ${s.slot}: type ${TYPE_LABEL[s.type]}; level "${s.cognitive}"; ` +
        `knowledge point: "${s.knowledgePoint}" (section: ${s.section || 'unknown'}, page ${s.page})`,
    )
    .join('\n');
  const avoidText = avoid.length
    ? `\nEXISTING QUESTIONS (do not ask these ideas again):\n${avoid.map((a) => `- ${a}`).join('\n')}\n`
    : '';
  return `--- DOCUMENT ---
${documentText}
--- END OF DOCUMENT ---
${avoidText}
SLOTS (${slots.length} questions):
${slotText}

Write a question for each slot.`;
}
