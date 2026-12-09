/**
 * Scoring for structured papers.
 *
 *  - Objective types are scored immediately (exact / normalised match).
 *  - short_answer, long_writing and speaking are scored by Gemini against the
 *    rubric and marked "ai" (provisional) until a person confirms them.
 *
 * Answers are stored as `answers[questionId] = string`:
 *  option id ("b"), "a,c" (multi_select), "True"/"False", free text,
 *  "1-c,2-a" (matching), "2,1,3" (ordering), or an audio URL (speaking).
 */
import { generateJSON } from "./ai";
import { fetchOwnAsset } from "./cloudinary-sign";
import type { Paper, Part, Question, Section } from "./schema";
import { countWords, isAutoScored, partMarks, sectionMarks } from "./utils";

export type ItemStatus = "auto" | "ai" | "pending" | "reviewed" | "unanswered" | "not_chosen";

export interface ScoreItem {
  marks: number;
  max: number;
  status: ItemStatus;
  correct?: boolean;
  feedback?: string;
  breakdown?: { criterion: string; marks: number; max: number }[];
  wordCount?: number;
}

export interface ScoreDetail {
  version: 2;
  items: Record<string, ScoreItem>;
  sections: Record<string, { code: string; title: string; marks: number; max: number }>;
  total: number;
  max: number;
  /** true while any AI-scored item still needs a person to confirm it. */
  needsReview: boolean;
  /** true while AI grading has not finished yet. */
  grading: boolean;
  gradedAt?: string;
}

