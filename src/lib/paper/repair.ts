/**
 * Deterministic clean-up of a paper read from a PDF by the AI.
 *
 * The model reliably gets options and wording right, but it often:
 *  - emits a gap twice (an empty gap_fill_choice AND an mcq "Choose the word for gap (5)")
 *  - forgets to link gap questions to their {{N}} marker
 *  - leaves gap answers empty although it wrote the full text in the transcript
 *  - divides marks per part instead of per section
 *  - leaves "PICTURE 3" / captions inside poem text, junk transcripts, maxPlays on articles
 *  - copies on-screen hints ("Type your answer here…") into writing prompts
 *  - lumps a speaking topic's three points into the topic line
 *  - marks a listening part's text as a plain poem, so no audio player is shown
 * These are fixed here so the author starts from a clean paper.
 */
import type { Paper, Part, Question, Section, Stimulus } from "./schema";
import { gapRefsIn, partMarks } from "./utils";

const GAP_TYPES = new Set(["gap_fill_text", "gap_fill_choice"]);
const PICTURE_LABEL = /^(PICTURE\s+\d+[A-Z]?)\s*(?:[·:\-–—|]\s*(.*))?$/i;

export interface RepairOptions {
  /** PDF text layer ("===== PAGE n =====" blocks) — used to recover picture labels the model left out. */
  pageText?: string;
  pageFrom?: number;
}

export function repairExtractedPaper(input: Paper, opts: RepairOptions = {}): Paper {
  const paper: Paper = JSON.parse(JSON.stringify(input));
  for (const section of paper.sections) {
    const listening = /listen/i.test(section.title) || /listen/i.test(section.instructions);
    for (const part of section.parts) {
      if (part.stimulus) cleanStimulus(part.stimulus, part, listening);
      linkGapQuestions(part);
      part.questions = dedupeQuestions(part.questions);
      for (const q of part.questions) cleanQuestion(q);
      fillGapAnswersFromTranscript(part);
      if (part.stimulus?.kind === "audio") buildTranscriptFromAnswers(part.stimulus, part);
      if (part.choose && part.choose.pick >= part.questions.length) delete part.choose;
    }
    fitSectionMarks(section);
    delete section.marks;
  }
  if (opts.pageText) restorePictureLabels(paper, opts.pageText);
  return paper;
}

/**
 * The printed "PICTURE 1 · Sports Day…" labels, page by page, handed out in
 * reading order to stimuli on that page that have pictures but no label.
 */
function restorePictureLabels(paper: Paper, pageText: string) {
  const byPage = new Map<number, { label: string; caption?: string }[]>();
  // split() with a capture group gives: [before, page, text, page, text, …]
  const chunks = pageText.split(/^===== PAGE (\d+) =====$/m);
  for (let i = 1; i < chunks.length; i += 2) {
    const page = Number(chunks[i]);
    const found = (chunks[i + 1] || "")
      .split("\n")
      .map((l) => PICTURE_LABEL.exec(l.trim()))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => ({ label: m[1].toUpperCase(), caption: m[2]?.trim() || undefined }));
    if (found.length) byPage.set(page, found);
  }
  const used = new Set<string>();
  for (const s of paper.sections)
    for (const p of s.parts) {
      const st = p.stimulus;
      if (st?.label) used.add(st.label);
    }
  for (const s of paper.sections)
    for (const p of s.parts) {
      const st = p.stimulus;
      const page = st?.images?.[0]?.page;
      if (!st || st.label || !page) continue;
      const next = byPage.get(page)?.find((x) => !used.has(x.label));
      if (!next) continue;
      used.add(next.label);
      st.label = next.label;
      // "PICTURE 4 · for Topic 1" style notes are not captions.
      if (next.caption && !st.caption && !/^for\b/i.test(next.caption)) {
        st.caption = next.caption;
        for (const img of st.images || []) if (img.caption && norm(img.caption) === norm(next.caption)) img.caption = undefined;
      }
    }
}

