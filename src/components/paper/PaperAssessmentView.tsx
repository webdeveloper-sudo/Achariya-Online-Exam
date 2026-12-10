"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Eye, Pencil, Play, Printer, Save, Trash2, Undo2 } from "lucide-react";
import { ShareButton, ShareDialog, SharingBadge } from "@/components/CampusFields";
import ExportPdfButton from "@/components/ExportPdfButton";
import { Spinner } from "@/components/Loader";
import type { Sharing } from "@/lib/sharing";
import type { Panel } from "@/lib/paper/panels";
import { parsePaper, type Paper } from "@/lib/paper/schema";
import { paperApi } from "@/lib/paper/client";
import { allQuestions, checkPaper, paperMarks } from "@/lib/paper/utils";
import PaperEditor from "./PaperEditor";
import PaperPreview from "./PaperPreview";
import { Badge, Btn, Card, ConfirmDialog, cx } from "./ui";

const SESSION_PATH: Record<Panel, (id: string) => string> = {
  teacher: (id) => `/teacher/live-sessions/${id}`,
  recruitment: (id) => `/recruitment/sessions/${id}`,
  director: (id) => `/director/sessions/${id}`,
};

/**
 * View / edit screen for an assessment made with the Paper Builder, used by
 * the assessment detail page of every panel. Opens on the paper preview; the
 * owner can switch to the Paper Builder editor and save in place.
 */
