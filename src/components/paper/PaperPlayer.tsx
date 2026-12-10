"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Flag, Mic } from "lucide-react";
import { allowPermissionPrompt } from "@/lib/paper/client";
import type { Paper, Part, Question, Section } from "@/lib/paper/schema";
import { isGapPart, partMarks } from "@/lib/paper/utils";
import GapPart from "./GapPart";
import { Instructions, PartHeading, SectionTitle } from "./PaperPreview";
import QuestionView from "./QuestionView";
import StimulusView from "./StimulusView";
import { Btn, ConfirmDialog, cx } from "./ui";

/**
 * Candidate view of a structured paper inside a live session.
 *
 * - rules.perSectionTimer: each section is timed from when the candidate opens
 *   it and closes automatically; sections are taken in order.
 * - rules.oneWay: questions come one screen at a time with no going back.
 * - "answer N of M" parts are shown on one screen where the candidate picks.
 *
 * Progress (current section/screen, section start times) is kept in
 * localStorage so a refresh resumes in the same place.
 */
export interface PaperPlayerProps {
  paper: Paper;
  answers: Record<string, string>;
  setAnswer: (id: string, value: string) => void;
  storagePrefix: string;
  uploadRecording: (blob: Blob) => Promise<string>;
  onFinish: () => void;
  disabled?: boolean;
}

interface Screen {
  part: Part;
  partIndex: number;
  questions: Question[]; // one question, or the whole part (choose / not one-way)
}

interface Progress {
  started: boolean;
  section: number;
  screen: number;
  sectionStartedAt: Record<string, number>;
  closed: string[]; // sections finished / timed out
}

function screensFor(section: Section, oneWay: boolean): Screen[] {
  const out: Screen[] = [];
  section.parts.forEach((part, partIndex) => {
    // Gap parts stay on one screen so every gap is answered inside its text.
    if (!oneWay || part.choose || isGapPart(part)) out.push({ part, partIndex, questions: part.questions });
    else part.questions.forEach((q) => out.push({ part, partIndex, questions: [q] }));
  });
  return out;
}

