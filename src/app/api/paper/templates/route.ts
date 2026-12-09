import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { errorResponse, HttpError, requirePanelUser } from "@/lib/paper/server";
import { PaperSchema } from "@/lib/paper/schema";
import { normalizeIds } from "@/lib/paper/utils";

/** Built-in starting points, available in every panel. */
const BUILT_IN = [
  {
    id: "builtin-bhasha",
    name: "Language proficiency (Reading · Writing · Listening · Speaking)",
    builtIn: true,
    blueprint: {
      title: "English Proficiency Assessment",
      durationMin: 60,
      instructions: [
        "Each section has its own timer and is submitted automatically when time ends.",
        "Questions come one at a time. Once you move on, you cannot go back.",
        "Choose the one best answer for multiple-choice questions. There is no negative marking.",
        "In the Listening section, use earphones. Each part plays twice.",
      ],
      rules: { oneWay: true, perSectionTimer: true, blockPaste: true, maxTabSwitches: 2, shuffleOptions: false, requireCamera: false },
      sections: [
        {
          id: "S-A", code: "A", title: "Reading", durationMin: 16, instructions: "",
          parts: [
            { id: "A-P1", title: "Part 1 · Picture", instructions: "Look at the picture. Choose the best answer.", questions: [], spec: { questionType: "mcq_single", count: 4, marksEach: 1, stimulusKind: "image" } },
            { id: "A-P2", title: "Part 2 · Gap fill", instructions: "Read the text. Choose the best word (a, b, c or d) for each gap.", questions: [], spec: { questionType: "gap_fill_choice", count: 2, marksEach: 1, stimulusKind: "passage" } },
            { id: "A-P3", title: "Part 3 · Short article", instructions: "Read the article. Choose the best answer.", questions: [], spec: { questionType: "mcq_single", count: 4, marksEach: 1, stimulusKind: "article" } },
          ],
        },
        {
          id: "S-B", code: "B", title: "Writing", durationMin: 16, instructions: "Plan before you type; check before you move on.",
          parts: [
            { id: "B-P1", title: "Part 1 · Message about a picture", instructions: "Write a short message about a picture (30–50 words).", questions: [], spec: { questionType: "long_writing", count: 1, marksEach: 4, stimulusKind: "image" } },
            { id: "B-P2", title: "Part 2 · Message to parents", instructions: "Write a message to parents (80–100 words).", questions: [], spec: { questionType: "long_writing", count: 1, marksEach: 6 } },
          ],
        },
        {
          id: "S-C", code: "C", title: "Listening", durationMin: 12, instructions: "Each part is played twice. Read the questions before you listen.",
          parts: [
            { id: "C-P1", title: "Part 1 · Picture choice", instructions: "You will hear four short messages. Choose the correct picture (A, B or C).", questions: [], spec: { questionType: "mcq_image", count: 4, marksEach: 1, stimulusKind: "audio" } },
            { id: "C-P2", title: "Part 2 · Poem gap fill", instructions: "You will hear a poem. Write the missing word for each gap.", questions: [], spec: { questionType: "gap_fill_text", count: 6, marksEach: 1, stimulusKind: "audio" } },
          ],
        },
        {
          id: "S-D", code: "D", title: "Speaking", durationMin: 7, instructions: "",
          parts: [
            { id: "D-P1", title: "Part 1 · One-minute talk", instructions: "Choose one topic. Speak for 60–90 seconds covering all three points. You can record once.", choose: { pick: 1 }, questions: [], spec: { questionType: "speaking", count: 5, marksEach: 10 } },
          ],
        },
      ],
    },
  },
  {
    id: "builtin-school-unit",
    name: "School unit test (Objective · Short · Long answer)",
    builtIn: true,
    blueprint: {
      title: "Unit Test",
      durationMin: 45,
      instructions: ["Answer all questions.", "Marks are shown against each question."],
      sections: [
        { id: "S-A", code: "A", title: "Objective", durationMin: 0, instructions: "", parts: [
          { id: "A-P1", title: "Multiple choice", instructions: "Choose the correct answer.", questions: [], spec: { questionType: "mcq_single", count: 10, marksEach: 1 } },
          { id: "A-P2", title: "Fill in the blanks", instructions: "Write the missing word.", questions: [], spec: { questionType: "gap_fill_text", count: 5, marksEach: 1, stimulusKind: "passage" } },
          { id: "A-P3", title: "True or false", instructions: "", questions: [], spec: { questionType: "true_false", count: 5, marksEach: 1 } },
          { id: "A-P4", title: "Match the following", instructions: "", questions: [], spec: { questionType: "matching", count: 1, marksEach: 4 } },
        ] },
        { id: "S-B", code: "B", title: "Short answer", durationMin: 0, instructions: "", parts: [
          { id: "B-P1", title: "Answer briefly", instructions: "Answer in 2–3 sentences.", questions: [], spec: { questionType: "short_answer", count: 5, marksEach: 2 } },
        ] },
        { id: "S-C", code: "C", title: "Long answer", durationMin: 0, instructions: "", parts: [
          { id: "C-P1", title: "Answer any two", instructions: "Answer any TWO questions.", choose: { pick: 2 }, questions: [], spec: { questionType: "long_writing", count: 3, marksEach: 5 } },
        ] },
      ],
    },
  },
  {
    id: "builtin-teacher-eval",
    name: "Teacher evaluation (Subject · Pedagogy · Scenario · Communication)",
    builtIn: true,
    blueprint: {
      title: "Teacher Competency Assessment",
      durationMin: 45,
      sections: [
        { id: "S-A", code: "A", title: "Subject knowledge", durationMin: 0, instructions: "", parts: [
          { id: "A-P1", title: "Concepts", instructions: "Choose the best answer.", questions: [], spec: { questionType: "mcq_single", count: 10, marksEach: 1 } },
        ] },
        { id: "S-B", code: "B", title: "Pedagogy", durationMin: 0, instructions: "", parts: [
          { id: "B-P1", title: "Classroom article", instructions: "Read the article. Choose the best answer.", questions: [], spec: { questionType: "mcq_single", count: 4, marksEach: 1, stimulusKind: "article" } },
          { id: "B-P2", title: "Classroom scenarios", instructions: "Explain what you would do.", questions: [], spec: { questionType: "short_answer", count: 3, marksEach: 2 } },
        ] },
        { id: "S-C", code: "C", title: "Communication", durationMin: 0, instructions: "", parts: [
          { id: "C-P1", title: "Message to parents", instructions: "", questions: [], spec: { questionType: "long_writing", count: 1, marksEach: 6 } },
          { id: "C-P2", title: "Speaking", instructions: "Choose one topic and speak for about one minute.", choose: { pick: 1 }, questions: [], spec: { questionType: "speaking", count: 3, marksEach: 6 } },
        ] },
      ],
    },
  },
];

