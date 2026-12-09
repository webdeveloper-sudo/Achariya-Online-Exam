"use client";
/**
 * Browser helpers for the paper builder and player.
 */
import { PANEL_CONFIG, type Panel } from "./panels";

export function panelToken(panel: Panel): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(PANEL_CONFIG[panel].tokenKey);
}

/** JSON request to /api/paper/* with the panel's token. Throws with the server's message. */
export async function paperApi<T = any>(panel: Panel, path: string, body?: unknown, method?: string): Promise<T> {
  const token = panelToken(panel);
  const res = await fetch(`/api/paper/${path}`, {
    method: method || (body === undefined ? "GET" : "POST"),
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const err: any = new Error(data.message || `Request failed (${res.status})`);
    err.issues = data.issues;
    throw err;
  }
  return data as T;
}

interface Signature {
  cloudName: string;
  apiKey: string;
  signature: string;
  timestamp: number;
  folder: string;
  public_id?: string;
}

/** Upload a file/blob straight to Cloudinary with server-signed parameters. Returns the secure URL. */
export async function uploadSigned(
  sig: Signature,
  file: Blob,
  resourceType: "image" | "video" | "raw" | "auto" = "auto",
  onProgress?: (pct: number) => void,
): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sig.apiKey);
  form.append("timestamp", String(sig.timestamp));
  form.append("signature", sig.signature);
  form.append("folder", sig.folder);
  if (sig.public_id) form.append("public_id", sig.public_id);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${sig.cloudName}/${resourceType}/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) resolve(data.secure_url);
        else reject(new Error(data.error?.message || `Upload failed (${xhr.status})`));
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error("Upload failed — check your connection."));
    xhr.send(form);
  });
}

/** Author upload (PDF, picture, audio). */
export async function uploadForAuthor(panel: Panel, file: Blob, resourceType: "image" | "video" | "raw" | "auto" = "auto", onProgress?: (p: number) => void) {
  const sig = await paperApi<Signature>(panel, "sign-upload", {});
  return uploadSigned(sig, file, resourceType, onProgress);
}

// ── PDF rendering & cropping (pdf.js) ───────────────────────────────────────

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;
async function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((m) => {
      // Worker copied to /public from node_modules/pdfjs-dist/build (keep versions in step).
      m.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return m;
    });
  }
  return pdfjsPromise;
}

export type PdfDoc = Awaited<ReturnType<Awaited<ReturnType<typeof pdfjs>>["getDocument"]>["promise"]>;

export async function openPdf(data: ArrayBuffer): Promise<PdfDoc> {
  const lib = await pdfjs();
  return lib.getDocument({ data: new Uint8Array(data) }).promise;
}

/**
 * Text layer of pages from..to (1-based), one line per printed line.
 * Sent with the PDF so the AI copies wording exactly. Empty for scanned PDFs.
 */
export async function pdfText(doc: PdfDoc, from = 1, to = doc.numPages): Promise<string> {
  const out: string[] = [];
  for (let n = Math.max(1, from); n <= Math.min(to, doc.numPages); n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    let page = "";
    let lastY: number | null = null;
    for (const item of content.items as { str?: string; transform?: number[]; hasEOL?: boolean }[]) {
      if (typeof item.str !== "string") continue;
      const y = item.transform?.[5] ?? 0;
      if (lastY !== null && Math.abs(y - lastY) > 2) page += "\n";
      page += item.str;
      lastY = y;
    }
    out.push(`===== PAGE ${n} =====\n` + page.replace(/\n{2,}/g, "\n").trim());
  }
  return out.join("\n\n");
}

/** Render one page (1-based) to a canvas at the given scale. */
export async function renderPage(doc: PdfDoc, pageNo: number, scale = 2): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNo);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

/**
 * Crop a Gemini box [ymin, xmin, ymax, xmax] (0–1000) out of a rendered page.
 * A little padding is added because model boxes tend to be tight.
 */
export function cropBox(page: HTMLCanvasElement, box: number[], pad = 8): Promise<Blob> {
  const [ymin, xmin, ymax, xmax] = box;
  const W = page.width;
  const H = page.height;
  const p = (pad / 1000) * Math.max(W, H);
  const x = Math.max(0, (xmin / 1000) * W - p);
  const y = Math.max(0, (ymin / 1000) * H - p);
  const w = Math.min(W - x, ((xmax - xmin) / 1000) * W + 2 * p);
  const h = Math.min(H - y, ((ymax - ymin) / 1000) * H + 2 * p);
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(w));
  out.height = Math.max(1, Math.round(h));
  out.getContext("2d")!.drawImage(page, x, y, w, h, 0, 0, out.width, out.height);
  return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error("Crop failed"))), "image/png"));
}

export const blobFromCanvas = (c: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed"))), "image/png"));

/** Candidate speaking recording → Cloudinary, signed for an active live session. */
export async function uploadCandidateRecording(panel: Panel, token: string, participantId: string, blob: Blob): Promise<string> {
  const res = await fetch("/api/paper/live/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ panel, token, participantId }),
  });
  const sig = await res.json().catch(() => ({}));
  if (!res.ok || sig.success === false) throw new Error(sig.message || "Could not start the upload.");
  return uploadSigned(sig, blob, "video");
}

/**
 * The browser's microphone prompt blurs the window, which the live pages
 * count as a tab switch. Call this just before asking for the microphone.
 */
export function allowPermissionPrompt(ms = 20000) {
  (window as any).__paperIgnoreBlurUntil = Date.now() + ms;
}

/** Which devices a structured paper needs: microphone for speaking tasks, camera when the rules ask for it. */
export function mediaNeeds(paper: any): { mic: boolean; camera: boolean } {
  if (!paper || !Array.isArray(paper.sections)) return { mic: false, camera: false };
  const mic = paper.sections.some((s: any) => s.parts?.some((p: any) => p.questions?.some((q: any) => q.type === "speaking")));
  return { mic, camera: !!paper.rules?.requireCamera };
}

/**
 * Ask for the microphone / camera a paper needs, once, before the candidate
 * goes fullscreen. Returns an error message, or null when access was granted
 * (or nothing is needed). The stream is closed straight away: the grant is
 * remembered for the page, so later recordings do not prompt again.
 */
export async function requestMediaAccess(needs: { mic: boolean; camera: boolean }): Promise<string | null> {
  if (!needs.mic && !needs.camera) return null;
  const what = needs.mic && needs.camera ? "microphone and camera" : needs.mic ? "microphone" : "camera";
  if (!navigator.mediaDevices?.getUserMedia) return `This browser cannot use the ${what}. Open the link in Chrome or Edge.`;
  try {
    allowPermissionPrompt();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: needs.mic, video: needs.camera });
    stream.getTracks().forEach((t) => t.stop());
    return null;
  } catch (err: any) {
    const name = err?.name || "";
    if (name === "NotFoundError" || name === "OverconstrainedError") return `No ${what} was found on this device. Connect one and try again.`;
    if (name === "NotReadableError") return `The ${what} is in use by another app. Close it and try again.`;
    return `This assessment needs the ${what}. Allow access in the browser's address bar (the camera/lock icon), then press the button again.`;
  } finally {
    // The prompt has closed: keep ignoring blur briefly while focus settles.
    allowPermissionPrompt(1500);
  }
}
