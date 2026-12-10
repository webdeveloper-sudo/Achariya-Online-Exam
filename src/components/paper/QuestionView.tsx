"use client";
import { useMemo } from "react";
import { ArrowDown, ArrowUp, CheckCircle2 } from "lucide-react";
import type { Question } from "@/lib/paper/schema";
import { countWords, shuffled } from "@/lib/paper/utils";
import AudioRecorder from "./AudioRecorder";
import { ZoomImage } from "./StimulusView";
import { cx, Select, TextArea } from "./ui";

export interface QuestionViewProps {
  q: Question;
  value?: string;
  onChange?: (v: string) => void;
  /** Show the answer key (author preview / review). */
  showKey?: boolean;
  disabled?: boolean;
  blockPaste?: boolean;
  uploadRecording?: (blob: Blob) => Promise<string>;
  storagePrefix?: string;
}

const noPaste = (on?: boolean) =>
  on
    ? {
        onPaste: (e: React.ClipboardEvent) => e.preventDefault(),
        onDrop: (e: React.DragEvent) => e.preventDefault(),
        onCopy: (e: React.ClipboardEvent) => e.preventDefault(),
        onCut: (e: React.ClipboardEvent) => e.preventDefault(),
        autoComplete: "off",
        spellCheck: false,
      }
    : {};

