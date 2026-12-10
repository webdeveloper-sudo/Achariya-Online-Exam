"use client";
/** Prepares an assessment for the PDF document (src/components/paper/PaperPDF.tsx). */
import { parsePaper, type Paper, type Question } from "./schema";

export interface PdfOptions {
  /** campus printed at the top, "" for none */
  campus: string;
  includeAnswers: boolean;
  /** subject and lesson, or role and department */
  detail?: string;
  generatedBy?: string;
}

const letter = (i: number) => String.fromCharCode(97 + i);

/** Assessments from the older generators are a flat list; lay them out as a one-section paper. */
function flatToPaper(a: any): Paper {
  const list: any[] = Array.isArray(a.questions) ? a.questions : JSON.parse(a.questions || "[]");
  const questions = list.map((q, i): Question => {
    const options = (q.options || []).map((t: unknown, k: number) => ({ id: letter(k), text: String(t ?? "") }));
    const key = String(q.correctAnswer ?? "").trim();
    const choice = options.length > 0 && (q.type === "multiple_choice" || q.type === "diagram_mcq");
    const right = options.find((o: { id: string; text: string }) => o.text.trim().toLowerCase() === key.toLowerCase()) ?? options.find((o: { id: string }) => o.id === key.toLowerCase());
    return {
      id: String(q.id ?? i),
      displayNo: `${i + 1}`,
      type: choice ? "mcq_single" : q.type === "true_false" ? "true_false" : "short_answer",
      prompt: q.question || "",
      marks: Number(q.marks) || 1,
      options: choice ? options : undefined,
      answer: choice ? (right?.id ?? key) : key,
      explanation: q.explanation || undefined,
      imageUrl: q.imageUrl || undefined,
    };
  });
  return {
    ...parsePaper({ version: 2, title: a.title, durationMin: a.duration, sections: [] }),
    sections: [{ id: "S", code: "", title: "Questions", instructions: "", durationMin: 0, parts: [{ id: "P", title: "", instructions: "", questions }] }],
  };
}

export const paperOf = (assessment: any): Paper => (assessment.paper ? parsePaper(assessment.paper) : flatToPaper(assessment));

/** PDFs only take JPEG and PNG, so every picture (SVG, WebP…) is redrawn first. */
async function toJpeg(url: string): Promise<{ src: string; ratio: number } | null> {
  try {
    const blob = await (await fetch(url)).blob();
    const local = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = local;
      await img.decode();
      const w = img.naturalWidth || 800;
      const h = img.naturalHeight || 600;
      const scale = Math.min(1, 1400 / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return { src: canvas.toDataURL("image/jpeg", 0.88), ratio: w / h };
    } finally {
      URL.revokeObjectURL(local);
    }
  } catch {
    return null;
  }
}

export type Pictures = Map<string, { src: string; ratio: number } | null>;

async function loadPictures(paper: Paper): Promise<Pictures> {
  const urls = new Set<string>();
  for (const s of paper.sections)
    for (const p of s.parts) {
      p.stimulus?.images?.forEach((i) => i.url && urls.add(i.url));
      for (const q of p.questions) {
        if (q.imageUrl) urls.add(q.imageUrl);
        q.options?.forEach((o) => o.imageUrl && urls.add(o.imageUrl));
      }
    }
  return new Map(await Promise.all([...urls].map(async (u) => [u, await toJpeg(u)] as const)));
}

/** Build the PDF in the browser and download it. Returns how many pictures could not be loaded. */
export async function downloadPdf(assessment: any, options: PdfOptions): Promise<number> {
  const paper = paperOf(assessment);
  const [{ renderPaper }, pictures] = await Promise.all([import("@/components/paper/PaperPDF"), loadPictures(paper)]);
  const blob = await renderPaper(paper, options, pictures);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  const name = (paper.title || "assessment").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  link.download = `${name}${options.includeAnswers ? " - answer key" : ""}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return [...pictures.values()].filter((p) => !p).length;
}
