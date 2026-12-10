"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, BookmarkPlus, Eye, FilePlus2, FileUp, Pencil, Save, Sparkles, X } from "lucide-react";
import { Spinner } from "@/components/Loader";
import { useToast } from "@/components/Toast";
import { SharingField } from "@/components/CampusFields";
import ExportPdfButton from "@/components/ExportPdfButton";
import { NO_SHARING, sharingError, sharingOf, type Sharing } from "@/lib/sharing";
import { PANEL_CONFIG, type Panel } from "@/lib/paper/panels";
import { parsePaper, type Paper } from "@/lib/paper/schema";
import { paperApi, type PdfDoc } from "@/lib/paper/client";
import { allQuestions, checkPaper, newPaper, paperMarks } from "@/lib/paper/utils";
import BlueprintBuilder from "./BlueprintBuilder";
import PaperEditor from "./PaperEditor";
import PaperPreview from "./PaperPreview";
import PdfImport, { SnipModal } from "./PdfImport";
import { Badge, Btn, Card, cx, Input, Label, Select } from "./ui";

type Stage = "choose" | "ai" | "pdf" | "edit";

/**
 * Two-mode assessment creator (AI generation or PDF import) shared by the
 * teacher, recruitment and director panels.
 */
export default function PaperBuilder({
  panel,
  audience,
  onAudienceLoaded,
}: {
  panel: Panel;
  /** director only: who the paper is for (the Teachers / Students tab) */
  audience?: "teachers" | "students";
  onAudienceLoaded?: (a: "teachers" | "students") => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const cfg = PANEL_CONFIG[panel];
  const draftKey = `paperDraft:${panel}`;

  const [stage, setStage] = useState<Stage>("choose");
  const [paper, setPaper] = useState<Paper | null>(null);
  const [source, setSource] = useState<"ai" | "pdf">("ai");
  const [editId, setEditId] = useState<string | null>(null);
  const [sharing, setSharing] = useState<Sharing>();
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [showKey, setShowKey] = useState(true);
  const [pdfDoc, setPdfDoc] = useState<PdfDoc | null>(null);
  const [snip, setSnip] = useState<((url: string) => void) | null>(null);
  const [draft, setDraft] = useState<{ paper: Paper; source: "ai" | "pdf"; editId?: string | null; savedAt: number } | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // Auth guard + load ?id= for editing + offer to resume a draft
  useEffect(() => {
    if (!localStorage.getItem(cfg.tokenKey)) {
      router.push("/admin");
      return;
    }
    const id = new URLSearchParams(window.location.search).get("id");
    if (id) {
      setLoading(true);
      paperApi<{ assessment: any }>(panel, `assessments/${id}`)
        .then(({ assessment }) => {
          if (!assessment.paper) throw new Error("This assessment was made with the old generator and cannot be opened here.");
          setPaper(parsePaper(assessment.paper));
          setSource(assessment.source === "pdf" ? "pdf" : "ai");
          setEditId(id);
          setSharing(sharingOf(assessment));
          setStage("edit");
          if (panel === "director") onAudienceLoaded?.(assessment.audience === "students" ? "students" : "teachers");
        })
        .catch((e) => toast.error(e.message))
        .finally(() => setLoading(false));
      return;
    }
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const d = JSON.parse(raw);
        setDraft({ ...d, paper: parsePaper(d.paper) });
      }
    } catch {
      localStorage.removeItem(draftKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel]);

  // Autosave the paper being edited
  useEffect(() => {
    if (stage !== "edit" || !paper) return;
    const t = setTimeout(() => localStorage.setItem(draftKey, JSON.stringify({ paper, source, editId, savedAt: Date.now() })), 600);
    return () => clearTimeout(t);
  }, [paper, stage, source, editId, draftKey]);

  const issues = useMemo(() => (paper ? checkPaper(paper) : []), [paper]);
  const errors = issues.filter((i) => i.level === "error");
  const unconfirmed = paper ? allQuestions(paper).filter((r) => r.question.aiSuggested).length : 0;

  const openEditor = (p: Paper, src: "ai" | "pdf") => {
    setPaper(p);
    setSource(src);
    setStage("edit");
    setView("edit");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const discard = () => {
    if (!confirm("Discard this paper and start again?")) return;
    localStorage.removeItem(draftKey);
    setPaper(null);
    setEditId(null);
    setSharing(undefined);
    setPdfDoc(null);
    setStage("choose");
  };

  const confirmAllAnswers = () => {
    if (!paper || !confirm(`Mark all ${unconfirmed} AI-suggested answers as checked? Only do this if you have reviewed them in the preview.`)) return;
    const next: Paper = JSON.parse(JSON.stringify(paper));
    allQuestions(next).forEach((r) => (r.question.aiSuggested = false));
    setPaper(next);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32 text-gray-500 gap-2">
        <Spinner size={24} /> Loading assessment…
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3 flex-wrap">
        {stage !== "choose" && (
          <Btn variant="ghost" onClick={() => (stage === "edit" ? discard() : setStage("choose"))}>
            <ArrowLeft size={14} />
          </Btn>
        )}
        <div className="flex-1">
          <h1 className="text-xl font-semibold text-gray-900">Assessment Paper Builder</h1>
          <p className="text-xs text-gray-500">
            {stage === "choose" && "Generate a full paper with AI, or import a prepared question paper."}
            {stage === "ai" && "Design the structure, then let AI write each section."}
            {stage === "pdf" && "Read a prepared question paper into an editable paper."}
            {stage === "edit" && paper && (
              <>
                {paper.sections.length} sections · {allQuestions(paper).length} questions · {paperMarks(paper)} marks · {paper.durationMin} min
                {editId && " · editing a saved assessment"}
              </>
            )}
          </p>
        </div>
        {stage === "edit" && paper && (
          <>
            <div className="flex border border-gray-200">
              <button type="button" onClick={() => setView("edit")} className={cx("px-3 py-2 text-xs font-medium flex items-center gap-1 cursor-pointer", view === "edit" ? "bg-brand-600 text-white" : "bg-white")}>
                <Pencil size={12} /> Edit
              </button>
              <button type="button" onClick={() => setView("preview")} className={cx("px-3 py-2 text-xs font-medium flex items-center gap-1 cursor-pointer", view === "preview" ? "bg-brand-600 text-white" : "bg-white")}>
                <Eye size={12} /> Preview
              </button>
            </div>
            <ExportPdfButton assessment={{ title: paper.title, paper }} />
            <Btn onClick={() => setTemplateOpen(true)}>
              <BookmarkPlus size={14} /> Save as template
            </Btn>
            <Btn variant="primary" onClick={() => setSaveOpen(true)}>
              <Save size={14} /> {editId ? "Save changes" : "Save assessment"}
            </Btn>
          </>
        )}
      </div>

      {/* Stage: choose */}
      {stage === "choose" && (
        <>
          {draft && (
            <Card className="p-4 flex items-center gap-3 !border-amber-200 !bg-amber-50">
              <div className="flex-1 text-sm">
                <b>Unsaved paper:</b> {draft.paper.title} <span className="text-xs text-gray-500">· {new Date(draft.savedAt).toLocaleString()}</span>
              </div>
              <Btn
                variant="primary"
                onClick={() => {
                  setEditId(draft.editId || null);
                  if (draft.editId)
                    paperApi<{ assessment: any }>(panel, `assessments/${draft.editId}`)
                      .then(({ assessment }) => setSharing(sharingOf(assessment)))
                      .catch(() => {});
                  openEditor(draft.paper, draft.source);
                }}
              >
                Continue editing
              </Btn>
              <Btn variant="ghost" onClick={() => (localStorage.removeItem(draftKey), setDraft(null))}>
                <X size={14} />
              </Btn>
            </Card>
          )}
          <div className="grid md:grid-cols-3 gap-4">
            <ModeCard
              icon={<Sparkles size={26} />}
              title="Generate with AI"
              text="Lay out sections and parts — reading passages, pictures, gap fills, writing tasks, listening, speaking — or start from a template. AI writes the questions, pictures and audio."
              onClick={() => setStage("ai")}
            />
            <ModeCard
              icon={<FileUp size={26} />}
              title="Import a question paper (PDF)"
              text="Upload a prepared paper. Sections, passages, pictures and questions are read automatically into an editable paper. You check the answers before saving."
              onClick={() => setStage("pdf")}
            />
            <ModeCard icon={<FilePlus2 size={26} />} title="Start blank" text="Build the paper yourself, question by question, with every question type available." onClick={() => openEditor(newPaper("New assessment"), "ai")} />
          </div>
        </>
      )}

      {stage === "ai" && <BlueprintBuilder panel={panel} onDone={(p) => openEditor(p, "ai")} />}
      {stage === "pdf" && (
        <PdfImport
          panel={panel}
          onDone={(p, doc) => {
            setPdfDoc(doc);
            openEditor(p, "pdf");
          }}
        />
      )}

      {/* Stage: edit */}
      {stage === "edit" && paper && (
        <>
          {issues.length > 0 && (
            <Card className={cx("p-3", errors.length ? "!border-red-200 !bg-red-50" : "!border-amber-200 !bg-amber-50")}>
              <div className="flex items-center gap-2 flex-wrap">
                <AlertTriangle size={14} className={errors.length ? "text-red-600" : "text-amber-600"} />
                <span className="text-xs font-medium">
                  {errors.length ? `${errors.length} thing${errors.length === 1 ? "" : "s"} to fix before saving` : "Looks good — a few suggestions"}
                </span>
                {unconfirmed > 0 && <Badge tone="amber">{unconfirmed} AI answers to check</Badge>}
                <div className="flex-1" />
                {unconfirmed > 0 && (
                  <Btn className="!py-1" onClick={confirmAllAnswers}>
                    I&apos;ve checked all answers
                  </Btn>
                )}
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

          {view === "edit" ? (
            <PaperEditor paper={paper} onChange={setPaper} panel={panel} requestSnip={pdfDoc ? (cb) => setSnip(() => cb) : undefined} />
          ) : (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs justify-end">
                <input type="checkbox" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} /> Show answer key
              </label>
              <PaperPreview paper={paper} showKey={showKey} />
            </div>
          )}
        </>
      )}

      {snip && pdfDoc && <SnipModal panel={panel} doc={pdfDoc} onClose={() => setSnip(null)} onDone={(url) => snip(url)} />}

      {saveOpen && paper && (
        <SaveDialog
          panel={panel}
          paper={paper}
          editId={editId}
          source={source}
          audience={audience}
          saved={sharing}
          blocked={errors.length > 0}
          onClose={() => setSaveOpen(false)}
          onSaved={() => {
            localStorage.removeItem(draftKey);
            toast.success("Assessment saved.");
            router.push(cfg.assessmentsPath);
          }}
        />
      )}
      {templateOpen && paper && <TemplateDialog panel={panel} paper={paper} onClose={() => setTemplateOpen(false)} onSaved={() => (setTemplateOpen(false), toast.success("Template saved."))} />}
    </div>
  );
}

function ModeCard({ icon, title, text, onClick }: { icon: React.ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-start text-left rounded-xl bg-white border border-gray-200 hover:border-brand-600 hover:shadow-md transition-all p-6 space-y-3 cursor-pointer group">
      <span className="inline-flex h-12 w-12 items-center justify-center bg-brand-600/10 text-brand-600 group-hover:bg-brand-600 group-hover:text-white transition-colors rounded-lg">{icon}</span>
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      <p className="text-xs text-gray-600 leading-relaxed">{text}</p>
    </button>
  );
}

// ── Save ──────────────────────────────────────────────────────────────────

function SaveDialog({
  panel,
  paper,
  editId,
  source,
  audience,
  saved,
  blocked,
  onClose,
  onSaved,
}: {
  panel: Panel;
  paper: Paper;
  editId: string | null;
  source: "ai" | "pdf";
  audience?: "teachers" | "students";
  /** who can use the assessment being edited */
  saved?: Sharing;
  blocked: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [meta, setMeta] = useState({
    title: paper.title,
    durationMin: paper.durationMin,
    subject: paper.header.programme || "",
    lesson: "",
    position: "",
    department: "",
    teaching: "teaching",
    audience: audience || "teachers",
  });
  const [sharing, setSharing] = useState<Sharing>(saved ?? NO_SHARING);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async () => {
    setErr("");
    if (!meta.title.trim()) return setErr("Give the assessment a title.");
    // When editing, only the title, duration, sharing and paper (and the director's audience) are updated.
    if (!editId && panel === "teacher" && (!meta.subject.trim() || !meta.lesson.trim())) return setErr("Subject and lesson are required.");
    if (!editId && panel !== "teacher" && !meta.position.trim()) return setErr("Position / role is required.");
    const problem = sharingError(panel, sharing);
    if (problem) return setErr(problem);
    setBusy(true);
    try {
      if (editId) await paperApi(panel, `assessments/${editId}`, { meta: { ...meta, ...sharing }, paper }, "PUT");
      else await paperApi(panel, "assessments", { meta: { ...meta, ...sharing, source }, paper });
      // open the director's lists on the tab this paper was saved under
      if (panel === "director") localStorage.setItem("directorAudience", meta.audience);
      onSaved();
    } catch (e: any) {
      setErr(e.message + (e.issues ? " (check the highlighted questions)" : ""));
      setBusy(false);
    }
  };

  const F = (k: keyof typeof meta) => ({ value: meta[k] as any, onChange: (e: any) => setMeta({ ...meta, [k]: e.target.value }) });

  return (
    <div className="fixed inset-0 z-[80] bg-gray-950/50 flex items-center justify-center p-4">
      <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-center">
          <h3 className="font-semibold flex-1">{editId ? "Save changes" : "Save assessment"}</h3>
          <Btn variant="ghost" onClick={onClose}>
            <X size={16} />
          </Btn>
        </div>
        {blocked && (
          <p className="text-xs text-red-600 bg-red-50 border border-red-100 px-3 py-2 flex gap-2 rounded-lg">
            <AlertTriangle size={14} className="shrink-0" /> Fix the problems listed above the paper first (missing or unconfirmed answers, empty questions, missing audio).
          </p>
        )}
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Label>Title</Label>
            <Input {...F("title")} />
          </div>
          <div>
            <Label>Duration (min)</Label>
            <Input type="number" min={1} {...F("durationMin")} />
          </div>
        </div>
        {editId ? (
          // Saving changes to an existing assessment: its other details stay as they are.
          panel === "director" && (
            <div>
              <Label>Assessment for</Label>
              <Select {...F("audience")}>
                <option value="teachers">Teachers</option>
                <option value="students">Students</option>
              </Select>
            </div>
          )
        ) : panel === "teacher" ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Subject</Label>
                <Input {...F("subject")} />
              </div>
              <div>
                <Label>Lesson / chapter</Label>
                <Input {...F("lesson")} />
              </div>
            </div>
          </>
        ) : (
          <>
            {panel === "director" && (
              <div>
                <Label>Assessment for</Label>
                <Select {...F("audience")}>
                  <option value="teachers">Teachers</option>
                  <option value="students">Students</option>
                </Select>
              </div>
            )}
            <div>
              <Label>{panel === "director" ? "Evaluation focus / role" : "Position"}</Label>
              <Input {...F("position")} placeholder="e.g. PRT English" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Department</Label>
                <Input {...F("department")} />
              </div>
              <div>
                <Label>Classification</Label>
                <Select {...F("teaching")}>
                  <option value="teaching">Teaching</option>
                  <option value="non-teaching">Non-Teaching</option>
                </Select>
              </div>
            </div>
          </>
        )}
        <SharingField panel={panel} value={sharing} onChange={setSharing} />
        {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" onClick={save} disabled={busy || blocked}>
            {busy ? <Spinner size={14} /> : <Save size={14} />} Save
          </Btn>
        </div>
      </Card>
    </div>
  );
}

function TemplateDialog({ panel, paper, onClose, onSaved }: { panel: Panel; paper: Paper; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(paper.title);
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      await paperApi(panel, "templates", { name, shared, paper });
      onSaved();
    } catch (e: any) {
      setErr(e.message);
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-[80] bg-gray-950/50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 space-y-4">
        <h3 className="font-semibold">Save as template</h3>
        <p className="text-xs text-gray-600">Keeps the structure — sections, parts, question types, counts, marks and timers — so AI can write a fresh paper in the same format.</p>
        <div>
          <Label>Template name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Share with everyone in this panel
        </label>
        {err && <p className="text-xs text-red-600">{err}</p>}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" onClick={save} disabled={busy || !name.trim()}>
            {busy && <Spinner size={14} />} Save template
          </Btn>
        </div>
      </Card>
    </div>
  );
}
