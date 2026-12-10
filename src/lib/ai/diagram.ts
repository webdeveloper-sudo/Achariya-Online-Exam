/** Server-only: the picture for a diagram question, shared by the three AI Generator pages. */
import { NextResponse } from "next/server";
import { errorResponse, HttpError, requirePanelUser } from "@/lib/paper/server";
import type { Panel } from "@/lib/paper/panels";
import { AiError, generateImage, generateText, type AiFile } from "./run";

const dataUrl = (f: AiFile) => `data:${f.mimeType};base64,${f.data.toString("base64")}`;

export function diagramRoute(panel: Panel) {
  return async function POST(request: Request) {
    try {
      if ((await requirePanelUser(request)).panel !== panel) throw new HttpError(403, "Please sign in again.");
      const { questionText, context } = await request.json();
      if (!questionText) throw new HttpError(400, "questionText is required.");
      const paper = panel === "recruitment" ? "job candidate evaluation" : panel === "director" ? "teacher evaluation" : "school";
      const about = `"${String(questionText).slice(0, 2000)}"\n${context ? `\nContext: ${String(context).slice(0, 4000)}\n` : ""}`;

      try {
        const image = await generateImage(
          `Create a clear, educational diagram or illustration for this ${paper} exam question:

${about}
Requirements:
- A clean, professional educational diagram on a white or light background
- Simple geometric shapes, labels, and arrows where appropriate
- Directly about the question topic
- It must not give away the answer or contradict the question`,
          `diagram-${panel}`,
        );
        return NextResponse.json({ success: true, base64: dataUrl(image) });
      } catch (err) {
        if (!(err instanceof AiError)) throw err;
        console.warn(`[diagram-${panel}] no picture, drawing an SVG instead: ${err.message}`);
      }

      // No picture model available (or its free quota is used up): have a text model draw an SVG.
      const svg = await generateText({
        label: `diagram-svg-${panel}`,
        budgetMs: 60_000,
        prompt: `Create a clean, professional, educational SVG diagram for this ${paper} exam question:
${about}
Requirements:
1. Return ONLY valid SVG code starting with "<svg" and ending with "</svg>", with no markdown.
2. Light background, simple shapes, clean borders, arrows and labels, Arial or sans-serif text.
3. Self-contained (no external links), with a viewBox such as "0 0 400 300".
4. It must not give away the answer.`,
        parse: (text) => {
          const found = /<svg[\s\S]*<\/svg>/.exec(text)?.[0];
          if (!found) throw new Error("No SVG returned");
          return found;
        },
      });
      return NextResponse.json({ success: true, base64: dataUrl({ mimeType: "image/svg+xml", data: Buffer.from(svg) }) });
    } catch (err) {
      if (err instanceof AiError) return NextResponse.json({ success: false, message: "The picture could not be made. The question is saved without one. " + err.message });
      return errorResponse(err);
    }
  };
}
