/**
 * Prompts and JSON schemas for AI generation (Mode A) and PDF extraction (Mode B).
 */
import { z } from "zod";
import { PaperSchema, QUESTION_TYPES, SectionSchema, STIMULUS_KINDS, type Section } from "./schema";

/** Zod → JSON schema, cleaned up for Gemini's `responseJsonSchema`. */
function geminiSchema(schema: z.ZodType): unknown {
  const raw = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as any;
  // Drop keywords Gemini does not need; never drop keys inside a "properties" map
  // (those are field names such as "id" or "default").
  const DROP = new Set(["$schema", "$id", "default", "additionalProperties"]);
  const clean = (node: any, inProperties = false): any => {
    if (Array.isArray(node)) return node.map((n) => clean(n));
    if (!node || typeof node !== "object") return node;
    const out: any = {};
    for (const [k, v] of Object.entries(node)) {
      if (!inProperties && DROP.has(k)) continue;
      out[k] = clean(v, !inProperties && k === "properties");
    }
    return out;
  };
  return clean(raw);
}

export const PAPER_JSON_SCHEMA = geminiSchema(PaperSchema);
export const SECTION_JSON_SCHEMA = geminiSchema(SectionSchema);

const FORMAT_RULES = `
QUESTION TYPES (field "type") and how to fill them:
- mcq_single: "options":[{"id":"a","text":..},..] (usually 4), "answer": correct option id.
- mcq_image: picture options. "options":[{"id":"a","text":"<short label or empty>","aiPrompt":"<what the picture shows>"}], "answer": option id.
- multi_select: like mcq_single; "answer": correct ids joined by commas, e.g. "a,c".
- true_false: "answer": "True" or "False".
- gap_fill_choice: the part's stimulus text contains the gap as {{N}}; "gapRef":"N"; options + answer id.
- gap_fill_text: the stimulus text contains {{N}}; "gapRef":"N"; "answer": the word; "acceptedAnswers": other spellings.
- short_answer: "answer": model answer.
- long_writing: "wordLimit":{"min":..,"max":..}, "suggestedMinutes", "bulletPoints": content points, "rubric":[{"criterion","marks"}] summing to "marks", "answer": brief marking notes.
- speaking: "durationSec":{"min":60,"max":90}, "maxAttempts":1, "bulletPoints": the 3 talking points, "rubric" summing to "marks".
- matching: "matchLeft":[{"id":"1","text":..}], "options":[{"id":"a","text":..}], "answer":"1-c,2-a,3-b".
- ordering: "orderItems":[{"id":"1","text":..}] listed in SHUFFLED order, "answer": ids in the correct order, e.g. "3,1,2".
- numeric: "answer": the number, "tolerance": allowed difference.

STIMULUS (shared material for a part, field "stimulus"):
- kind one of: ${STIMULUS_KINDS.join(", ")}.
- passage / article / poem: put the full text in "text". Write gaps as {{N}} where N is the gap number. Use "\\n" between lines/paragraphs; set "numberedParagraphs": true for articles with numbered paragraphs.
- image / image_set: "images":[{"caption":..,"aiPrompt":"<detailed description of the picture>"}].
- audio: "transcript": exactly what is heard (use "Name: ..." lines for dialogues), "maxPlays": 2.

"answer N of M" parts (e.g. choose 1 of 5 speaking topics): set "choose":{"pick":N} on the part.
Every question must have "marks". Question ids: "<sectionCode>-P<part>-Q<n>". "displayNo" is what is printed ("Q1", "1", "(5)").
`;

export interface GenerationContext {
  panelRole: string; // who is creating: teacher / recruiter / director
  audience: string; // who takes it: students of grade 8, teacher candidates…
  subject?: string;
  topic?: string;
  difficulty?: string;
  language?: string;
  extra?: string; // free text instructions
  sourceText?: string; // optional syllabus / chapter text
}

export function sectionGenerationPrompt(section: Section, ctx: GenerationContext, paperTitle: string) {
  const blueprint = section.parts
    .map((p, i) => {
      const s = p.spec;
      if (!s) return `Part ${i + 1} "${p.title}": keep as is (${p.questions.length} existing questions).`;
      return `Part ${i + 1} "${p.title}": ${s.count} × ${s.questionType}, ${s.marksEach} mark(s) each${
        s.stimulusKind ? `, with a shared ${s.stimulusKind} stimulus` : ""
      }${s.brief ? `. Brief: ${s.brief}` : ""}${p.instructions ? `. Instructions: ${p.instructions}` : ""}`;
    })
    .join("\n");

  return `You are an expert assessment designer writing one section of the paper "${paperTitle}".
Created by: ${ctx.panelRole}. Candidates: ${ctx.audience}.
${ctx.subject ? "Subject: " + ctx.subject : ""}
${ctx.topic ? "Topic focus: " + ctx.topic : ""}
Difficulty: ${ctx.difficulty || "mixed"}. Language of the paper: ${ctx.language || "English"}.

SECTION ${section.code} — ${section.title}${section.instructions ? `\nSection instructions: ${section.instructions}` : ""}
${section.durationMin ? `Time for this section: ${section.durationMin} minutes.` : ""}

BLUEPRINT (follow exactly — same parts, same counts, same types, same marks):
${blueprint}

${FORMAT_RULES}

Quality rules:
- Questions must test understanding, inference and application, not only recall.
- Distractors must be plausible; exactly one correct answer unless multi_select.
- Stimulus texts must be original and complete, at a level suited to the candidates.
- Write clear part instructions such as "Read the text. Choose the best word (a, b, c or d) for each gap."
- Give every auto-marked question a correct "answer" and a one-line "explanation".
${ctx.extra ? "\nADDITIONAL INSTRUCTIONS FROM THE AUTHOR:\n" + ctx.extra : ""}
${ctx.sourceText ? "\nSOURCE MATERIAL (base the questions on this):\n====\n" + ctx.sourceText.slice(0, 60000) + "\n====" : ""}

Return ONLY the section as JSON: {"id","code","title","instructions","durationMin","parts":[{"id","title","instructions","stimulus"?,"choose"?,"questions":[...]}]}`;
}

