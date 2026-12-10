import { NextResponse } from "next/server";
import { errorResponse, HttpError, requirePanelUser } from "@/lib/paper/server";
import { generateJSON } from "@/lib/paper/ai";
import { SECTION_JSON_SCHEMA, sectionGenerationPrompt, type GenerationContext } from "@/lib/paper/prompts";
import { SectionSchema } from "@/lib/paper/schema";

export const maxDuration = 120;

const ROLE_TEXT = { teacher: "a school teacher", recruitment: "a recruitment panel", director: "the Director of Academics" };

/**
 * Mode A — generate ONE section from its blueprint.
 * The client calls this once per section, in parallel.
 * Body: { paperTitle, section, context: GenerationContext }
 */
export async function POST(request: Request) {
  try {
    const user = await requirePanelUser(request);
    const body = await request.json();
    const blueprint = SectionSchema.safeParse(body.section);
    if (!blueprint.success) throw new HttpError(400, "Invalid section blueprint.");
    if (!blueprint.data.parts.length) throw new HttpError(400, "The section has no parts.");

    const ctx: GenerationContext = { panelRole: ROLE_TEXT[user.panel], audience: "candidates", ...(body.context || {}) };
    const prompt = sectionGenerationPrompt(blueprint.data, ctx, String(body.paperTitle || "Assessment"));
    const raw: any = await generateJSON({ prompt, jsonSchema: SECTION_JSON_SCHEMA, temperature: 0.7, label: "generate", budgetMs: 115_000 });

    const parsed = SectionSchema.safeParse(raw?.parts ? raw : raw?.section ?? raw);
    if (!parsed.success) throw new HttpError(502, "The AI returned a section in the wrong format. Please try again.");

    // Keep the author's structure (code, title, timer, specs) and take the AI's content.
    const section = parsed.data;
    section.id = blueprint.data.id;
    section.code = blueprint.data.code;
    section.title = blueprint.data.title || section.title;
    section.durationMin = blueprint.data.durationMin || section.durationMin;
    section.parts = section.parts.slice(0, blueprint.data.parts.length).map((p, i) => {
      const bp = blueprint.data.parts[i];
      const marksEach = bp.spec?.marksEach;
      return {
        ...p,
        id: bp.id,
        title: bp.title || p.title,
        instructions: p.instructions || bp.instructions,
        choose: bp.choose ?? p.choose,
        spec: bp.spec,
        questions: p.questions.map((q) => ({ ...q, marks: marksEach ?? q.marks })),
      };
    });

    return NextResponse.json({ success: true, section });
  } catch (err) {
    return errorResponse(err);
  }
}