export default function PaperPlayer({ paper, answers, setAnswer, storagePrefix, uploadRecording, onFinish, disabled }: PaperPlayerProps) {
  const { oneWay, perSectionTimer, blockPaste } = paper.rules;
  const key = `${storagePrefix}:progress`;
  const [p, setP] = useState<Progress>({ started: false, section: 0, screen: 0, sectionStartedAt: {}, closed: [] });
  const [now, setNow] = useState(Date.now());
  const [loaded, setLoaded] = useState(false);
  const [mic, setMic] = useState<"" | "ok" | "blocked">("");
  const [ask, setAsk] = useState<{ title: string; message: string; confirmLabel: string } | null>(null);
  const hasSpeaking = useMemo(() => paper.sections.some((s) => s.parts.some((x) => x.questions.some((q) => q.type === "speaking"))), [paper]);

  // The live page asks for the microphone when the candidate joins; if it was
  // granted there, don't ask again here.
  useEffect(() => {
    if (!hasSpeaking || !navigator.permissions?.query) return;
    navigator.permissions
      .query({ name: "microphone" as PermissionName })
      .then((s) => s.state === "granted" && setMic("ok"))
      .catch(() => {});
  }, [hasSpeaking]);
  const hasAudio = useMemo(() => paper.sections.some((s) => s.parts.some((x) => x.stimulus?.kind === "audio")), [paper]);

  const checkMic = async () => {
    try {
      allowPermissionPrompt();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      allowPermissionPrompt(1500);
      setMic("ok");
    } catch {
      setMic("blocked");
    }
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setP(JSON.parse(raw));
    } catch {}
    setLoaded(true);
  }, [key]);

  const save = useCallback(
    (next: Progress) => {
      setP(next);
      localStorage.setItem(key, JSON.stringify(next));
    },
    [key],
  );

  const section = paper.sections[p.section];
  const screens = useMemo(() => (section ? screensFor(section, oneWay) : []), [section, oneWay]);
  const screen = screens[Math.min(p.screen, screens.length - 1)];

  // Section clock
  const startedAt = section ? p.sectionStartedAt[section.id] : undefined;
  const sectionLimit = perSectionTimer && section?.durationMin ? section.durationMin * 60 : 0;
  const sectionLeft = sectionLimit && startedAt ? Math.max(0, Math.round(sectionLimit - (now - startedAt) / 1000)) : null;

  useEffect(() => {
    if (!sectionLimit) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sectionLimit]);

  const enterSection = useCallback(
    (index: number, base: Progress) => {
      const s = paper.sections[index];
      if (!s) {
        save({ ...base, section: paper.sections.length });
        onFinish();
        return;
      }
      save({ ...base, started: true, section: index, screen: 0, sectionStartedAt: { ...base.sectionStartedAt, [s.id]: base.sectionStartedAt[s.id] || Date.now() } });
    },
    [paper.sections, save, onFinish],
  );

  const closeSection = useCallback(() => {
    if (!section) return;
    enterSection(p.section + 1, { ...p, closed: [...new Set([...p.closed, section.id])] });
  }, [section, p, enterSection]);

  // Auto-close a section when its time runs out
  useEffect(() => {
    if (sectionLeft === 0 && !disabled) closeSection();
  }, [sectionLeft, disabled, closeSection]);

  if (!loaded) return null;

  // ── Start screen ──
  if (!p.started) {
    return (
      <div className="bg-white border border-gray-200 shadow-sm p-6 sm:p-8 space-y-6 rounded-xl">
        <div>
          <h2 className="text-2xl font-semibold text-brand-800">{paper.title}</h2>
          <p className="text-sm text-gray-500 mt-1">
            {paper.durationMin} minutes · {paper.sections.reduce((t, s) => t + s.parts.reduce((u, x) => u + partMarks(x), 0), 0)} marks
          </p>
        </div>
        <table className="w-full text-sm border border-gray-200">
          <tbody>
            {paper.sections.map((s) => (
              <tr key={s.id} className="border-t border-gray-200 odd:bg-gray-50">
                <td className="px-3 py-2 font-medium text-brand-800 w-10">{s.code}</td>
                <td className="px-3 py-2">{s.title}</td>
                <td className="px-3 py-2 text-gray-500">{s.parts.map((x) => x.title).join(" · ")}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{s.durationMin ? `${s.durationMin} min` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {paper.instructions.length > 0 && <Instructions items={paper.instructions} />}
        {(hasSpeaking || hasAudio) && (
          <div className="border border-gray-200 bg-gray-50 p-4 space-y-2 text-sm rounded-lg">
            {hasAudio && <p>🎧 This test has a listening section — use earphones.</p>}
            {hasSpeaking && (
              <div className="flex items-center gap-3 flex-wrap">
                <span>🎙️ This test has a speaking task. Allow the microphone before you start.</span>
                <Btn onClick={checkMic} variant={mic === "ok" ? "success" : "secondary"}>
                  <Mic size={14} /> {mic === "ok" ? "Microphone ready" : "Allow microphone"}
                </Btn>
                {mic === "blocked" && <span className="text-xs text-red-600">Microphone blocked — allow it in the browser address bar, then try again.</span>}
              </div>
            )}
          </div>
        )}
        <Btn variant="primary" className="w-full !py-3 !text-sm" onClick={() => enterSection(0, p)} disabled={disabled || (hasSpeaking && mic !== "ok")}>
          Start section {paper.sections[0]?.code} <ArrowRight size={16} />
        </Btn>
      </div>
    );
  }

  // ── Finished ──
  if (!section) {
    return (
      <div className="bg-white border border-gray-200 p-8 text-center space-y-3 rounded-xl">
        <CheckCircle2 className="mx-auto text-emerald-600" size={36} />
        <p className="font-medium">All sections are finished.</p>
        <p className="text-xs text-gray-500">Your answers are being submitted.</p>
      </div>
    );
  }

  const last = p.screen >= screens.length - 1;
  const lastSection = p.section >= paper.sections.length - 1;
  const canGoBack = !oneWay && p.screen > 0;
  const freeSectionNav = !perSectionTimer && !oneWay;

  const next = () => {
    if (!last) return save({ ...p, screen: p.screen + 1 });
    const unanswered = section.parts.flatMap((x) => (x.choose ? [] : x.questions)).filter((q) => !String(answers[q.id] ?? "").trim()).length;
    // In-page confirmation: a browser confirm() blurs the window and counts as a tab switch.
    setAsk({
      title: lastSection ? "Submit the test?" : `Finish section ${section.code}?`,
      message: lastSection
        ? `${unanswered ? `${unanswered} question(s) in this section are unanswered. ` : ""}Your answers will be submitted.`
        : `${unanswered ? `${unanswered} question(s) are unanswered. ` : ""}You cannot come back to section ${section.code}.`,
      confirmLabel: lastSection ? "Submit test" : `Finish section ${section.code}`,
    });
  };

  return (
    <div className="space-y-4 pb-20">
      <ConfirmDialog
        open={!!ask}
        title={ask?.title || ""}
        message={ask?.message}
        confirmLabel={ask?.confirmLabel}
        cancelLabel="Keep working"
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          setAsk(null);
          closeSection();
        }}
      />
      {/* Section bar */}
      <div className="flex items-center gap-2 flex-wrap">
        {paper.sections.map((s, i) => (
          <button
            key={s.id}
            type="button"
            disabled={!freeSectionNav || disabled}
            onClick={() => freeSectionNav && enterSection(i, p)}
            className={cx(
              "px-3 py-1.5 text-2xs font-medium border",
              i === p.section ? "bg-brand-800 text-white border-brand-800" : p.closed.includes(s.id) ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-white text-gray-500 border-gray-200",
              freeSectionNav && "cursor-pointer hover:border-brand-800",
            )}
          >
            {s.code} · {s.title}
          </button>
        ))}
        <div className="flex-1" />
        {sectionLeft !== null && (
          <span className={cx("flex items-center gap-1.5 px-3 py-1.5 text-xs tabular-nums font-medium border rounded-lg", sectionLeft < 60 ? "bg-red-50 text-red-600 border-red-200" : "bg-white text-brand-600 border-gray-200")}>
            <Clock size={13} /> Section {Math.floor(sectionLeft / 60)}:{String(sectionLeft % 60).padStart(2, "0")}
          </span>
        )}
      </div>

      <div className="bg-white border border-gray-200 shadow-sm p-5 sm:p-8 space-y-6 rounded-xl">
        {p.screen === 0 && <SectionTitle section={section} />}
        {p.screen === 0 && section.instructions && <p className="italic text-gray-600">{section.instructions}</p>}

        {(oneWay ? [screen] : screens).map((sc) =>
          sc ? (
            <div key={`${sc.part.id}-${sc.questions[0]?.id}`} className="space-y-5">
              <PartHeading part={sc.part} />
              {isGapPart(sc.part) ? (
                <GapPart part={sc.part} answers={answers} setAnswer={setAnswer} disabled={disabled} blockPaste={blockPaste} audioKey={`${storagePrefix}:audio:${sc.part.id}`} />
              ) : (
                sc.part.stimulus && <StimulusView stimulus={sc.part.stimulus} audioKey={`${storagePrefix}:audio:${sc.part.id}`} />
              )}
              {isGapPart(sc.part) ? null : sc.part.choose ? (
                <ChooseBlock part={sc.part} answers={answers} setAnswer={setAnswer} disabled={disabled} blockPaste={blockPaste} uploadRecording={uploadRecording} storagePrefix={storagePrefix} />
              ) : (
                sc.questions.map((q) => (
                  <QuestionView
                    key={q.id}
                    q={q}
                    value={answers[q.id] || ""}
                    onChange={(v) => setAnswer(q.id, v)}
                    disabled={disabled}
                    blockPaste={blockPaste}
                    uploadRecording={uploadRecording}
                    storagePrefix={storagePrefix}
                  />
                ))
              )}
            </div>
          ) : null,
        )}
      </div>

      <div className="flex items-center gap-3">
        {canGoBack && (
          <Btn onClick={() => save({ ...p, screen: p.screen - 1 })}>
            <ArrowLeft size={14} /> Back
          </Btn>
        )}
        {oneWay && (
          <span className="text-2xs text-gray-500">
            {p.screen + 1} of {screens.length} in section {section.code}
          </span>
        )}
        <div className="flex-1" />
        <Btn variant={last ? "success" : "primary"} onClick={next} disabled={disabled} className="!px-5 !py-2.5">
          {last ? (
            <>
              <Flag size={14} /> {lastSection ? "Finish & submit test" : `Finish section ${section.code}`}
            </>
          ) : (
            <>
              Next <ArrowRight size={14} />
            </>
          )}
        </Btn>
      </div>
    </div>
  );
}

/** "Answer N of M" — e.g. choose one speaking topic, then record. */
function ChooseBlock({
  part,
  answers,
  setAnswer,
  disabled,
  blockPaste,
  uploadRecording,
  storagePrefix,
}: {
  part: Part;
  answers: Record<string, string>;
  setAnswer: (id: string, v: string) => void;
  disabled?: boolean;
  blockPaste?: boolean;
  uploadRecording: (blob: Blob) => Promise<string>;
  storagePrefix: string;
}) {
  const pick = part.choose!.pick;
  const chosenKey = `${storagePrefix}:chosen:${part.id}`;
  const [chosen, setChosen] = useState<string[]>([]);
  useEffect(() => {
    const answered = part.questions.filter((q) => String(answers[q.id] ?? "").trim()).map((q) => q.id);
    try {
      const saved: string[] = JSON.parse(localStorage.getItem(chosenKey) || "[]");
      setChosen([...new Set([...answered, ...saved])].slice(0, pick));
    } catch {
      setChosen(answered.slice(0, pick));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenKey]);

  const toggle = (id: string) => {
    if (disabled) return;
    // A topic that already has an answer cannot be swapped out.
    if (chosen.includes(id)) {
      if (String(answers[id] ?? "").trim()) return;
      const next = chosen.filter((x) => x !== id);
      setChosen(next);
      localStorage.setItem(chosenKey, JSON.stringify(next));
    } else if (chosen.length < pick) {
      const next = [...chosen, id];
      setChosen(next);
      localStorage.setItem(chosenKey, JSON.stringify(next));
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs font-medium text-brand-600">
        Choose {pick} topic{pick === 1 ? "" : "s"} ({chosen.length}/{pick} chosen)
      </p>
      {part.questions.map((q, i) => {
        const on = chosen.includes(q.id);
        return (
          <div key={q.id} className={cx("border rounded-lg overflow-hidden", on ? "border-brand-600" : "border-gray-200")}>
            <button type="button" onClick={() => toggle(q.id)} disabled={disabled || (!on && chosen.length >= pick)} className="w-full flex text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60">
              <span className={cx("w-12 shrink-0 flex items-center justify-center text-xl font-semibold", on ? "bg-brand-600 text-white" : "bg-gray-200 text-gray-700")}>{q.displayNo || i + 1}</span>
              <span className="flex-1 bg-gray-50 px-4 py-3">
                <span className="block font-medium text-brand-800">{q.prompt}</span>
                {q.bulletPoints?.filter(Boolean).length ? <span className="block text-sm text-gray-700 mt-0.5">{q.bulletPoints.filter(Boolean).join(" · ")}</span> : null}
              </span>
            </button>
            {on && (
              <div className="p-4">
                <QuestionView
                  q={{ ...q, prompt: "", bulletPoints: [] }}
                  value={answers[q.id] || ""}
                  onChange={(v) => setAnswer(q.id, v)}
                  disabled={disabled}
                  blockPaste={blockPaste}
                  uploadRecording={uploadRecording}
                  storagePrefix={storagePrefix}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