export default function QuestionView({ q, value = "", onChange, showKey, disabled, blockPaste, uploadRecording, storagePrefix }: QuestionViewProps) {
  const set = (v: string) => !disabled && onChange?.(v);
  const prompt = q.prompt || (q.gapRef ? `Choose the word for gap (${q.gapRef}).` : "");

  return (
    <div className="space-y-3">
      <div className="flex gap-3">
        <span className="font-medium text-brand-800 text-base min-w-8">{q.displayNo}</span>
        <div className="flex-1">
          <p className="text-base text-gray-900 leading-relaxed whitespace-pre-line">
            {prompt}
            <span className="ml-2 text-2xs font-medium text-gray-500 align-middle whitespace-nowrap">
              [{q.marks} mark{q.marks === 1 ? "" : "s"}
              {q.suggestedMinutes ? ` · about ${q.suggestedMinutes} min` : ""}]
            </span>
          </p>
          {q.bulletPoints?.filter(Boolean).length ? (
            <ul className="mt-1.5 text-sm text-gray-700 list-disc pl-5 space-y-0.5">
              {q.bulletPoints.filter(Boolean).map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          ) : null}
          {q.imageUrl && <ZoomImage src={q.imageUrl} alt="Question picture" className="mt-2 max-h-72 border border-gray-200" />}
        </div>
      </div>

      <div className="pl-11">
        <AnswerInput q={q} value={value} set={set} showKey={showKey} disabled={disabled} blockPaste={blockPaste} uploadRecording={uploadRecording} storagePrefix={storagePrefix} />
        {showKey && <AnswerKey q={q} />}
      </div>
    </div>
  );
}

function AnswerInput({
  q,
  value,
  set,
  showKey,
  disabled,
  blockPaste,
  uploadRecording,
  storagePrefix,
}: QuestionViewProps & { set: (v: string) => void; value: string }) {
  switch (q.type) {
    case "mcq_single":
    case "gap_fill_choice":
    case "multi_select": {
      const multi = q.type === "multi_select";
      const chosen = new Set(value.split(",").filter(Boolean));
      const key = new Set(q.answer.split(",").map((s) => s.trim()));
      return (
        <div className="space-y-1.5">
          {multi && <p className="text-2xs text-gray-500">Choose all that apply.</p>}
          {(q.options || []).map((o) => {
            const on = chosen.has(o.id);
            const right = showKey && key.has(o.id);
            return (
              <button
                key={o.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (!multi) return set(o.id);
                  const next = new Set(chosen);
                  on ? next.delete(o.id) : next.add(o.id);
                  set([...next].sort().join(","));
                }}
                className={cx(
                  "w-full text-left flex gap-3 items-start px-3 py-2 border text-sm transition-colors cursor-pointer disabled:cursor-default",
                  on ? "border-brand-600 bg-brand-50" : "border-gray-200 bg-white hover:border-gray-300",
                  right && "ring-2 ring-emerald-500",
                )}
              >
                <span className={cx("font-medium min-w-6", on ? "text-brand-600" : "text-brand-800")}>({o.id})</span>
                <span className="flex-1">
                  {o.text}
                  {o.imageUrl && <ZoomImage src={o.imageUrl} alt={o.text || o.id} className="mt-1 max-h-40" />}
                </span>
                {right && <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      );
    }

    case "mcq_image":
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {(q.options || []).map((o) => {
            const on = value === o.id;
            const right = showKey && q.answer === o.id;
            return (
              <button
                key={o.id}
                type="button"
                disabled={disabled}
                onClick={() => set(o.id)}
                className={cx(
                  "relative border-2 bg-white p-2 text-left cursor-pointer disabled:cursor-default",
                  on ? "border-brand-600" : "border-gray-200 hover:border-gray-300",
                  right && "ring-2 ring-emerald-500",
                )}
              >
                <span className={cx("absolute top-2 left-2 z-10 h-6 w-6 rounded-full flex items-center justify-center text-2xs font-medium", on ? "bg-brand-600 text-white" : "bg-white text-brand-800 border border-gray-300")}>
                  {o.id.toUpperCase()}
                </span>
                {o.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={o.imageUrl} alt={o.text || o.id} className="w-full h-32 object-contain" />
                ) : (
                  <div className="h-32 flex items-center justify-center text-2xs text-gray-500 bg-gray-50">{o.aiPrompt || "No picture"}</div>
                )}
                {o.text && <p className="text-center text-xs italic text-gray-600 mt-1">{o.text}</p>}
              </button>
            );
          })}
        </div>
      );

    case "true_false":
      return (
        <div className="flex gap-2">
          {["True", "False"].map((v) => (
            <button
              key={v}
              type="button"
              disabled={disabled}
              onClick={() => set(v)}
              className={cx(
                "px-5 py-2 border text-sm font-medium cursor-pointer",
                value === v ? "border-brand-600 bg-brand-50 text-brand-600" : "border-gray-200 bg-white",
                showKey && q.answer === v && "ring-2 ring-emerald-500",
              )}
            >
              {v}
            </button>
          ))}
        </div>
      );

    case "gap_fill_text":
    case "numeric":
      return (
        <input
          value={value}
          disabled={disabled}
          onChange={(e) => set(e.target.value)}
          inputMode={q.type === "numeric" ? "decimal" : "text"}
          placeholder={q.type === "numeric" ? "Type a number" : `Type the missing word${q.gapRef ? ` for gap (${q.gapRef})` : ""}`}
          className="w-full max-w-sm border-b-2 border-gray-300 focus:border-brand-600 bg-transparent px-1 py-1.5 text-base outline-none"
          {...noPaste(blockPaste)}
        />
      );

    case "short_answer":
    case "long_writing": {
      const words = countWords(value);
      const { min, max } = q.wordLimit || {};
      const outside = (min && words < min) || (max && words > max);
      return (
        <div>
          <TextArea
            value={value}
            disabled={disabled}
            onChange={(e) => set(e.target.value)}
            rows={q.type === "long_writing" ? 8 : 3}
            placeholder="Type your answer here."
            className="text-sm !text-base"
            {...noPaste(blockPaste)}
          />
          {q.type === "long_writing" && (
            <p className={cx("text-2xs mt-1 font-medium", outside ? "text-amber-700" : "text-gray-500")}>
              {words} word{words === 1 ? "" : "s"}
              {min || max ? ` · aim for ${min ?? 0}–${max ?? "∞"} words` : ""}
            </p>
          )}
        </div>
      );
    }

    case "speaking":
      if (!uploadRecording)
        return <p className="text-xs text-gray-500 italic">Candidates record their answer here ({q.durationSec?.min ?? 0}–{q.durationSec?.max ?? 90} seconds, {q.maxAttempts ?? 1} attempt).</p>;
      return (
        <AudioRecorder
          minSec={q.durationSec?.min}
          maxSec={q.durationSec?.max || 90}
          maxAttempts={q.maxAttempts || 1}
          value={value}
          onChange={set}
          upload={uploadRecording}
          storageKey={storagePrefix ? `${storagePrefix}:rec:${q.id}` : undefined}
          disabled={disabled}
        />
      );

    case "matching": {
      const pairs = Object.fromEntries(value.split(",").filter(Boolean).map((p) => p.split("-")));
      const update = (l: string, r: string) => {
        const next = { ...pairs, [l]: r };
        set(Object.entries(next).filter(([, v]) => v).map(([k, v]) => `${k}-${v}`).join(","));
      };
      return (
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            {(q.matchLeft || []).map((l) => (
              <div key={l.id} className="flex items-center gap-2 text-sm">
                <span className="font-medium w-5">{l.id}.</span>
                <span className="flex-1">{l.text}</span>
                <Select value={pairs[l.id] || ""} disabled={disabled} onChange={(e) => update(l.id, e.target.value)} className="!w-20">
                  <option value="">—</option>
                  {(q.options || []).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id}
                    </option>
                  ))}
                </Select>
              </div>
            ))}
          </div>
          <div className="space-y-2 text-sm bg-gray-50 p-3 border border-gray-200 rounded-lg">
            {(q.options || []).map((o) => (
              <p key={o.id}>
                <b>({o.id})</b> {o.text}
              </p>
            ))}
          </div>
        </div>
      );
    }

    case "ordering":
      // Stored in the correct order: mix them up in a preview without the answer key.
      return <OrderingInput q={disabled && !showKey && !value ? { ...q, orderItems: shuffled(q.orderItems || [], q.id) } : q} value={value} set={set} disabled={disabled} />;

    default:
      return null;
  }
}

