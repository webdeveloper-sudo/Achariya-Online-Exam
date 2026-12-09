"use client";
import { useEffect, useRef, useState } from "react";
import { Headphones, Play, X, ZoomIn } from "lucide-react";
import type { Stimulus } from "@/lib/paper/schema";
import { cx } from "./ui";

/** Tap-to-enlarge picture. */
export function ZoomImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!src) return <div className={cx("bg-gray-100 border border-dashed border-gray-300 flex items-center justify-center text-[10px] text-gray-400 min-h-24", className)}>No picture</div>;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cx("relative group block w-full cursor-zoom-in", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="w-full h-full object-contain bg-[#faf7f0]" />
        <span className="absolute right-2 bottom-2 bg-white/90 p-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <ZoomIn size={14} />
        </span>
      </button>
      {open && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <button type="button" className="absolute top-4 right-4 text-white" aria-label="Close">
            <X size={28} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className="max-w-full max-h-full object-contain bg-white" />
        </div>
      )}
    </>
  );
}

/**
 * Listening clip with a play limit. Seeking and pausing are disabled while
 * playing so the clip plays like an exam recording.
 */
export function LimitedAudio({
  src,
  maxPlays = 2,
  storageKey,
  disabled,
  unlimited,
}: {
  src: string;
  maxPlays?: number;
  storageKey?: string;
  disabled?: boolean;
  unlimited?: boolean; // authors previewing
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const [plays, setPlays] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (storageKey) setPlays(Number(localStorage.getItem(storageKey) || 0));
  }, [storageKey]);

  const left = unlimited ? Infinity : maxPlays - plays;

  const play = async () => {
    const a = ref.current;
    if (!a || playing || left <= 0) return;
    a.currentTime = 0;
    try {
      await a.play();
      setPlaying(true);
      const next = plays + 1;
      setPlays(next);
      if (storageKey && !unlimited) localStorage.setItem(storageKey, String(next));
    } catch {
      /* autoplay blocked — the user can tap again */
    }
  };

  if (!src) return <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 p-3">Listening audio has not been added yet.</div>;

  return (
    <div className="flex items-center gap-3 bg-[#20407D] text-white px-4 py-3">
      <Headphones size={18} />
      <button
        type="button"
        onClick={play}
        disabled={disabled || playing || left <= 0}
        className="inline-flex items-center gap-1.5 bg-white text-[#20407D] px-3 py-1.5 text-xs font-black disabled:opacity-40 cursor-pointer"
      >
        <Play size={12} /> {playing ? "Playing…" : plays === 0 ? "Play" : "Play again"}
      </button>
      <div className="flex-1 h-1.5 bg-white/20">
        <div className="h-full bg-amber-300 transition-all" style={{ width: `${progress}%` }} />
      </div>
      <span className="text-[11px] font-bold whitespace-nowrap">{unlimited ? "Preview" : `${Math.max(0, left)} of ${maxPlays} plays left`}</span>
      <audio
        ref={ref}
        src={src}
        preload="auto"
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          setProgress(a.duration ? (a.currentTime / a.duration) * 100 : 0);
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(100);
        }}
        onPause={(e) => {
          // Exam audio cannot be paused mid-way.
          if (!unlimited && !e.currentTarget.ended) e.currentTarget.play().catch(() => {});
        }}
      />
    </div>
  );
}

/** Render passage text with {{N}} gap markers. `renderGap` can put an input in place. */
export function GapText({ text, renderGap }: { text: string; renderGap?: (ref: string) => React.ReactNode }) {
  const parts = text.split(/(\{\{[^}]+\}\})/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = /^\{\{([^}]+)\}\}$/.exec(p);
        if (!m) return <span key={i}>{p}</span>;
        return renderGap ? (
          <span key={i}>{renderGap(m[1].trim())}</span>
        ) : (
          <span key={i} className="font-bold text-[#a07a1f]">
            ({m[1].trim()}) ______________
          </span>
        );
      })}
    </>
  );
}