export default function PaperAssessmentView({
  panel,
  assessment,
  isOwner,
  backHref,
  hosting,
  onHost,
  onDelete,
  onSaved,
  sessions = [],
  badges,
}: {
  panel: Panel;
  assessment: any;
  isOwner: boolean;
  backHref: string;
  hosting?: boolean;
  onHost: () => void;
  onDelete?: () => void;
  /** the saved paper, and the changed fields of the assessment row */
  onSaved?: (paper: Paper, updated: any) => void;
  sessions?: any[];
  badges?: ReactNode;
}) {
  const saved = useMemo(() => parsePaper(assessment.paper), [assessment.paper]);
  const [paper, setPaper] = useState<Paper>(saved);
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  const [showKey, setShowKey] = useState(true);
  const [saveOpen, setSaveOpen] = useState(false);
  const [err, setErr] = useState("");
  const [savedNote, setSavedNote] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);

  // Open straight in the editor with ?edit=1 (e.g. from an "Edit" link).
  useEffect(() => {
    if (isOwner && new URLSearchParams(window.location.search).get("edit")) setMode("edit");
  }, [isOwner]);

  const dirty = useMemo(() => JSON.stringify(paper) !== JSON.stringify(saved), [paper, saved]);
  const issues = useMemo(() => checkPaper(paper), [paper]);
  const errors = issues.filter((i) => i.level === "error");
  const unconfirmed = allQuestions(paper).filter((r) => r.question.aiSuggested).length;

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const askSave = () => {
    setErr("");
    if (errors.length) return setErr(`Fix ${errors.length} problem${errors.length === 1 ? "" : "s"} listed above before saving.`);
    setSaveOpen(true);
  };
  const save = async (sharing: Sharing) => {
    const d = await paperApi(panel, `assessments/${assessment.id}`, { meta: { title: paper.title, durationMin: paper.durationMin, ...sharing }, paper }, "PUT");
    setSaveOpen(false);
    onSaved?.(paper, d.assessment);
    setSavedNote(true);
    setTimeout(() => setSavedNote(false), 2500);
  };

  const questions = allQuestions(paper).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5 print:p-0">
      {saveOpen && <ShareDialog panel={panel} assessment={assessment} onClose={() => setSaveOpen(false)} onConfirm={save} />}
      <ConfirmDialog
        open={askDiscard}
        title="Discard your changes?"
        message="The paper goes back to the last saved version."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onCancel={() => setAskDiscard(false)}
        onConfirm={() => {
          setAskDiscard(false);
          setPaper(saved);
          setErr("");
        }}
      />

      {/* Header */}
      <div className="flex items-start gap-3 flex-wrap border-b border-gray-200 pb-4 print:hidden">
        <Link href={backHref} className="p-2.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-600 rounded-lg" aria-label="Back">
          <ArrowLeft size={16} />
        </Link>
        <div className="flex-1 min-w-[220px]">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-semibold text-gray-900">{paper.title}</h1>
            <Badge tone="amber">Paper Builder</Badge>
            {badges}
            <SharingBadge panel={panel} assessment={assessment} />
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {paper.sections.length} sections · {questions} questions · {paperMarks(paper)} marks · {paper.durationMin} min
            {assessment.generatedBy || assessment.createdByTeacherName ? ` · by ${assessment.generatedBy || assessment.createdByTeacherName}` : ""}
            {assessment.createdAt ? ` · ${new Date(assessment.createdAt).toLocaleDateString()}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex border border-gray-200">
            <button type="button" onClick={() => setMode("preview")} className={cx("px-3 py-2 text-xs font-medium flex items-center gap-1 cursor-pointer", mode === "preview" ? "bg-brand-600 text-white" : "bg-white")}>
              <Eye size={12} /> Preview
            </button>
            {isOwner && (
              <button type="button" onClick={() => setMode("edit")} className={cx("px-3 py-2 text-xs font-medium flex items-center gap-1 cursor-pointer", mode === "edit" ? "bg-brand-600 text-white" : "bg-white")}>
                <Pencil size={12} /> Edit
              </button>
            )}
          </div>
          {dirty ? (
            <>
              <Btn onClick={() => setAskDiscard(true)}>
                <Undo2 size={14} /> Discard
              </Btn>
              <Btn variant="primary" onClick={askSave}>
                <Save size={14} /> Save changes
              </Btn>
            </>
          ) : (
            <>
              <Btn variant="primary" onClick={onHost} disabled={hosting}>
                {hosting ? <Spinner size={14} /> : <Play size={14} />} Host live room
              </Btn>
              <Btn onClick={() => (setMode("preview"), setTimeout(() => window.print(), 50))}>
                <Printer size={14} /> Print
              </Btn>
              <ExportPdfButton assessment={assessment} />
              {isOwner && <ShareButton panel={panel} assessment={assessment} onSaved={(a) => onSaved?.(saved, a)} />}
              {isOwner && onDelete && (
                <Btn variant="danger" onClick={onDelete}>
                  <Trash2 size={14} /> Delete
                </Btn>
              )}
            </>
          )}
        </div>
      </div>

      {savedNote && <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 print:hidden rounded-lg">Changes saved.</p>}
      {err && <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 px-3 py-2 print:hidden rounded-lg">{err}</p>}

      {mode === "edit" && issues.length > 0 && (
        <Card className={cx("p-3 print:hidden", errors.length ? "!border-red-200 !bg-red-50" : "!border-amber-200 !bg-amber-50")}>
          <div className="flex items-center gap-2 flex-wrap">
            <AlertTriangle size={14} className={errors.length ? "text-red-600" : "text-amber-600"} />
            <span className="text-xs font-medium">
              {errors.length ? `${errors.length} thing${errors.length === 1 ? "" : "s"} to fix before saving` : "Looks good — a few suggestions"}
            </span>
            {unconfirmed > 0 && <Badge tone="amber">{unconfirmed} AI answers to check</Badge>}
          </div>
          <ul className="mt-2 text-2xs text-gray-600 max-h-28 overflow-auto space-y-0.5 pl-6 list-disc">
            {issues.slice(0, 30).map((i, k) => (
              <li key={k} className={i.level === "error" ? "text-red-600" : ""}>
                {i.message}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {mode === "edit" && isOwner ? (
        <PaperEditor paper={paper} onChange={setPaper} panel={panel} />
      ) : (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs justify-end print:hidden">
            <input type="checkbox" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} /> Show answer key
          </label>
          <PaperPreview paper={paper} showKey={showKey} />
        </div>
      )}

      {/* Conducted sessions */}
      {sessions.length > 0 && (
        <Card className="p-4 space-y-3 print:hidden">
          <h3 className="text-sm font-semibold text-gray-900">Sessions conducted ({sessions.length})</h3>
          <div className="divide-y divide-gray-200">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center gap-3 py-2 text-xs flex-wrap">
                <Badge tone={s.status === "COMPLETED" ? "green" : s.status === "ACTIVE" ? "blue" : "gray"}><span className="status-text">{s.status}</span></Badge>
                <span className="text-gray-600">{new Date(s.createdAt).toLocaleString()}</span>
                <span className="text-gray-500">{s.stats?.participantCount ?? s.participantCount ?? 0} joined</span>
                <div className="flex-1" />
                {s.status !== "COMPLETED" ? (
                  <Link href={`/live/${panel === "teacher" ? "" : `${panel}/`}${s.token}/host`} className="font-medium text-brand-600 hover:underline">
                    Open room
                  </Link>
                ) : (
                  <Link href={SESSION_PATH[panel](s.id)} className="font-medium text-brand-600 hover:underline">
                    View results
                  </Link>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
