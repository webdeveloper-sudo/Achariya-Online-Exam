import {
  AUTO_SCORED,
  OPTION_TYPES,
  type Paper,
  type Part,
  type Question,
  type QuestionType,
  type Section,
} from "./schema";

const rid = () => Math.random().toString(36).slice(2, 8);

// ── Walking the paper ─────────────────────────────────────────────────────

export interface QuestionRef {
  section: Section;
  part: Part;
  question: Question;
  sectionIndex: number;
  partIndex: number;
  questionIndex: number;
}

export function allQuestions(paper: Paper): QuestionRef[] {
  const out: QuestionRef[] = [];
  paper.sections.forEach((section, sectionIndex) =>
    section.parts.forEach((part, partIndex) =>
      part.questions.forEach((question, questionIndex) =>
        out.push({ section, part, question, sectionIndex, partIndex, questionIndex }),
      ),
    ),
  );
  return out;
}

export function findQuestion(paper: Paper, id: string): QuestionRef | undefined {
  return allQuestions(paper).find((r) => r.question.id === id);
}

// ── Gaps ──────────────────────────────────────────────────────────────────

/** Gap numbers written as {{N}} in a passage, in order of appearance. */
export function gapRefsIn(text?: string): string[] {
  return Array.from((text || "").matchAll(/\{\{\s*([^}]+?)\s*\}\}/g), (m) => m[1]);
}

/**
 * A "gap part": a passage / poem with {{N}} gaps where every question fills one gap.
 * Such parts are answered in place, inside the text, on one screen.
 */
export function isGapPart(part: Part): boolean {
  const refs = gapRefsIn(part.stimulus?.text);
  return (
    refs.length > 0 &&
    part.questions.length > 0 &&
    !part.choose &&
    part.questions.every((q) => (q.type === "gap_fill_text" || q.type === "gap_fill_choice") && !!q.gapRef && refs.includes(q.gapRef))
  );
}

// ── Marks ─────────────────────────────────────────────────────────────────

/** Marks that count for a part, honouring "answer N of M". */
export function partMarks(part: Part): number {
  const marks = part.questions.map((q) => q.marks || 0);
  if (part.choose && part.choose.pick < marks.length) {
    return marks.sort((a, b) => b - a).slice(0, part.choose.pick).reduce((s, m) => s + m, 0);
  }
  return marks.reduce((s, m) => s + m, 0);
}

export const sectionMarks = (s: Section) => s.parts.reduce((t, p) => t + partMarks(p), 0);
export const paperMarks = (p: Paper) => p.sections.reduce((t, s) => t + sectionMarks(s), 0);
export const sectionMinutes = (p: Paper) => p.sections.reduce((t, s) => t + (s.durationMin || 0), 0);

// ── Ids ───────────────────────────────────────────────────────────────────

/**
 * Give every section / part / question a stable, unique id.
 * Question numbers restart per section on real papers (Reading Q1, Listening Q1),
 * so ids are prefixed with the section code and part number: "C-P2-Q7".
 */
export function normalizeIds(paper: Paper): Paper {
  const seen = new Set<string>();
  const uniq = (base: string) => {
    let id = base;
    let i = 2;
    while (seen.has(id)) id = `${base}_${i++}`;
    seen.add(id);
    return id;
  };
  paper.sections.forEach((s, si) => {
    const code = (s.code || String.fromCharCode(65 + si)).trim();
    s.code = code;
    s.id = uniq(s.id || `S-${code}`);
    s.parts.forEach((p, pi) => {
      p.id = uniq(p.id || `${code}-P${pi + 1}`);
      p.questions.forEach((q, qi) => {
        q.id = uniq(q.id && !seen.has(q.id) ? q.id : `${code}-P${pi + 1}-Q${qi + 1}`);
        if (!q.displayNo) q.displayNo = `Q${qi + 1}`;
        if (q.type === "ordering" && q.orderItems?.length) {
          // Convention: orderItems are stored in the CORRECT order and answer mirrors it.
          const ids = q.answer.split(",").map((x) => x.trim()).filter(Boolean);
          const items = q.orderItems;
          if (ids.length === items.length && ids.every((id) => items.some((i) => i.id === id))) {
            q.orderItems = ids.map((id) => items.find((i) => i.id === id)!);
          }
          q.answer = q.orderItems.map((i) => i.id).join(",");
        }
        if (OPTION_TYPES.includes(q.type) && q.options) {
          q.options.forEach((o, oi) => {
            if (!o.id) o.id = String.fromCharCode(97 + oi);
          });
        }
      });
    });
  });
  return paper;
}