// ── Stimulus ──────────────────────────────────────────────────────────────

function cleanStimulus(s: Stimulus, part: Part, listening: boolean) {
  // "PICTURE 1 · Sports Day at an ACHARIYA campus" → label + caption
  for (const key of ["title", "label"] as const) {
    const m = s[key] && PICTURE_LABEL.exec(s[key]!.trim());
    if (m) {
      s.label = m[1].toUpperCase();
      if (key === "title") s.title = undefined;
      if (m[2] && !s.caption) s.caption = m[2].trim();
    }
  }

  const textual = s.kind === "passage" || s.kind === "article" || s.kind === "poem" || s.kind === "audio";
  if (s.text) s.text = cleanStimulusText(s, s.text);
  if (!s.text?.trim()) delete s.text;

  // A listening part must play audio, even when its on-screen text is a poem or passage.
  if (listening || /\b(you will hear|listen to)\b/i.test(part.instructions)) s.kind = "audio";

  if (s.kind === "audio") s.maxPlays = Math.min(5, Math.max(1, Math.round(s.maxPlays || 2)));
  else delete s.maxPlays;
  if (s.kind !== "audio") {
    delete s.audioUrl;
    delete s.transcript;
  }
  if (s.transcript !== undefined && (!s.transcript.trim() || isPlaceholderTranscript(s.transcript))) delete s.transcript;
  if (s.audioUrl !== undefined && !s.audioUrl.trim()) s.audioUrl = "";

  // Pictures: drop a duplicate without a box when a boxed one exists on the same page.
  if (s.images?.length) {
    const boxedPages = new Set(s.images.filter((i) => i.box).map((i) => i.page));
    s.images = s.images.filter((i) => i.box || !boxedPages.has(i.page));
    for (const img of s.images) {
      const m = img.caption && PICTURE_LABEL.exec(img.caption.trim());
      if (m) {
        s.label ||= m[1].toUpperCase();
        img.caption = m[2]?.trim() || undefined;
      }
    }
    if (s.kind === "image" && s.images.length > 1) s.kind = "image_set";
  }
  if (!s.images?.length) delete s.images;
  if (!textual && s.kind !== "image" && s.kind !== "image_set") delete s.text;
}