export default function StimulusView({
  stimulus,
  renderGap,
  audioKey,
  preview,
}: {
  stimulus: Stimulus;
  renderGap?: (ref: string) => React.ReactNode;
  audioKey?: string;
  preview?: boolean;
}) {
  const s = stimulus;
  const label = s.label && <span className="inline-block bg-[#1f2a5a] text-white text-[10px] font-bold px-2.5 py-1 mb-2">{s.label}{s.caption && s.kind !== "image_set" ? ` · ${s.caption}` : ""}</span>;

  if (s.kind === "image" || s.kind === "image_set") {
    const imgs = s.images || [];
    return (
      <div className="space-y-1">
        {label}
        <div className={cx("grid gap-3", imgs.length > 1 ? "sm:grid-cols-2" : "")}>
          {imgs.map((img, i) => (
            <figure key={i} className="border border-[#e8dcc0] bg-[#faf7f0]">
              <ZoomImage src={img.url} alt={img.caption || s.title || "Picture"} className="max-h-[420px]" />
              {img.caption && (s.kind === "image_set" || !s.label) && <figcaption className="text-[11px] italic text-gray-500 text-center py-1.5">{img.caption}</figcaption>}
            </figure>
          ))}
        </div>
      </div>
    );
  }

  if (s.kind === "audio") {
    return (
      <div className="space-y-2">
        {label}
        <LimitedAudio src={s.audioUrl || ""} maxPlays={s.maxPlays || 2} storageKey={audioKey} unlimited={preview} />
        {s.images?.map((img, i) => (
          <figure key={i} className="border border-[#e8dcc0] bg-[#faf7f0]">
            <ZoomImage src={img.url} alt={img.caption || "Picture"} className="max-h-64" />
            {img.caption && <figcaption className="text-[11px] italic text-gray-500 text-center py-1.5">{img.caption}</figcaption>}
          </figure>
        ))}
        {s.text && <TextBlock s={s} renderGap={renderGap} />}
        {preview && s.transcript && (
          <details className="text-xs text-gray-600 bg-gray-50 border border-gray-200 p-2">
            <summary className="cursor-pointer font-bold">Transcript (authors only)</summary>
            <p className="whitespace-pre-wrap mt-2">{s.transcript}</p>
          </details>
        )}
      </div>
    );
  }

  return (
    <div>
      {label}
      <TextBlock s={s} renderGap={renderGap} />
    </div>
  );
}

function TextBlock({ s, renderGap }: { s: Stimulus; renderGap?: (ref: string) => React.ReactNode }) {
  const text = s.text || "";
  // Listening texts are often poems too: keep their line breaks when the lines are short.
  const lines = text.split("\n").filter((l) => l.trim());
  const isPoem = s.kind === "poem" || (s.kind === "audio" && lines.length >= 4 && lines.reduce((t, l) => t + l.length, 0) / lines.length < 70);
  const paras = text.split(/\n\s*\n/);
  return (
    <div className="bg-[#f6efe0] border border-[#e8dcc0] px-5 py-4 text-[15px] leading-relaxed text-gray-900 font-serif">
      {s.title && <h4 className="text-center text-lg font-bold text-[#1f2a5a] mb-0.5">{s.title}</h4>}
      {s.source && <p className="text-center text-xs italic text-gray-500 mb-3">{s.source}</p>}
      <div className={cx(isPoem && "mx-auto w-fit")}>
        {paras.map((para, i) => (
          <p key={i} className={cx("mb-3 last:mb-0", isPoem ? "whitespace-pre-line" : "text-justify")}>
            {s.numberedParagraphs && <span className="text-[#a07a1f] text-xs mr-1.5">{i + 1}</span>}
            <GapText text={isPoem ? para : para.replace(/\n/g, " ")} renderGap={renderGap} />
          </p>
        ))}
      </div>
    </div>
  );
}