// ── Factories (editor) ────────────────────────────────────────────────────

export function newQuestion(type: QuestionType, no = 1): Question {
  const base: Question = {
    id: `Q-${rid()}`,
    displayNo: `Q${no}`,
    type,
    prompt: "",
    marks: 1,
    answer: "",
  };
  switch (type) {
    case "mcq_single":
    case "gap_fill_choice":
    case "multi_select":
      return { ...base, options: ["a", "b", "c", "d"].map((id) => ({ id, text: "" })) };
    case "mcq_image":
      return { ...base, options: ["a", "b", "c"].map((id) => ({ id, text: "", imageUrl: "" })) };
    case "true_false":
      return { ...base, answer: "True" };
    case "gap_fill_text":
      return { ...base, acceptedAnswers: [] };
    case "long_writing":
      return { ...base, marks: 5, wordLimit: { min: 50, max: 100 }, rubric: defaultWritingRubric(5) };
    case "speaking":
      return {
        ...base,
        marks: 10,
        durationSec: { min: 60, max: 90 },
        maxAttempts: 1,
        bulletPoints: ["", "", ""],
        rubric: defaultSpeakingRubric(10),
      };
    case "matching":
      return {
        ...base,
        matchLeft: [{ id: "1", text: "" }, { id: "2", text: "" }, { id: "3", text: "" }],
        options: ["a", "b", "c"].map((id) => ({ id, text: "" })),
      };
    case "ordering":
      return { ...base, orderItems: [{ id: "1", text: "" }, { id: "2", text: "" }, { id: "3", text: "" }] };
    default:
      return base;
  }
}

export function newPart(no = 1): Part {
  return { id: `P-${rid()}`, title: `Part ${no}`, instructions: "", questions: [] };
}

export function newSection(index = 0): Section {
  const code = String.fromCharCode(65 + index);
  return { id: `S-${rid()}`, code, title: `Section ${code}`, instructions: "", durationMin: 0, parts: [newPart(1)] };
}

export function newPaper(title = "Untitled paper"): Paper {
  return {
    version: 2,
    title,
    header: {},
    durationMin: 30,
    instructions: [],
    rules: { oneWay: false, perSectionTimer: false, blockPaste: true, maxTabSwitches: 2, shuffleOptions: false, requireCamera: false },
    sections: [newSection(0)],
  };
}

export function defaultWritingRubric(total: number) {
  const parts = splitMarks(total, 3);
  return [
    { criterion: "Task completion & content", marks: parts[0] },
    { criterion: "Organisation & tone", marks: parts[1] },
    { criterion: "Language accuracy", marks: parts[2] },
  ];
}

export function defaultSpeakingRubric(total: number) {
  const parts = splitMarks(total, 4);
  return [
    { criterion: "Covers all points", marks: parts[0] },
    { criterion: "Fluency & coherence", marks: parts[1] },
    { criterion: "Vocabulary & grammar", marks: parts[2] },
    { criterion: "Pronunciation", marks: parts[3] },
  ];
}

function splitMarks(total: number, n: number): number[] {
  const base = Math.floor((total / n) * 2) / 2;
  const arr = Array(n).fill(base);
  arr[0] += Math.round((total - base * n) * 2) / 2;
  return arr;
}

// ── Helpers ───────────────────────────────────────────────────────────────

export const countWords = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

export const isAutoScored = (q: Question) => AUTO_SCORED.includes(q.type);

/**
 * Legacy flat list stored in the old `questions` column so existing lists,
 * counts and admin views keep working for v2 papers.
 */
export function flattenToLegacy(paper: Paper) {
  return allQuestions(paper).map(({ section, part, question: q }) => {
    const optText = (id: string) => q.options?.find((o) => o.id === id)?.text || id;
    const legacyType =
      q.type === "true_false"
        ? "true_false"
        : OPTION_TYPES.includes(q.type)
          ? "multiple_choice"
          : "short_answer";
    return {
      id: q.id,
      type: legacyType,
      question: `[${section.code} ${section.title}] ${q.prompt}`.trim(),
      options: q.options?.map((o) => o.text || o.id.toUpperCase()) || [],
      correctAnswer: OPTION_TYPES.includes(q.type) ? optText(q.answer) : q.answer,
      explanation: q.explanation || "",
      marks: q.marks,
      // share of the paper total ("answer 1 of 5" parts spread their marks over all topics)
      maxContribution: part.choose && part.choose.pick < part.questions.length ? partMarks(part) / part.questions.length : q.marks,
      v2Type: q.type,
    };
  });
}

