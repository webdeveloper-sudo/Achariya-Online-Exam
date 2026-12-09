"use client";
import { useRef, useState } from "react";
import { Crop, ImagePlus, Loader2, Mic2, Sparkles, Trash2, Upload } from "lucide-react";
import type { Panel } from "@/lib/paper/panels";
import { paperApi, uploadForAuthor } from "@/lib/paper/client";
import { Btn, Input, TextArea } from "./ui";

/** Callback the builder provides when a PDF is open: lets the author cut a picture from it. */
export type RequestSnip = (onDone: (url: string) => void) => void;

export function ImageField({
  panel,
  url,
  prompt,
  onChange,
  onPromptChange,
  requestSnip,
  style = "illustration",
  compact,
}: {
  panel: Panel;
  url?: string;
  prompt?: string;
  onChange: (url: string) => void;
  onPromptChange?: (p: string) => void;
  requestSnip?: RequestSnip;
  style?: "illustration" | "icon" | "diagram" | "photo";
  compact?: boolean;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"" | "upload" | "ai">("");
  const [err, setErr] = useState("");

  const upload = async (f: File) => {
    setBusy("upload");
    setErr("");
    try {
      onChange(await uploadForAuthor(panel, f, "image"));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  };

  const generate = async () => {
    if (!prompt?.trim()) return setErr("Describe the picture first.");
    setBusy("ai");
    setErr("");
    try {
      const r = await paperApi<{ url: string }>(panel, "image", { prompt, style });
      onChange(r.url);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className={compact ? "space-y-1.5" : "flex gap-3 items-start"}>
      <div className={compact ? "h-24 w-full" : "h-28 w-40 shrink-0"}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-contain bg-gray-50 border border-gray-200" />
        ) : (
          <div className="h-full w-full bg-gray-50 border border-dashed border-gray-300 flex items-center justify-center text-gray-300">
            {busy ? <Loader2 className="animate-spin" size={18} /> : <ImagePlus size={20} />}
          </div>
        )}
      </div>
      <div className="flex-1 space-y-1.5 min-w-0">
        {onPromptChange && <Input value={prompt || ""} onChange={(e) => onPromptChange(e.target.value)} placeholder="Describe the picture (for AI)" />}
        <div className="flex flex-wrap gap-1">
          <Btn onClick={() => file.current?.click()} disabled={!!busy} className="!px-2 !py-1">
            {busy === "upload" ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />} Upload
          </Btn>
          {onPromptChange && (
            <Btn onClick={generate} disabled={!!busy} className="!px-2 !py-1">
              {busy === "ai" ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} AI
            </Btn>
          )}
          {requestSnip && (
            <Btn onClick={() => requestSnip(onChange)} disabled={!!busy} className="!px-2 !py-1">
              <Crop size={12} /> Snip PDF
            </Btn>
          )}
          {url && (
            <Btn variant="ghost" onClick={() => onChange("")} className="!px-2 !py-1">
              <Trash2 size={12} />
            </Btn>
          )}
        </div>
        {err && <p className="text-[10px] text-[#C72323]">{err}</p>}
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
    </div>
  );
}

export function AudioField({
  panel,
  url,
  transcript,
  onChange,
  onTranscriptChange,
}: {
  panel: Panel;
  url?: string;
  transcript?: string;
  onChange: (url: string) => void;
  onTranscriptChange: (t: string) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"" | "upload" | "tts">("");
  const [err, setErr] = useState("");
  const [pct, setPct] = useState(0);

  const upload = async (f: File) => {
    setBusy("upload");
    setErr("");
    try {
      // Cloudinary stores audio under the "video" resource type.
      onChange(await uploadForAuthor(panel, f, "video", setPct));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  };

  const tts = async () => {
    if (!transcript?.trim()) return setErr("Write the transcript first.");
    setBusy("tts");
    setErr("");
    try {
      const r = await paperApi<{ audioUrl: string }>(panel, "tts", { transcript });
      onChange(r.audioUrl);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-2">
      <TextArea
        rows={4}
        value={transcript || ""}
        onChange={(e) => onTranscriptChange(e.target.value)}
        placeholder={'Transcript — exactly what candidates hear. For a dialogue use lines like "Teacher: …" and "Parent: …".'}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={tts} disabled={!!busy}>
          {busy === "tts" ? <Loader2 size={12} className="animate-spin" /> : <Mic2 size={12} />} Make audio from transcript
        </Btn>
        <Btn onClick={() => file.current?.click()} disabled={!!busy}>
          {busy === "upload" ? (
            <>
              <Loader2 size={12} className="animate-spin" /> {pct}%
            </>
          ) : (
            <>
              <Upload size={12} /> Upload recording
            </>
          )}
        </Btn>
        {url && <audio src={url} controls className="h-8" />}
        {url && (
          <Btn variant="ghost" onClick={() => onChange("")}>
            <Trash2 size={12} />
          </Btn>
        )}
      </div>
      {err && <p className="text-[10px] text-[#C72323]">{err}</p>}
      <input ref={file} type="file" accept="audio/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
    </div>
  );
}