// ── Objective scoring ─────────────────────────────────────────────────────

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[‘’“”"'`.,;:!?()]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const set = (s: string) => new Set(s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));

export function scoreObjective(q: Question, raw: string | undefined): ScoreItem {
  const max = q.marks || 0;
  const answer = (raw ?? "").toString().trim();
  if (!answer) return { marks: 0, max, status: "unanswered", correct: false };

  let correct = false;
  let fraction = 0;
  switch (q.type) {
    case "mcq_single":
    case "mcq_image":
    case "gap_fill_choice":
      correct = answer.toLowerCase() === q.answer.trim().toLowerCase();
      break;
    case "true_false":
      correct = norm(answer) === norm(q.answer);
      break;
    case "multi_select": {
      const want = set(q.answer);
      const got = set(answer);
      correct = want.size === got.size && [...want].every((x) => got.has(x));
      break;
    }
    case "gap_fill_text": {
      const accepted = [q.answer, ...(q.acceptedAnswers || [])].filter(Boolean).map(norm);
      correct = accepted.includes(norm(answer));
      break;
    }
    case "numeric": {
      const want = parseFloat(q.answer);
      const got = parseFloat(answer.replace(/,/g, ""));
      correct = !isNaN(want) && !isNaN(got) && Math.abs(want - got) <= (q.tolerance ?? 0);
      break;
    }
    case "matching": {
      // partial credit: marks spread evenly across pairs
      const want = Object.fromEntries(q.answer.split(",").map((p) => p.trim().split("-")));
      const got = Object.fromEntries(answer.split(",").map((p) => p.trim().split("-")));
      const keys = Object.keys(want);
      const right = keys.filter((k) => got[k] && got[k] === want[k]).length;
      fraction = keys.length ? right / keys.length : 0;
      correct = fraction === 1;
      return { marks: round(max * fraction), max, status: "auto", correct };
    }
    case "ordering":
      correct = answer.replace(/\s/g, "") === q.answer.replace(/\s/g, "");
      break;
  }
  return { marks: correct ? max : 0, max, status: "auto", correct };
}

const round = (n: number) => Math.round(n * 100) / 100;

// ── AI scoring ────────────────────────────────────────────────────────────

const GRADE_SCHEMA = {
  type: "object",
  properties: {
    breakdown: {
      type: "array",
      items: {
        type: "object",
        properties: { criterion: { type: "string" }, marks: { type: "number" } },
        required: ["criterion", "marks"],
      },
    },
    feedback: { type: "string" },
  },
  required: ["breakdown", "feedback"],
};

function rubricFor(q: Question) {
  if (q.rubric?.length) return q.rubric;
  return [{ criterion: "Overall quality and accuracy", marks: q.marks }];
}

function contextText(section?: Section, part?: Part) {
  const st = part?.stimulus;
  return [
    section ? `Section: ${section.code} ${section.title}` : "",
    part?.instructions ? `Part instructions: ${part.instructions}` : "",
    st?.title ? `Material title: ${st.title}` : "",
    st?.text ? `Material text:\n${st.text}` : "",
    st?.images?.length ? `Picture(s): ${st.images.map((i) => i.caption || i.aiPrompt || "").join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function applyBreakdown(q: Question, result: any, extra: Partial<ScoreItem> = {}): ScoreItem {
  const rubric = rubricFor(q);
  const breakdown = rubric.map((r) => {
    const found = (result?.breakdown || []).find((b: any) => norm(String(b.criterion)) === norm(r.criterion));
    const marks = Math.max(0, Math.min(r.marks, Number(found?.marks) || 0));
    return { criterion: r.criterion, marks: round(marks), max: r.marks };
  });
  const total = Math.min(q.marks, breakdown.reduce((s, b) => s + b.marks, 0));
  return { marks: round(total), max: q.marks, status: "ai", breakdown, feedback: String(result?.feedback || ""), ...extra };
}

export async function gradeText(q: Question, answer: string, section?: Section, part?: Part): Promise<ScoreItem> {
  const words = countWords(answer);
  const rubric = rubricFor(q);
  const limits = q.wordLimit
    ? `Required length: ${q.wordLimit.min ?? 0}–${q.wordLimit.max ?? "any"} words. The answer has ${words} words. Deduct under the most relevant criterion if clearly outside the range.`
    : "";
  const prompt = `You are an experienced, fair examiner. Mark the candidate's answer strictly with the rubric.
Award marks per criterion (halves allowed, never above the criterion maximum).

${contextText(section, part)}

QUESTION (${q.marks} marks): ${q.prompt}
${q.bulletPoints?.length ? "Points to cover: " + q.bulletPoints.join(" · ") : ""}
${q.answer ? "Model answer / marking notes: " + q.answer : ""}
${limits}

RUBRIC:
${rubric.map((r) => `- ${r.criterion} (max ${r.marks})${r.descriptor ? ": " + r.descriptor : ""}`).join("\n")}

CANDIDATE ANSWER:
"""${answer}"""

Return JSON: {"breakdown":[{"criterion":"<exact rubric criterion>","marks":<number>}],"feedback":"<2 sentences for the candidate>"}`;
  const result = await generateJSON({ prompt, jsonSchema: GRADE_SCHEMA, temperature: 0.1, label: "grade-text" });
  return applyBreakdown(q, result, { wordCount: words });
}

export async function gradeSpeaking(q: Question, audioUrl: string, section?: Section, part?: Part): Promise<ScoreItem> {
  // Only fetch recordings stored in our own Cloudinary account (answers come from candidates).
  const url = new URL(audioUrl);
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com" || (cloud && !url.pathname.startsWith(`/${cloud}/`))) {
    throw new Error("Recording URL is not from this app's storage.");
  }
  const buf = await fetchOwnAsset(url.toString());
  const ext = url.pathname.split(".").pop()?.toLowerCase();
  const mimeType = ext === "mp4" || ext === "m4a" ? "audio/mp4" : ext === "ogg" ? "audio/ogg" : ext === "wav" ? "audio/wav" : ext === "mp3" ? "audio/mpeg" : "audio/webm";
  const rubric = rubricFor(q);
  const prompt = `You are an experienced speaking examiner. Listen to the candidate's recording and mark it strictly with the rubric.
Award marks per criterion (halves allowed, never above the criterion maximum).
${q.durationSec ? `Expected length: ${q.durationSec.min ?? 0}–${q.durationSec.max ?? "any"} seconds.` : ""}

${contextText(section, part)}

TOPIC (${q.marks} marks): ${q.prompt}
${q.bulletPoints?.length ? "Points to cover: " + q.bulletPoints.join(" · ") : ""}

RUBRIC:
${rubric.map((r) => `- ${r.criterion} (max ${r.marks})${r.descriptor ? ": " + r.descriptor : ""}`).join("\n")}

Return JSON: {"breakdown":[{"criterion":"<exact rubric criterion>","marks":<number>}],"feedback":"<2 sentences; mention which points were covered>"}`;
  const result = await generateJSON({
    prompt,
    parts: [{ inlineData: { mimeType, data: buf.toString("base64") } }],
    jsonSchema: GRADE_SCHEMA,
    temperature: 0.1,
    label: "grade-speaking",
  });
  return applyBreakdown(q, result);
}

// ── Whole paper ───────────────────────────────────────────────────────────

/**
 * Score everything that can be scored instantly. AI-scored answers are left
 * as "pending" with 0 marks; call `gradePending` afterwards (in the background).
 */
export function scoreInstant(paper: Paper, answers: Record<string, unknown>): ScoreDetail {
  const items: Record<string, ScoreItem> = {};
  for (const section of paper.sections)
    for (const part of section.parts) {
      const chosen = chosenIds(part, answers);
      for (const q of part.questions) {
        const raw = answers[q.id] == null ? "" : String(answers[q.id]);
        if (!chosen.has(q.id)) {
          items[q.id] = { marks: 0, max: 0, status: "not_chosen" };
        } else if (isAutoScored(q)) {
          items[q.id] = scoreObjective(q, raw);
        } else if (!raw.trim()) {
          items[q.id] = { marks: 0, max: q.marks, status: "unanswered" };
        } else {
          items[q.id] = { marks: 0, max: q.marks, status: "pending" };
        }
      }
    }
  return summarise(paper, items);
}

/** For "answer N of M" parts: the answered questions (up to N) count; otherwise all count. */
function chosenIds(part: Part, answers: Record<string, unknown>): Set<string> {
  if (!part.choose || part.choose.pick >= part.questions.length) return new Set(part.questions.map((q) => q.id));
  const answered = part.questions.filter((q) => String(answers[q.id] ?? "").trim());
  const pick = answered.length ? answered : part.questions;
  return new Set(pick.slice(0, part.choose.pick).map((q) => q.id));
}

export function summarise(paper: Paper, items: Record<string, ScoreItem>): ScoreDetail {
  const sections: ScoreDetail["sections"] = {};
  let total = 0;
  for (const s of paper.sections) {
    let marks = 0;
    for (const p of s.parts) for (const q of p.questions) marks += items[q.id]?.marks || 0;
    const max = sectionMarks(s);
    sections[s.id] = { code: s.code, title: s.title, marks: round(marks), max };
    total += marks;
  }
  const values = Object.values(items);
  return {
    version: 2,
    items,
    sections,
    total: round(total),
    max: paper.sections.reduce((t, s) => t + s.parts.reduce((u, p) => u + partMarks(p), 0), 0),
    needsReview: values.some((v) => v.status === "ai" || v.status === "pending"),
    grading: values.some((v) => v.status === "pending"),
  };
}

/** Run AI grading for every "pending" item. Failed items stay pending for manual marking. */
export async function gradePending(paper: Paper, answers: Record<string, unknown>, detail: ScoreDetail): Promise<ScoreDetail> {
  const items = { ...detail.items };
  const jobs: Promise<void>[] = [];
  for (const section of paper.sections)
    for (const part of section.parts)
      for (const q of part.questions) {
        if (items[q.id]?.status !== "pending") continue;
        const raw = String(answers[q.id] ?? "");
        jobs.push(
          (async () => {
            try {
              items[q.id] =
                q.type === "speaking" ? await gradeSpeaking(q, raw, section, part) : await gradeText(q, raw, section, part);
            } catch (err: any) {
              console.error(`[paper-grade] ${q.id} failed:`, err?.message);
              items[q.id] = { ...items[q.id], feedback: "Automatic marking failed — please mark manually." };
            }
          })(),
        );
      }
  // Small batches keep us inside Gemini rate limits.
  for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4));
  const out = summarise(paper, items);
  out.grading = false;
  out.gradedAt = new Date().toISOString();
  return out;
}

/** Apply a reviewer's marks (overrides). */
export function applyReview(
  paper: Paper,
  detail: ScoreDetail,
  overrides: Record<string, { marks: number; feedback?: string }>,
): ScoreDetail {
  const items = { ...detail.items };
  for (const [id, o] of Object.entries(overrides)) {
    const cur = items[id];
    if (!cur) continue;
    items[id] = { ...cur, marks: round(Math.max(0, Math.min(cur.max, Number(o.marks) || 0))), status: "reviewed", feedback: o.feedback ?? cur.feedback };
  }
  const out = summarise(paper, items);
  out.grading = Object.values(items).some((v) => v.status === "pending");
  return out;
}