// ── Save-time checks ──────────────────────────────────────────────────────

export interface PaperIssue {
  level: "error" | "warning";
  questionId?: string;
  message: string;
}

export function checkPaper(paper: Paper): PaperIssue[] {
  const issues: PaperIssue[] = [];
  if (!paper.sections.length) issues.push({ level: "error", message: "The paper has no sections." });
  const qs = allQuestions(paper);
  if (!qs.length) issues.push({ level: "error", message: "The paper has no questions." });

  for (const { section, part, question: q } of qs) {
    const where = `${section.code} · ${part.title || "Part"} · ${q.displayNo}`;
    if (!q.prompt.trim() && q.type !== "gap_fill_choice" && q.type !== "gap_fill_text")
      issues.push({ level: "error", questionId: q.id, message: `${where}: question text is empty.` });
    if (q.aiSuggested && isAutoScored(q))
      issues.push({ level: "error", questionId: q.id, message: `${where}: AI-suggested answer not yet confirmed.` });
    if (isAutoScored(q) && !q.answer.trim())
      issues.push({ level: "error", questionId: q.id, message: `${where}: answer key is missing.` });
    if (OPTION_TYPES.includes(q.type)) {
      if (!q.options || q.options.length < 2)
        issues.push({ level: "error", questionId: q.id, message: `${where}: needs at least two options.` });
      else if (q.type !== "multi_select" && q.answer && !q.options.some((o) => o.id === q.answer))
        issues.push({ level: "error", questionId: q.id, message: `${where}: answer does not match any option.` });
    }
    if (q.type === "mcq_image" && q.options?.some((o) => !o.imageUrl))
      issues.push({ level: "warning", questionId: q.id, message: `${where}: some picture options have no image.` });
    if ((q.type === "long_writing" || q.type === "speaking") && !q.rubric?.length)
      issues.push({ level: "warning", questionId: q.id, message: `${where}: no marking rubric.` });
  }

  paper.sections.forEach((s) =>
    s.parts.forEach((p) => {
      const st = p.stimulus;
      const refs = gapRefsIn(st?.text);
      for (const q of p.questions) {
        if (q.type !== "gap_fill_text" && q.type !== "gap_fill_choice") continue;
        if (!q.gapRef || !refs.includes(q.gapRef))
          issues.push({ level: "warning", questionId: q.id, message: `${s.code} · ${p.title} · ${q.displayNo}: not linked to a gap in the text.` });
      }
      const linked = new Set(p.questions.map((q) => q.gapRef).filter(Boolean));
      const unanswered = refs.filter((r) => !linked.has(r));
      if (unanswered.length)
        issues.push({ level: "error", message: `${s.code} · ${p.title}: gap${unanswered.length > 1 ? "s" : ""} ${unanswered.map((r) => `(${r})`).join(", ")} have no question.` });
      if (!st) return;
      if (st.kind === "audio" && !st.audioUrl)
        issues.push({ level: "error", message: `${s.code} · ${p.title}: listening audio is missing.` });
      if ((st.kind === "image" || st.kind === "image_set") && st.images?.some((i) => !i.url))
        issues.push({ level: "warning", message: `${s.code} · ${p.title}: a picture is missing.` });
    }),
  );
  return issues;
}

/** Remove the answer key before sending the paper to a candidate. */
export function stripAnswers(paper: Paper): Paper {
  const copy: Paper = JSON.parse(JSON.stringify(paper));
  for (const s of copy.sections)
    for (const p of s.parts) {
      if (p.stimulus?.kind === "audio") delete p.stimulus.transcript;
      for (const q of p.questions) {
        q.answer = "";
        if (q.orderItems) q.orderItems = shuffled(q.orderItems, q.id);
        delete q.acceptedAnswers;
        delete q.explanation;
        delete q.aiSuggested;
        delete q.tolerance;
        if (q.rubric) q.rubric = q.rubric.map((r) => ({ criterion: r.criterion, marks: r.marks }));
      }
    }
  return copy;
}

/** Deterministic shuffle (seeded by question id) so every poll returns the same order. */
export function shuffled<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  // Never show the items already in the right order.
  if (a.length > 1 && a.every((x, i) => x === arr[i])) a.push(a.shift()!);
  return a;
}
