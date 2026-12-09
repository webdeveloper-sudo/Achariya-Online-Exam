import { NextResponse } from "next/server";
import type { Part as GenPart } from "@google/genai";
import { errorResponse, HttpError, requirePanelUser } from "@/lib/paper/server";
import { ai, generateJSON, TEXT_MODELS } from "@/lib/paper/ai";
import { extractionPrompt, PAPER_JSON_SCHEMA } from "@/lib/paper/prompts";
import { PaperSchema } from "@/lib/paper/schema";
import { normalizeIds } from "@/lib/paper/utils";
import { repairExtractedPaper } from "@/lib/paper/repair";
import { fetchOwnAsset, isOwnCloudinaryUrl } from "@/lib/paper/cloudinary-sign";

export const maxDuration = 300;

const EXTRACT_MODELS = process.env.GEMINI_EXTRACT_MODELS
  ? process.env.GEMINI_EXTRACT_MODELS.split(",").map((s) => s.trim())
  : ["gemini-3.8-flash", "gemini-3.5-flash", ...TEXT_MODELS.filter((m) => m !== "gemini-3.8-flash" && m !== "gemini-3.5-flash")];

const INLINE_LIMIT = 18 * 1024 * 1024;

/**
 * Mode B — extract a prepared question paper (PDF) into a structured paper.
 * Body: { pdfUrl, pageFrom?, pageTo?, withAnswerKey?, hint?, pageText? }
 * pageText is the PDF text layer read in the browser (pdf.js), so wording is copied exactly.
 * The PDF is uploaded straight from the browser to Cloudinary first.
 * Pictures come back as page + box; the browser crops them with pdf.js.
 */
export async function POST(request: Request) {
  try {
    await requirePanelUser(request);
    const body = await request.json();
    const pdfUrl = String(body.pdfUrl || "");
    if (!isOwnCloudinaryUrl(pdfUrl)) throw new HttpError(400, "Upload the PDF first (pdfUrl must be from this app's storage).");

    let buf: Buffer;
    try {
      buf = await fetchOwnAsset(pdfUrl);
    } catch (e) {
      throw new HttpError(400, e instanceof Error ? e.message : "Could not download the PDF.");
    }
    if (buf.subarray(0, 5).toString() !== "%PDF-") throw new HttpError(400, "The file is not a PDF.");

    let pdfPart: GenPart;
    if (buf.length <= INLINE_LIMIT) {
      pdfPart = { inlineData: { mimeType: "application/pdf", data: buf.toString("base64") } };
    } else {
      const file = await ai().files.upload({
        file: new Blob([new Uint8Array(buf)], { type: "application/pdf" }),
        config: { mimeType: "application/pdf" },
      });
      pdfPart = { fileData: { fileUri: file.uri!, mimeType: "application/pdf" } };
    }

    const pageFrom = Number(body.pageFrom) || undefined;
    const pageTo = Number(body.pageTo) || undefined;
    const raw: any = await generateJSON({
      prompt: extractionPrompt({
        pageFrom,
        pageTo,
        withAnswerKey: !!body.withAnswerKey,
        hint: typeof body.hint === "string" ? body.hint.slice(0, 2000) : undefined,
        pageText: typeof body.pageText === "string" ? body.pageText.slice(0, 80000) : undefined,
      }),
      parts: [pdfPart],
      jsonSchema: PAPER_JSON_SCHEMA,
      models: EXTRACT_MODELS,
      temperature: 0.1,
      label: "extract",
      thinking: "low",
      schemaLast: true,
      timeoutMs: 120_000,
    });

    const parsed = PaperSchema.safeParse(raw?.sections ? raw : raw?.paper ?? raw);
    if (!parsed.success) throw new HttpError(502, "Could not read the paper's structure. Try a smaller page range.");
    const paper = normalizeIds(repairExtractedPaper(parsed.data, { pageText: typeof body.pageText === "string" ? body.pageText : undefined, pageFrom }));
    if (!body.withAnswerKey) {
      // Never trust an AI-worked answer without the author confirming it.
      for (const s of paper.sections) for (const p of s.parts) for (const q of p.questions) if (q.answer) q.aiSuggested = true;
    }
    return NextResponse.json({ success: true, paper });
  } catch (err) {
    return errorResponse(err);
  }
}