function OrderingInput({ q, value, set, disabled }: { q: Question; value: string; set: (v: string) => void; disabled?: boolean }) {
  const items = q.orderItems || [];
  const order = useMemo(() => {
    const ids = value ? value.split(",") : items.map((i) => i.id);
    return ids.filter((id) => items.some((i) => i.id === id));
  }, [value, items]);
  const move = (i: number, d: number) => {
    const next = [...order];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    set(next.join(","));
  };
  return (
    <ol className="space-y-1.5">
      {order.map((id, i) => {
        const it = items.find((x) => x.id === id)!;
        return (
          <li key={id} className="flex items-center gap-2 border border-gray-200 bg-white px-3 py-2 text-sm rounded-lg">
            <span className="font-medium text-brand-600 w-5">{i + 1}.</span>
            <span className="flex-1">{it.text}</span>
            <button type="button" disabled={disabled || i === 0} onClick={() => move(i, -1)} className="p-1 disabled:opacity-30 cursor-pointer" aria-label="Move up">
              <ArrowUp size={14} />
            </button>
            <button type="button" disabled={disabled || i === order.length - 1} onClick={() => move(i, 1)} className="p-1 disabled:opacity-30 cursor-pointer" aria-label="Move down">
              <ArrowDown size={14} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function AnswerKey({ q }: { q: Question }) {
  const lines: string[] = [];
  if (q.type === "gap_fill_text" && q.answer) lines.push(`Answer: ${[q.answer, ...(q.acceptedAnswers || [])].join(" / ")}`);
  else if (q.type === "matching" || q.type === "ordering" || q.type === "numeric" || q.type === "short_answer") q.answer && lines.push(`Answer: ${q.answer}`);
  else if ((q.type === "long_writing" || q.type === "speaking") && q.answer) lines.push(`Marking notes: ${q.answer}`);
  if (q.rubric?.length) lines.push(`Rubric: ${q.rubric.map((r) => `${r.criterion} (${r.marks})`).join(" · ")}`);
  if (q.explanation) lines.push(`Why: ${q.explanation}`);
  if (!lines.length && !q.aiSuggested) return null;
  return (
    <div className="mt-2 text-xs bg-emerald-50/60 rounded-lg px-3 py-2 text-gray-700 space-y-0.5">
      {q.aiSuggested && <p className="font-medium text-amber-700">AI-suggested answer — confirm in the editor.</p>}
      {lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </div>
  );
}
