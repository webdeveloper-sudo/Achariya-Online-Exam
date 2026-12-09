"use client";
import type { Part, Question } from "@/lib/paper/schema";
import StimulusView from "./StimulusView";
import { cx } from "./ui";

/**
 * A passage / poem whose gaps are answered in place: each {{N}} in the text
 * becomes an input (write the word) or a drop-down (choose the word), so the
 * candidate always sees the gap in its sentence. Used by the exam player and
 * the paper preview for every part where `isGapPart(part)` is true.
 */
export default function GapPart({
  part,
  answers = {},
  setAnswer,
  showKey,
  disabled,
  blockPaste,
  audioKey,
  preview,
}: {
  part: Part;
  answers?: Record<string, string>;
  setAnswer?: (id: string, value: string) => void;
  showKey?: boolean;
  disabled?: boolean;
  blockPaste?: boolean;
  audioKey?: string;
  preview?: boolean;
}) {
  const byRef = new Map(part.questions.map((q) => [q.gapRef!, q]));
  const answered = part.questions.filter((q) => String(answers[q.id] ?? "").trim()).length;
  const marks = [...new Set(part.questions.map((q) => q.marks))];

  return (
    <div className="space-y-2">
      {part.stimulus && (
        <StimulusView
          stimulus={part.stimulus}
          audioKey={audioKey}
          preview={preview}
          renderGap={(ref) => {
            const q = byRef.get(ref);
            return q ? (
              <GapInput q={q} value={answers[q.id] || ""} onChange={(v) => setAnswer?.(q.id, v)} showKey={showKey} disabled={disabled} blockPaste={blockPaste} />
            ) : (
              <span className="font-bold text-[#a07a1f]">({ref}) ______</span>
            );
          }}
        />
      )}
      <p className="text-[11px] text-gray-500 flex flex-wrap gap-x-4">
        <span>
          {part.questions.length} gap{part.questions.length === 1 ? "" : "s"}
          {marks.length === 1 ? ` · ${marks[0]} mark${marks[0] === 1 ? "" : "s"} each` : ""}
        </span>
        {!showKey && setAnswer && (
          <span className={answered === part.questions.length ? "text-emerald-700 font-bold" : ""}>
            {answered} of {part.questions.length} filled
          </span>
        )}
      </p>
    </div>
  );
}

function GapInput({
  q,
  value,
  onChange,
  showKey,
  disabled,
  blockPaste,
}: {
  q: Question;
  value: string;
  onChange: (v: string) => void;
  showKey?: boolean;
  disabled?: boolean;
  blockPaste?: boolean;
}) {
  const label = `Gap ${q.gapRef}`;
  const badge = <span className="font-bold text-[#a07a1f] text-[13px] mr-1 font-sans">({q.displayNo.replace(/^Q|[()]/gi, "").trim() || q.gapRef})</span>;

  if (showKey) {
    const key = q.type === "gap_fill_choice" ? q.options?.find((o) => o.id === q.answer)?.text : [q.answer, ...(q.acceptedAnswers || [])].filter(Boolean).join(" / ");
    return (
      <span className="whitespace-nowrap">
        {badge}
        <span className={cx("px-1.5 border-b-2 font-sans text-sm", key ? "border-emerald-500 text-emerald-800 bg-emerald-50" : "border-red-300 text-red-500 bg-red-50")}>
          {key || "no answer"}
        </span>
      </span>
    );
  }

  if (q.type === "gap_fill_choice") {
    return (
      <span className="whitespace-nowrap">
        {badge}
        <select
          aria-label={label}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={cx(
            "font-sans text-sm border-b-2 bg-white px-1 py-0.5 outline-none cursor-pointer disabled:cursor-default",
            value ? "border-[#20407D] text-[#20407D] font-bold" : "border-gray-400 text-gray-500",
          )}
        >
          <option value="">— choose —</option>
          {(q.options || []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.text}
            </option>
          ))}
        </select>
      </span>
    );
  }

  const block = blockPaste
    ? {
        onPaste: (e: React.ClipboardEvent) => e.preventDefault(),
        onDrop: (e: React.DragEvent) => e.preventDefault(),
        onCopy: (e: React.ClipboardEvent) => e.preventDefault(),
      }
    : {};
  return (
    <span className="whitespace-nowrap">
      {badge}
      <input
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        size={Math.max(10, value.length + 2)}
        className={cx(
          "font-sans text-sm border-b-2 bg-white/70 px-1 py-0.5 outline-none focus:border-[#20407D] focus:bg-white",
          value ? "border-[#20407D] text-[#20407D] font-bold" : "border-gray-400",
        )}
        {...block}
      />
    </span>
  );
}