export function extractionPrompt(opts: { pageFrom?: number; pageTo?: number; withAnswerKey?: boolean; hint?: string; pageText?: string }) {
  const range = opts.pageFrom ? `Only read pages ${opts.pageFrom} to ${opts.pageTo ?? opts.pageFrom} of the PDF.` : "Read the whole PDF.";
  return `You are converting a prepared question paper (PDF) into structured JSON for an online exam system.
${range}

Reproduce the paper faithfully: every section, part, instruction, passage, article, poem, picture and question, in order, with the original wording.
Do NOT invent, merge, split or drop questions. Keep the original numbering in "displayNo" (e.g. "Q7", "1").
Before answering, count the questions printed in each part (e.g. "PART 2 · QUESTIONS 5–10" = 6 questions) and make sure your JSON has exactly that many.

PAPER: "title", "header" {"organisation","programme","subtitle","academicYear"}, "durationMin", "instructions" (array of the numbered general instructions), "rules" {"oneWay": true if it says you cannot go back, "perSectionTimer": true if each section has its own timer}.
SECTION: "code" (A, B, …), "title" (e.g. "Reading"), "instructions" (the section's own instruction line), "durationMin", "marks" = the section's printed total marks, and its parts.
PART: one per printed "PART n" heading. "title" = the heading as printed ("Part 2 · Questions 5–10"), "instructions" = the line under the heading, "stimulus" = the shared material, "questions".

SHARED MATERIAL (part.stimulus):
- A printed picture label such as "PICTURE 1 · Sports Day" → "label": "PICTURE 1", "caption": "Sports Day". Never put labels or captions inside "text".
- Passages, articles and poems: the COMPLETE text in "text", word for word, every paragraph / stanza. "title" and "source" (e.g. author line) go in their own fields, not in "text".
  Articles with numbered paragraphs: "numberedParagraphs": true, paragraphs separated by a blank line, without the numbers.
  Poems: keep each line on its own line ("\n"), blank line between stanzas.
- A part can have a picture AND a text: put both in the same stimulus (images[] + text).
- LISTENING parts (the candidate hears something): "kind": "audio", "maxPlays" = how many times it is played (default 2), "audioUrl": "".
  If the text the candidate sees (poem/passage with gaps) is printed, put it in "text" with the gaps.
  "transcript" = exactly what is heard. If the heard text is printed or is a well-known published text (e.g. a famous poem), write it in full with the missing words filled in. Otherwise leave "transcript" empty — never write a placeholder.

GAPS: wherever the printed text has a numbered blank like "(5) ______", write {{5}} in "text".
Each gap is ONE question with "gapRef": "5" and "displayNo" as printed:
- options printed for the gap → "type": "gap_fill_choice" with the options and the answer id; "prompt": "".
- no options (candidate writes the word) → "type": "gap_fill_text", "answer" = the missing word; "prompt": "".
Never output a gap twice (no extra mcq_single for the same gap).

PICTURES: give the location of every picture so it can be cropped:
"page": 1-based page number, "box": [ymin, xmin, ymax, xmax] normalised to 0–1000 of that page. Include the whole picture, not its caption.
- Stimulus pictures → stimulus.images[] (one entry per separate picture; "aiPrompt" describing it).
- Picture answer options ("choose the correct picture A, B or C") → "type": "mcq_image"; each option gets "imagePage" + "imageBox" + "aiPrompt"; option "text" = the word printed under that picture, or "" if only a letter is printed.
  ALSO give "optionsPage" + "optionsBox" = one box around the whole row of option pictures of that question.
- A picture printed for one question or topic (e.g. "PICTURE 4 · for Topic 1") → that question's "imagePage" + "imageBox".

WRITING TASKS ("long_writing"): "prompt" = only the task text (no "Question 1 (4 marks · about 5 minutes)" prefix, no "Type your answer here" hints). Put marks in "marks", minutes in "suggestedMinutes", word range in "wordLimit".
SPEAKING TOPICS ("speaking"): "prompt" = the topic title only; the talking points go in "bulletPoints" (one item each). If the candidate picks some of several topics, put all topics in one part with "choose": {"pick": N}.

ANSWERS: ${
    opts.withAnswerKey
      ? "An answer key is included in the PDF — use it for every \"answer\" and set \"aiSuggested\": false."
      : 'Question papers usually have no answer key. Work out the correct answer yourself for every auto-marked question (including every gap) and set "aiSuggested": true so the author confirms it.'
  }
For writing and speaking tasks add a sensible "rubric" whose marks sum to the question's marks, and copy word limits / time limits from the text.
MARKS: use marks printed per question. If only section marks are printed, every question in the section gets an equal share EXCEPT writing/speaking tasks with their own printed marks. "Answer 1 of 5" topics each carry the full marks of the task.

${FORMAT_RULES}
${opts.pageText ? `\nTEXT LAYER OF THE PDF (exact wording, use it to copy text accurately; layout and pictures come from the PDF itself):\n====\n${opts.pageText.slice(0, 80000)}\n====\n` : ""}${opts.hint ? "\nNOTE FROM THE AUTHOR: " + opts.hint : ""}

Return ONLY the paper JSON.`;
}

export const QUESTION_TYPE_LIST = QUESTION_TYPES.join(", ");
