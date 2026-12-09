/**
 * Structured question-paper format (format = 2).
 *
 * Paper → Section → Part → (Stimulus + Questions)
 *
 * Shared by the AI generator, the PDF extractor, the editor, the exam player,
 * scoring and PDF export, for all three panels (teacher, recruitment, director).
 */
import { z } from "zod";

export const QUESTION_TYPES = [
  "mcq_single", // one best answer, text options
  "mcq_image", // one best answer, picture options (A/B/C)
  "multi_select", // several correct options
  "true_false",
  "gap_fill_choice", // choose a word for a gap in the part's passage
  "gap_fill_text", // type the missing word
  "short_answer", // a sentence or two, AI-graded against the answer
  "long_writing", // message / essay with word limits and rubric
  "speaking", // recorded audio answer
  "matching", // match left items to right items
  "ordering", // put items in the right order
  "numeric", // number with tolerance
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const STIMULUS_KINDS = [
  "image",
  "image_set", // e.g. two classroom pictures side by side
  "passage", // text with gaps
  "article", // numbered paragraphs
  "poem",
  "audio", // listening clip (audio file or transcript → TTS)
] as const;
export type StimulusKind = (typeof STIMULUS_KINDS)[number];

/** Types that are scored immediately without AI / human review. */
export const AUTO_SCORED: QuestionType[] = [
  "mcq_single",
  "mcq_image",
  "multi_select",
  "true_false",
  "gap_fill_choice",
  "gap_fill_text",
  "matching",
  "ordering",
  "numeric",
];

/** Types whose options are a fixed list the candidate picks from. */
export const OPTION_TYPES: QuestionType[] = [
  "mcq_single",
  "mcq_image",
  "multi_select",
  "gap_fill_choice",
];

export const TYPE_LABELS: Record<QuestionType, string> = {
  mcq_single: "Multiple choice",
  mcq_image: "Picture choice",
  multi_select: "Multi-select",
  true_false: "True / False",
  gap_fill_choice: "Gap fill (choose)",
  gap_fill_text: "Gap fill (type)",
  short_answer: "Short answer",
  long_writing: "Writing task",
  speaking: "Speaking (record)",
  matching: "Matching",
  ordering: "Ordering",
  numeric: "Numeric",
};

export const OptionSchema = z.object({
  id: z.string().default(""), // "a" | "b" | "c" | "d" … (normalizeIds fills it)
  text: z.string().default(""),
  imageUrl: z.string().optional(),
  /** PDF extraction: where the picture sits on the page (0–1000, Gemini box). */
  imageBox: z.array(z.number()).length(4).optional(),
  imagePage: z.number().int().optional(),
  /** Text prompt used to generate this picture with AI. */
  aiPrompt: z.string().optional(),
});
export type Option = z.infer<typeof OptionSchema>;

export const RubricItemSchema = z.object({
  criterion: z.string(),
  marks: z.number(),
  descriptor: z.string().optional(),
});
export type RubricItem = z.infer<typeof RubricItemSchema>;

export const QuestionSchema = z.object({
  id: z.string().default(""), // unique within the paper, e.g. "C-P2-Q7" (normalizeIds fills it)
  displayNo: z.string().default(""), // what is printed: "Q7", "1", "(5)"
  type: z.enum(QUESTION_TYPES),
  prompt: z.string().default(""),
  marks: z.number().min(0).default(1),

  options: z.array(OptionSchema).optional(),

  /**
   * Answer key. Shape depends on type:
   *  mcq_*, gap_fill_choice → option id ("b")
   *  multi_select          → option ids joined with "," ("a,c")
   *  true_false            → "True" | "False"
   *  gap_fill_text/short   → canonical answer text
   *  numeric               → number as string
   *  matching              → "1-c,2-a,3-b"
   *  ordering              → item ids in order joined with ","
   *  long_writing/speaking → model answer / notes (optional)
   */
  answer: z.string().default(""),
  acceptedAnswers: z.array(z.string()).optional(), // gap_fill_text alternatives
  tolerance: z.number().optional(), // numeric

  /** matching: left items with ids "1","2"…, right items are `options`. */
  matchLeft: z.array(z.object({ id: z.string(), text: z.string() })).optional(),
  /** ordering: items to be ordered (answer = correct order of ids). */
  orderItems: z.array(z.object({ id: z.string(), text: z.string() })).optional(),

  /** gap_fill_*: which gap marker in the part's passage this answers. */
  gapRef: z.string().optional(),

  // Writing / speaking
  wordLimit: z.object({ min: z.number().optional(), max: z.number().optional() }).optional(),
  durationSec: z.object({ min: z.number().optional(), max: z.number().optional() }).optional(),
  maxAttempts: z.number().int().optional(),
  bulletPoints: z.array(z.string()).optional(), // speaking topic points / writing content points
  suggestedMinutes: z.number().optional(),
  rubric: z.array(RubricItemSchema).optional(),

  /** PDF extraction: one box around ALL picture options of an mcq_image question (split into equal columns when the options have no own box). */
  optionsBox: z.array(z.number()).length(4).optional(),
  optionsPage: z.number().int().optional(),

  imageUrl: z.string().optional(), // picture attached to the question itself
  imageBox: z.array(z.number()).length(4).optional(),
  imagePage: z.number().int().optional(),

  explanation: z.string().optional(),
  /** true = answer suggested by AI and not yet confirmed by the author. */
  aiSuggested: z.boolean().optional(),
});
export type Question = z.infer<typeof QuestionSchema>;

export const StimulusImageSchema = z.object({
  url: z.string().default(""),
  caption: z.string().optional(),
  box: z.array(z.number()).length(4).optional(),
  page: z.number().int().optional(),
  /** Text prompt used to (re)generate this image with AI. */
  aiPrompt: z.string().optional(),
});
export type StimulusImage = z.infer<typeof StimulusImageSchema>;

export const StimulusSchema = z.object({
  kind: z.enum(STIMULUS_KINDS),
  label: z.string().optional(), // "PICTURE 1"
  title: z.string().optional(), // "Circle Time", "The Power of the Pause"
  source: z.string().optional(), // "From the ACHARIYA teachers' newsletter"
  caption: z.string().optional(),
  /** Passage / article / poem text. Gaps are written as {{gapRef}}, e.g. {{5}}. */
  text: z.string().optional(),
  numberedParagraphs: z.boolean().optional(),
  images: z.array(StimulusImageSchema).optional(),
  audioUrl: z.string().optional(),
  transcript: z.string().optional(),
  maxPlays: z.number().int().min(1).optional(),
});
export type Stimulus = z.infer<typeof StimulusSchema>;

/** Blueprint for AI generation: what this part should contain. */
export const PartSpecSchema = z.object({
  questionType: z.enum(QUESTION_TYPES),
  count: z.number().int().min(1).max(50).default(4),
  marksEach: z.number().min(0).default(1),
  stimulusKind: z.enum(STIMULUS_KINDS).optional(),
  brief: z.string().optional(), // "short article about classroom wait time"
});
export type PartSpec = z.infer<typeof PartSpecSchema>;

export const PartSchema = z.object({
  id: z.string().default(""),
  title: z.string().default(""), // "Part 1 · Questions 1–4"
  instructions: z.string().default(""),
  stimulus: StimulusSchema.optional(),
  /** Candidate answers only `pick` of the questions (e.g. 1 of 5 speaking topics). */
  choose: z.object({ pick: z.number().int().min(1) }).optional(),
  questions: z.array(QuestionSchema).default([]),
  spec: PartSpecSchema.optional(),
});
export type Part = z.infer<typeof PartSchema>;

export const SectionSchema = z.object({
  id: z.string().default(""),
  code: z.string().default(""), // "A"
  title: z.string().default(""), // "Reading"
  instructions: z.string().default(""),
  durationMin: z.number().min(0).default(0), // 0 = no per-section timer
  /** Total marks printed for the section (PDF extraction); question marks are scaled to match. */
  marks: z.number().min(0).optional(),
  parts: z.array(PartSchema).default([]),
});
export type Section = z.infer<typeof SectionSchema>;

export const PaperRulesSchema = z.object({
  oneWay: z.boolean().default(false), // cannot go back to earlier questions
  perSectionTimer: z.boolean().default(false),
  blockPaste: z.boolean().default(true),
  maxTabSwitches: z.number().int().default(2),
  shuffleOptions: z.boolean().default(false),
  requireCamera: z.boolean().default(false), // candidates must allow the camera before starting
});
export type PaperRules = z.infer<typeof PaperRulesSchema>;

export const PaperSchema = z.object({
  version: z.literal(2).catch(2), // AI output sometimes echoes another number
  title: z.string().default("Untitled paper"),
  header: z
    .object({
      organisation: z.string().optional(),
      programme: z.string().optional(),
      subtitle: z.string().optional(),
      academicYear: z.string().optional(),
    })
    .default({}),
  durationMin: z.number().min(1).default(30),
  instructions: z.array(z.string()).default([]),
  rules: PaperRulesSchema.default({
    oneWay: false,
    perSectionTimer: false,
    blockPaste: true,
    maxTabSwitches: 2,
    shuffleOptions: false,
    requireCamera: false,
  }),
  sections: z.array(SectionSchema).default([]),
});
export type Paper = z.infer<typeof PaperSchema>;

/** Parse anything (AI output, DB JSON, request body) into a valid Paper. */
export function parsePaper(input: unknown): Paper {
  return PaperSchema.parse(input);
}

export function safeParsePaper(input: unknown) {
  return PaperSchema.safeParse(input);
}