/** Remove lines that belong elsewhere (picture labels, captions, the title/source) from passage text. */
function cleanStimulusText(s: Stimulus, text: string): string {
  const drop = new Set(
    [s.title, s.source, s.caption, s.label, ...(s.images || []).map((i) => i.caption)]
      .filter((x): x is string => !!x && x.trim().length > 0)
      .map(norm),
  );
  let lines = text.replace(/\r/g, "").split("\n");
  // Only strip such lines from the top of the text (before the real content starts).
  let i = 0;
  while (i < lines.length) {
    const l = lines[i].trim();
    const pic = PICTURE_LABEL.exec(l);
    if (pic) s.label ||= pic[1].toUpperCase();
    if (!l || pic || drop.has(norm(l)) || /^[♪♫\s]+$/.test(l)) i++;
    else break;
  }
  lines = lines.slice(i);
  // A short heading line followed by a blank line is the text's title ("Circle Time").
  if (!s.title && lines.length > 2 && !lines[1].trim()) {
    const head = lines[0].trim();
    if (head.length <= 60 && !/[.,;:!?]$/.test(head) && !/\{\{|_{3,}/.test(head)) {
      s.title = head;
      lines = lines.slice(2);
    }
  }
  // Printed gaps "(5) ______" or "______ (5)" that were not converted to {{5}}
  return lines
    .join("\n")
    .replace(/\(\s*(\d+)\s*\)\s*_{3,}/g, "{{$1}}")
    .replace(/_{3,}\s*\(\s*(\d+)\s*\)/g, "{{$1}}")
    .replace(/\{\{\s*(\d+)\s*\}\}/g, "{{$1}}")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isPlaceholderTranscript(t: string) {
  const x = t.trim();
  return x.length < 120 && /(transcript|audio|recording)\b/i.test(x) && !/\n/.test(x) && !/["“:]/.test(x.replace(/^[^:]*transcript[^:]*:/i, ""));
}

// ── Questions ─────────────────────────────────────────────────────────────

/** Give gap questions their gap number, and turn "Choose the word for gap (5)" MCQs into gap questions. */
function linkGapQuestions(part: Part) {
  const refs = gapRefsIn(part.stimulus?.text);
  if (!refs.length) return;
  for (const q of part.questions) {
    if (q.gapRef && refs.includes(q.gapRef.trim())) {
      q.gapRef = q.gapRef.trim();
    } else {
      const fromPrompt = /\bgap\s*\(?\s*(\d+)\s*\)?/i.exec(q.prompt)?.[1];
      const fromNo = /(\d+)/.exec(q.displayNo)?.[1];
      const ref = [fromPrompt, fromNo].find((r) => r && refs.includes(r));
      const looksLikeGap = GAP_TYPES.has(q.type) || !!fromPrompt || (!q.prompt.trim() && !!ref);
      if (!ref || !looksLikeGap) continue;
      q.gapRef = ref;
    }
    if (q.type === "mcq_single" || (q.type === "gap_fill_text" && (q.options?.length ?? 0) >= 2)) q.type = "gap_fill_choice";
    if (q.type === "gap_fill_choice" && (q.options?.length ?? 0) < 2) q.type = "gap_fill_text";
    if (/^\s*(choose|write|type)\b.*\bgap\b/i.test(q.prompt)) q.prompt = "";
  }
}

/** Merge questions that are the same item emitted twice (same gap, or same printed number). */
function dedupeQuestions(qs: Question[]): Question[] {
  const out: Question[] = [];
  const byKey = new Map<string, Question>();
  for (const q of qs) {
    const key = q.gapRef ? `gap:${q.gapRef}` : q.displayNo.trim() ? `no:${q.displayNo.replace(/\W/g, "").toLowerCase()}:${q.type}` : "";
    const prev = key ? byKey.get(key) : undefined;
    if (!prev) {
      out.push(q);
      if (key) byKey.set(key, q);
      continue;
    }
    const keep = score(q) > score(prev) ? q : prev;
    const other = keep === q ? prev : q;
    for (const [k, v] of Object.entries(other) as [keyof Question, unknown][]) {
      const cur = keep[k] as unknown;
      if (cur === undefined || cur === "" || (Array.isArray(cur) && !cur.length)) (keep as Record<string, unknown>)[k] = v;
    }
    if (keep === q) out[out.indexOf(prev)] = q;
    byKey.set(key, keep);
  }
  return out;
}

function score(q: Question) {
  return (q.options?.length || 0) * 2 + (q.answer ? 3 : 0) + (q.prompt.trim() ? 1 : 0) + (q.type === "gap_fill_choice" ? 1 : 0);
}

function cleanQuestion(q: Question) {
  if (q.type === "long_writing" || q.type === "short_answer") {
    q.prompt = q.prompt
      // "Question 1 (4 marks · about 5 minutes)." — marks/time are separate fields
      .replace(/^\s*(?:Question\s*\d+[a-z]?\s*)?\(([^)]*\bmarks?\b[^)]*)\)\s*[.:]?\s*/i, "")
      // on-screen hints copied from the printed paper
      .replace(/\s*Type your answer here\.?(\s*A word counter[^.]*\.)?/gi, "")
      .trim();
  }
  if (q.type === "speaking") {
    const lines = q.prompt.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length > 1) {
      if (!q.bulletPoints?.filter(Boolean).length) q.bulletPoints = lines.slice(1).join(" · ").split(/\s+·\s+/).map((x) => x.trim()).filter(Boolean);
      q.prompt = lines[0];
    }
  }
  if (q.type === "mcq_image" && q.options) {
    // Labels printed under the pictures ("A", "B") are not option text.
    for (const o of q.options) if (/^\(?[a-e]\)?$/i.test(o.text.trim())) o.text = "";
  }
  for (const key of ["imageUrl", "explanation"] as const) if (q[key] === "") delete q[key];
}

// ── Gap answers ───────────────────────────────────────────────────────────

function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Listening/reading texts with gaps often come with the full text as a transcript: read the answers from it. */
function fillGapAnswersFromTranscript(part: Part) {
  const st = part.stimulus;
  if (!st?.text || !st.transcript) return;
  const transcript = norm(st.transcript);
  // The text split at its gaps: literal, ref, literal, ref, … literal
  const tokens = st.text.split(/\{\{(\d+)\}\}/);
  const literals = tokens.filter((_, i) => i % 2 === 0).map(norm);
  const refs = tokens.filter((_, i) => i % 2 === 1);
  const words = (x: string) => x.split(" ").filter(Boolean);
  const lit = (ws: string[]) => ws.map(esc).join("\\s*");

  for (const q of part.questions) {
    if (q.type !== "gap_fill_text" || !q.gapRef || q.answer.trim()) continue;
    const i = refs.indexOf(q.gapRef);
    if (i < 0) continue;
    // Up to five words either side of the gap (stopping at the neighbouring gaps).
    const before = words(literals[i]).slice(-5);
    const after = words(literals[i + 1] ?? "").slice(0, 5);
    if (!before.length && !after.length) continue;
    const pattern =
      (before.length ? lit(before) + "\\s*" : "") +
      '(?<ans>[^,;.!?"]{1,40}?)' +
      (after.length ? "\\s*" + lit(after) : '\\s*(?:[,;.!?"]|$)');
    const m = new RegExp(pattern).exec(transcript);
    const ans = m?.groups?.ans?.trim().replace(/^[\s'"]+|[\s'",;:.!?-]+$/g, "");
    if (ans && ans.split(" ").length <= 4) {
      q.answer = ans;
      q.aiSuggested = true;
    }
  }
}

/** Text with gaps + known answers → full transcript for text-to-speech. */
function buildTranscriptFromAnswers(st: Stimulus, part: Part) {
  if (st.transcript?.trim() || !st.text) return;
  const answers = new Map(part.questions.filter((q) => q.gapRef && q.answer.trim()).map((q) => [q.gapRef!, q.type === "gap_fill_choice" ? q.options?.find((o) => o.id === q.answer)?.text || "" : q.answer]));
  const refs = gapRefsIn(st.text);
  if (!refs.length || refs.some((r) => !answers.get(r))) return;
  st.transcript = st.text.replace(/\{\{(\d+)\}\}/g, (_, r) => answers.get(r) || "");
}

// ── Marks ─────────────────────────────────────────────────────────────────

/**
 * Make the section add up to its printed total.
 * Writing / speaking marks are usually printed per task, so they are kept;
 * the rest is shared evenly between the other questions.
 */
function fitSectionMarks(section: Section) {
  const target = section.marks;
  if (!target || target <= 0) return;
  const current = section.parts.reduce((t, p) => t + partMarks(p), 0);
  if (Math.abs(current - target) < 0.01) return;

  const isFixed = (q: Question) => q.type === "long_writing" || q.type === "speaking";
  let fixed = 0;
  let flexCount = 0;
  for (const p of section.parts) {
    const counted = p.choose ? p.questions.slice(0, p.choose.pick) : p.questions;
    for (const q of counted) {
      if (isFixed(q)) fixed += q.marks;
      else flexCount++;
    }
  }

  if (flexCount && fixed < target) {
    const each = round2((target - fixed) / flexCount);
    for (const p of section.parts) for (const q of p.questions) if (!isFixed(q)) q.marks = each;
  } else if (current > 0) {
    const k = target / current;
    for (const p of section.parts) for (const q of p.questions) q.marks = round2(q.marks * k);
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;
