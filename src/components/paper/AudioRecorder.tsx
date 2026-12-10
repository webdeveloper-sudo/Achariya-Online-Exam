"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle, Mic, Square, RotateCcw } from "lucide-react";
import { Spinner } from "@/components/Loader";
import { allowPermissionPrompt } from "@/lib/paper/client";
import { Btn } from "./ui";

/**
 * Speaking-task recorder. Records with MediaRecorder, stops automatically at
 * `maxSec`, and uploads straight to Cloudinary via `upload`.
 * The blob is kept in memory and re-uploaded on retry if the network drops.
 */
export default function AudioRecorder({
  minSec = 0,
  maxSec = 90,
  maxAttempts = 1,
  value,
  onChange,
  upload,
  storageKey,
  disabled,
}: {
  minSec?: number;
  maxSec?: number;
  maxAttempts?: number;
  value?: string;
  onChange: (url: string) => void;
  upload: (blob: Blob) => Promise<string>;
  storageKey?: string;
  disabled?: boolean;
}) {
  const [state, setState] = useState<"idle" | "recording" | "uploading" | "done" | "error">(value ? "done" : "idle");
  const [seconds, setSeconds] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [error, setError] = useState("");
  const [earlyStop, setEarlyStop] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastBlob = useRef<Blob | null>(null);
  const startedAt = useRef(0);

  useEffect(() => {
    if (storageKey) setAttempts(Number(localStorage.getItem(storageKey) || 0));
    return () => {
      if (timer.current) clearInterval(timer.current);
      recRef.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, [storageKey]);

  const doUpload = async (blob: Blob) => {
    setState("uploading");
    setError("");
    try {
      const url = await upload(blob);
      onChange(url);
      setState("done");
    } catch (e: any) {
      setError(e?.message || "Upload failed.");
      setState("error");
    }
  };

  const start = async () => {
    setEarlyStop(false);
    setError("");
    try {
      allowPermissionPrompt();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      allowPermissionPrompt(1500);
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timer.current) clearInterval(timer.current);
        const blob = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
        lastBlob.current = blob;
        doUpload(blob);
      };
      recRef.current = rec;
      rec.start(1000);
      startedAt.current = Date.now();
      setSeconds(0);
      setState("recording");
      const used = attempts + 1;
      setAttempts(used);
      if (storageKey) localStorage.setItem(storageKey, String(used));
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - startedAt.current) / 1000);
        setSeconds(s);
        if (s >= maxSec) rec.state === "recording" && rec.stop();
      }, 250);
    } catch {
      setError("Microphone access was blocked. Allow the microphone in your browser and try again.");
    }
  };

  const stop = () => {
    // Ask in the page (not with confirm(), which blurs the window during a live test).
    if (seconds < minSec && !earlyStop) return setEarlyStop(true);
    setEarlyStop(false);
    recRef.current?.state === "recording" && recRef.current.stop();
  };

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const attemptsLeft = maxAttempts - attempts;

  return (
    <div className="border border-gray-200 bg-white p-4 space-y-3 rounded-lg">
      <div className="flex items-center gap-3 flex-wrap">
        {state === "recording" ? (
          <Btn variant="danger" onClick={stop}>
            <Square size={14} /> Stop
          </Btn>
        ) : (
          <Btn variant="primary" onClick={start} disabled={disabled || state === "uploading" || attemptsLeft <= 0}>
            <Mic size={14} /> {attempts ? "Record again" : "Tap to record"}
          </Btn>
        )}
        <span className={`tabular-nums text-lg font-semibold ${state === "recording" ? "text-red-600" : "text-gray-700"}`}>
          {fmt(seconds)} <span className="text-xs text-gray-500">/ {fmt(maxSec)}</span>
        </span>
        {state === "recording" && <span className="h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse" />}
        <span className="text-2xs text-gray-500 ml-auto">
          {minSec ? `Speak for ${minSec}–${maxSec} seconds. ` : ""}
          {attemptsLeft > 0 ? `${attemptsLeft} recording${attemptsLeft === 1 ? "" : "s"} left` : "No recordings left"}
        </span>
      </div>
      {state === "recording" && (
        <div className="h-1.5 bg-gray-100 rounded-full">
          <div className="h-full bg-red-600 transition-all" style={{ width: `${Math.min(100, (seconds / maxSec) * 100)}%` }} />
        </div>
      )}
      {state === "recording" && earlyStop && (
        <div className="flex items-center gap-2 flex-wrap text-xs bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-lg">
          You have spoken for {seconds}s; the task asks for at least {minSec}s.
          <Btn onClick={() => setEarlyStop(false)}>Keep speaking</Btn>
          <Btn variant="danger" onClick={stop}>
            Stop anyway
          </Btn>
        </div>
      )}
      {state === "uploading" && (
        <p className="text-xs text-gray-600 flex items-center gap-2">
          <Spinner size={14} /> Saving your recording…
        </p>
      )}
      {state === "done" && value && (
        <div className="flex items-center gap-3">
          <CheckCircle size={16} className="text-emerald-600" />
          <span className="text-xs font-medium text-emerald-700">Recording saved</span>
          <audio src={value} controls className="h-8 flex-1" />
        </div>
      )}
      {state === "error" && (
        <div className="flex items-center gap-3 text-xs text-red-600">
          {error}
          {lastBlob.current && (
            <Btn onClick={() => doUpload(lastBlob.current!)}>
              <RotateCcw size={12} /> Retry upload
            </Btn>
          )}
        </div>
      )}
      {error && state !== "error" && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
