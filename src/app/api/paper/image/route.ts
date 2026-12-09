import { NextResponse } from "next/server";
import { errorResponse, HttpError, requirePanelUser } from "@/lib/paper/server";
import { ai } from "@/lib/paper/ai";
import { uploadBuffer } from "@/lib/paper/cloudinary-sign";

export const maxDuration = 120;

const IMAGE_MODELS = process.env.GEMINI_IMAGE_MODELS
  ? process.env.GEMINI_IMAGE_MODELS.split(",").map((s) => s.trim())
  : ["gemini-3.1-flash-image", "gemini-3-pro-image", "gemini-2.5-flash-image"];

const STYLES: Record<string, string> = {
  illustration:
    "Flat vector illustration for an exam paper: simple shapes, soft muted palette (navy, cream, ochre, sage), no gradients, clean light background, Indian school setting where people appear.",
  icon: "Single simple flat icon-style picture on a plain white background, centred, no text unless asked.",
  diagram: "Clean educational diagram, white background, thin lines, clear labels, no decoration.",
  photo: "Realistic photograph style, natural light.",
};

/** Generate a picture for a stimulus or picture option. Body: { prompt, style? } → { url } */
export async function POST(request: Request) {
  try {
    const user = await requirePanelUser(request);
    const { prompt, style } = await request.json();
    if (!prompt || String(prompt).trim().length < 3) throw new HttpError(400, "Describe the picture first.");
    const fullPrompt = `${STYLES[style] || STYLES.illustration}\n\nPicture: ${String(prompt).slice(0, 2000)}\n\nAny words in the picture must be spelled exactly as given; avoid other text.`;

    let lastError: unknown = null;
    for (const model of IMAGE_MODELS) {
      try {
        const res = await ai().models.generateContent({
          model,
          contents: fullPrompt,
          config: { responseModalities: ["TEXT", "IMAGE"] },
        });
        const part = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.mimeType?.startsWith("image/"));
        if (!part?.inlineData?.data) throw new Error("No image returned");
        const url = await uploadBuffer(
          Buffer.from(part.inlineData.data, "base64"),
          "image",
          `achariya-online-exam-portal/papers/${user.panel}/images`,
        );
        return NextResponse.json({ success: true, url });
      } catch (err: any) {
        lastError = err;
        console.warn(`[paper-image] ${model} failed: ${err?.message}`);
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Image generation failed.");
  } catch (err) {
    return errorResponse(err);
  }
}