export async function GET(request: Request) {
  try {
    const user = await requirePanelUser(request);
    const rows = await prisma.paperTemplate.findMany({
      where: { panel: user.panel, OR: [{ ownerId: user.id }, { shared: true }] },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({
      success: true,
      templates: [
        ...rows.map((r) => ({ id: r.id, name: r.name, shared: r.shared, mine: r.ownerId === user.id, ownerName: r.ownerName, blueprint: r.blueprint })),
        ...BUILT_IN.map((t) => ({ ...t, blueprint: PaperSchema.parse(t.blueprint) })),
      ],
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * Save a template from a paper. Question content is dropped; each part keeps a
 * spec (type, count, marks, material kind) so AI can fill it again later.
 * Body: { name, shared?, paper }
 */
export async function POST(request: Request) {
  try {
    const user = await requirePanelUser(request);
    const { name, shared, paper } = await request.json();
    if (!name || !String(name).trim()) throw new HttpError(400, "Give the template a name.");
    const p = normalizeIds(PaperSchema.parse(paper));
    for (const s of p.sections)
      for (const part of s.parts) {
        if (!part.spec && part.questions.length) {
          const first = part.questions[0];
          part.spec = {
            questionType: first.type,
            count: part.questions.length,
            marksEach: first.marks,
            stimulusKind: part.stimulus?.kind,
            brief: part.stimulus?.title ? `similar to "${part.stimulus.title}"` : undefined,
          };
        }
        part.questions = [];
        delete part.stimulus;
      }
    const row = await prisma.paperTemplate.create({
      data: { panel: user.panel, ownerId: user.id, ownerName: user.name, name: String(name).trim(), shared: !!shared, blueprint: p as any },
    });
    return NextResponse.json({ success: true, template: { id: row.id, name: row.name } });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requirePanelUser(request);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) throw new HttpError(400, "Template id is required.");
    const row = await prisma.paperTemplate.findUnique({ where: { id } });
    if (!row || row.ownerId !== user.id) throw new HttpError(404, "Template not found.");
    await prisma.paperTemplate.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err);
  }
}
