"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, FileUp, Loader2, X } from "lucide-react";
import type { Panel } from "@/lib/paper/panels";
import type { Paper } from "@/lib/paper/schema";
import { blobFromCanvas, cropBox, openPdf, paperApi, pdfText, renderPage, uploadForAuthor, type PdfDoc } from "@/lib/paper/client";
import { normalizeIds } from "@/lib/paper/utils";
import { Btn, Card, Input, Label } from "./ui";

const CHUNK = 8; // pages per extraction call for long papers

type Log = { text: string; state: "run" | "ok" | "err" };

/**
 * Mode B: upload a prepared question paper → structured paper.
 * 1. open the PDF locally (pdf.js) for cropping pictures
 * 2. upload it to Cloudinary (direct, signed)
 * 3. AI reads the PDF (page ranges for long papers) and returns the paper + picture boxes
 * 4. crop every picture from the rendered page and upload it
 */
export default function PdfImport({ panel, onDone }: { panel: Panel; onDone: (paper: Paper, doc: PdfDoc) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [withKey, setWithKey] = useState(false);
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<Log[]>([]);
  const [error, setError] = useState("");
  const docRef = useRef<PdfDoc | null>(null);

  const pick = async (f: File) => {
    setError("");
    setLog([]);
    if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") return setError("Choose a PDF file.");
    setFile(f);
    try {
      const doc = await openPdf(await f.arrayBuffer());
      docRef.current = doc;
      setPages(doc.numPages);
    } catch {
      setError("This PDF could not be opened. It may be damaged or password-protected.");
      setFile(null);
    }
  };

  // Steps run one after another, so the step being updated is always the last line.
  const step = (text: string) => {
    setLog((l) => [...l, { text, state: "run" }]);
    return {
      ok: (t?: string) => setLog((l) => l.map((x, j) => (j === l.length - 1 ? { text: t || x.text, state: "ok" } : x))),
    };
  };

  const run = async () => {
    if (!file || !docRef.current) return;
    setBusy(true);
    setError("");
    setLog([]);
    const doc = docRef.current;
    try {
      let s = step("Uploading the PDF…");
      const pdfUrl = await uploadForAuthor(panel, file, "raw");
      s.ok("PDF uploaded");

      const ranges: [number, number][] = [];
      if (pages <= 12) ranges.push([1, pages]);
      else for (let p = 1; p <= pages; p += CHUNK) ranges.push([p, Math.min(pages, p + CHUNK - 1)]);

      const papers: Paper[] = [];
      for (const [from, to] of ranges) {
        s = step(ranges.length > 1 ? `Reading pages ${from}–${to}…` : "Reading the paper (this can take a minute)…");
        const pageText = await pdfText(doc, from, to).catch(() => "");
        const r = await paperApi<{ paper: Paper }>(panel, "extract", {
          pdfUrl,
          pageText: pageText.replace(/\s/g, "").length > 200 ? pageText : undefined, // scanned PDFs have no text layer
          withAnswerKey: withKey,
          hint,
          ...(ranges.length > 1 ? { pageFrom: from, pageTo: to } : {}),
        });
        papers.push(r.paper);
        s.ok(ranges.length > 1 ? `Pages ${from}–${to} read` : "Paper read");
      }
      const paper = mergePapers(papers);

      const jobs = collectCrops(paper);
      if (jobs.length) {
        s = step(`Cutting out ${jobs.length} picture${jobs.length === 1 ? "" : "s"}…`);
        const cache = new Map<number, HTMLCanvasElement>();
        let done = 0;
        let failed = 0;
        for (const job of jobs) {
          try {
            if (job.page < 1 || job.page > pages) throw new Error("bad page");
            if (!cache.has(job.page)) cache.set(job.page, await renderPage(doc, job.page, 2));
            const blob = await cropBox(cache.get(job.page)!, job.box);
            job.set(await uploadForAuthor(panel, blob, "image"));
          } catch {
            failed++;
          }
          done++;
          setLog((l) => l.map((x, j) => (j === l.length - 1 ? { ...x, text: `Cutting out pictures… ${done}/${jobs.length}` } : x)));
        }
        s.ok(failed ? `${jobs.length - failed} pictures added, ${failed} need a manual snip` : `${jobs.length} pictures added`);
      }

      onDone(normalizeIds(paper), doc);
    } catch (e: any) {
      setLog((l) => l.map((x, j) => (j === l.length - 1 && x.state === "run" ? { ...x, state: "err" } : x)));
      setError(e.message || "Extraction failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 space-y-5">
      <div>
        <h3 className="text-sm font-black text-gray-900">Import a prepared question paper</h3>
        <p className="text-xs text-gray-500 mt-1">
          Upload the PDF. The sections, passages, pictures and questions are read into an editable paper. You check the answers before saving.
        </p>
      </div>

      <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-300 hover:border-[#20407D] bg-gray-50 py-10 cursor-pointer">
        <FileUp size={28} className="text-[#20407D]" />
        <span className="text-sm font-bold text-gray-800">{file ? file.name : "Choose a question paper PDF"}</span>
        <span className="text-[11px] text-gray-500">{file ? `${pages} page${pages === 1 ? "" : "s"} · ${(file.size / 1024 / 1024).toFixed(1)} MB` : "Text or scanned PDFs both work"}</span>
        <input type="file" accept="application/pdf,.pdf" hidden disabled={busy} onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      </label>

      <div className="space-y-3">
        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input type="checkbox" checked={withKey} onChange={(e) => setWithKey(e.target.checked)} />
          The PDF includes an answer key
        </label>
        <div>
          <Label>Notes for the reader (optional)</Label>
          <Input value={hint} onChange={(e) => setHint(e.target.value)} placeholder="e.g. Section C audio will be uploaded separately; marks are 1 per question unless shown." />
        </div>
      </div>

      {log.length > 0 && (
        <ul className="space-y-1 text-xs">
          {log.map((l, i) => (
            <li key={i} className="flex items-center gap-2">
              {l.state === "run" ? <Loader2 size={12} className="animate-spin text-[#20407D]" /> : l.state === "ok" ? <CheckCircle2 size={12} className="text-emerald-600" /> : <X size={12} className="text-[#C72323]" />}
              {l.text}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-xs text-[#C72323] bg-red-50 border border-red-100 px-3 py-2">{error}</p>}

      <Btn variant="primary" onClick={run} disabled={!file || busy} className="w-full !py-3">
        {busy ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />} {busy ? "Working…" : "Extract the paper"}
      </Btn>
    </Card>
  );
}

// ── Merge chunked extractions ─────────────────────────────────────────────

function mergePapers(papers: Paper[]): Paper {
  const [first, ...rest] = papers;
  const out: Paper = JSON.parse(JSON.stringify(first));
  for (const p of rest) {
    for (const s of p.sections) {
      const last = out.sections[out.sections.length - 1];
      if (last && s.code && last.code === s.code) {
        last.parts.push(...s.parts);
        last.durationMin ||= s.durationMin;
        last.instructions ||= s.instructions;
      } else out.sections.push(s);
    }
    if (!out.instructions.length) out.instructions = p.instructions;
  }
  // ids may clash across chunks — clear them so normalizeIds re-assigns
  for (const s of out.sections) for (const part of s.parts) for (const q of part.questions) if (!/^[A-Z]+-P\d+-Q\d+$/.test(q.id)) q.id = "";
  return out;
}

// ── Pictures to crop ──────────────────────────────────────────────────────

interface CropJob {
  page: number;
  box: number[];
  set: (url: string) => void;
}

function collectCrops(paper: Paper): CropJob[] {
  const jobs: CropJob[] = [];
  for (const s of paper.sections)
    for (const p of s.parts) {
      p.stimulus?.images?.forEach((img) => {
        if (img.page && img.box && !img.url) jobs.push({ page: img.page, box: img.box, set: (u) => (img.url = u) });
      });
      for (const q of p.questions) {
        if (q.imagePage && q.imageBox && !q.imageUrl) jobs.push({ page: q.imagePage, box: q.imageBox, set: (u) => (q.imageUrl = u) });
        const opts = q.options || [];
        opts.forEach((o, i) => {
          if (o.imageUrl) return;
          if (o.imagePage && o.imageBox && validBox(o.imageBox)) jobs.push({ page: o.imagePage, box: o.imageBox, set: (u) => (o.imageUrl = u) });
          else if (q.optionsBox && validBox(q.optionsBox) && (q.optionsPage || o.imagePage)) {
            // No box of its own: cut the row of option pictures into equal columns.
            const [y0, x0, y1, x1] = q.optionsBox;
            const w = (x1 - x0) / opts.length;
            jobs.push({ page: (q.optionsPage || o.imagePage)!, box: [y0, x0 + i * w, y1, x0 + (i + 1) * w], set: (u) => (o.imageUrl = u) });
          }
        });
      }
    }
  return jobs;
}

const validBox = (b: number[]) => b.length === 4 && b[2] > b[0] && b[3] > b[1] && b.every((n) => n >= 0 && n <= 1000);

// ── Manual snip ───────────────────────────────────────────────────────────

/** Full-screen tool: pick a page, drag a rectangle, the crop is uploaded. */
export function SnipModal({ panel, doc, onClose, onDone }: { panel: Panel; doc: PdfDoc; onClose: () => void; onDone: (url: string) => void }) {
  const [page, setPage] = useState(1);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [img, setImg] = useState("");
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const start = useRef<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    setRect(null);
    renderPage(doc, page, 2).then((c) => {
      if (!alive) return;
      setCanvas(c);
      setImg(c.toDataURL("image/png"));
    });
    return () => {
      alive = false;
    };
  }, [doc, page]);

  const rel = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) };
  };

  const save = async () => {
    if (!canvas || !rect || rect.w < 0.01 || rect.h < 0.01) return setErr("Drag a box around the picture first.");
    setBusy(true);
    setErr("");
    try {
      const out = document.createElement("canvas");
      const sx = rect.x * canvas.width;
      const sy = rect.y * canvas.height;
      out.width = Math.round(rect.w * canvas.width);
      out.height = Math.round(rect.h * canvas.height);
      out.getContext("2d")!.drawImage(canvas, sx, sy, out.width, out.height, 0, 0, out.width, out.height);
      onDone(await uploadForAuthor(panel, await blobFromCanvas(out), "image"));
      onClose();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] bg-black/70 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-4xl max-h-[95vh] flex flex-col">
        <div className="flex items-center gap-2 px-4 py-3 border-b">
          <h3 className="font-black text-sm flex-1">Snip a picture from the PDF — drag a box around it</h3>
          <Btn variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft size={14} />
          </Btn>
          <span className="text-xs font-bold">
            Page {page} / {doc.numPages}
          </span>
          <Btn variant="ghost" disabled={page >= doc.numPages} onClick={() => setPage(page + 1)}>
            <ChevronRight size={14} />
          </Btn>
          <Btn variant="ghost" onClick={onClose}>
            <X size={16} />
          </Btn>
        </div>
        <div className="flex-1 overflow-auto bg-gray-100 p-4">
          {!img ? (
            <div className="flex justify-center py-20">
              <Loader2 className="animate-spin" />
            </div>
          ) : (
            <div
              ref={box}
              className="relative mx-auto w-fit select-none cursor-crosshair touch-none"
              onPointerDown={(e) => {
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                start.current = rel(e);
                setRect({ ...start.current, w: 0, h: 0 });
              }}
              onPointerMove={(e) => {
                if (!start.current) return;
                const p = rel(e);
                const s = start.current;
                setRect({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
              }}
              onPointerUp={() => (start.current = null)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt={`Page ${page}`} className="max-w-full max-h-[70vh] pointer-events-none" draggable={false} />
              {rect && (
                <div
                  className="absolute border-2 border-[#C72323] bg-red-500/10"
                  style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` }}
                />
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 px-4 py-3 border-t">
          {err && <p className="text-xs text-[#C72323] flex-1">{err}</p>}
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" onClick={save} disabled={busy || !rect}>
            {busy && <Loader2 size={12} className="animate-spin" />} Use this picture
          </Btn>
        </div>
      </div>
    </div>
  );
}
