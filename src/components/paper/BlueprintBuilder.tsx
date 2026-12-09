"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, FileText, LayoutTemplate, Loader2, Plus, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import type { Panel } from "@/lib/paper/panels";
import { QUESTION_TYPES, STIMULUS_KINDS, TYPE_LABELS, type Paper, type Part, type Section, type StimulusKind } from "@/lib/paper/schema";
import { openPdf, paperApi } from "@/lib/paper/client";
import { newPaper, normalizeIds, partMarks } from "@/lib/paper/utils";
import { Badge, Btn, Card, cx, Input, Label, Select, TextArea } from "./ui";

export interface Template {
  id: string;
  name: string;
  builtIn?: boolean;
  mine?: boolean;
  shared?: boolean;
  ownerName?: string;
  blueprint: Paper;
}

const STIM_LABEL: Record<StimulusKind, string> = {
  image: "Picture",
  image_set: "Pictures",
  passage: "Passage",
  article: "Article",
  poem: "Poem",
  audio: "Audio",
};

const rid = () => Math.random().toString(36).slice(2, 7);

function blankBlueprint(): Paper {
  const p = newPaper("New assessment");
  p.sections[0].title = "Section A";
  p.sections[0].parts[0] = { id: `P-${rid()}`, title: "Part 1", instructions: "", questions: [], spec: { questionType: "mcq_single", count: 5, marksEach: 1 } };
  return p;
}

type GenState = Record<string, "idle" | "run" | "ok" | "err">;

/**
 * Mode A: design the paper's structure (or start from a template), then AI
 * writes each section in parallel and creates its pictures and audio.
 */
export default function BlueprintBuilder({ panel, defaults, onDone }: { panel: Panel; defaults?: { audience?: string; subject?: string }; onDone: (paper: Paper) => void }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [bp, setBp] = useState<Paper>(blankBlueprint);
  const [ctx, setCtx] = useState({ audience: defaults?.audience || "", subject: defaults?.subject || "", topic: "", difficulty: "mixed", language: "English", extra: "" });
  const [sourceText, setSourceText] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [gen, setGen] = useState<GenState>({});
  const [media, setMedia] = useState("");
  const [busy, setBusy] = useState(false);
  // Sections that generated successfully are kept, so a retry only redoes the failed ones.
  const [generated, setGenerated] = useState<Record<string, Section>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    paperApi<{ templates: Template[] }>(panel, "templates")
      .then((r) => setTemplates(r.templates))
      .catch(() => {});
  }, [panel]);

  const mutate = (fn: (p: Paper) => void) => {
    setGenerated({});
    setGen({});
    setBp((cur) => {
      const next: Paper = JSON.parse(JSON.stringify(cur));
      fn(next);
      return next;
    });
  };

  const loadTemplate = (t: Template) => {
    const copy: Paper = JSON.parse(JSON.stringify(t.blueprint));
    copy.sections.forEach((s) => s.parts.forEach((p) => (p.questions = [])));
    setBp(copy);
    setGen({});
    setGenerated({});
  };

  const readSource = async (f: File) => {
    setError("");
    try {
      if (/\.pdf$/i.test(f.name)) {
        const doc = await openPdf(await f.arrayBuffer());
        let text = "";
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const tc = await page.getTextContent();
          text += `\n--- PAGE ${i} ---\n` + tc.items.map((it: any) => ("str" in it ? it.str : "")).join(" ");
        }
        setSourceText(text.trim());
      } else {
        setSourceText((await f.text()).trim());
      }
      setSourceName(f.name);
    } catch {
      setError("Could not read that file. Use a PDF or a .txt file.");
    }
  };

  const totalMarks = bp.sections.reduce((t, s) => t + s.parts.reduce((u, p) => u + (p.spec ? (p.choose ? p.choose.pick : p.spec.count) * p.spec.marksEach : partMarks(p)), 0), 0);

  const generateSection = async (s: Section, title: string): Promise<Section> => {
    setGen((g) => ({ ...g, [s.id]: "run" }));
    try {
      const r = await paperApi<{ section: Section }>(panel, "generate", {
        paperTitle: title,
        section: s,
        context: { ...ctx, sourceText: sourceText || undefined },
      });
      setGen((g) => ({ ...g, [s.id]: "ok" }));
      return r.section;
    } catch (e) {
      setGen((g) => ({ ...g, [s.id]: "err" }));
      throw e;
    }
  };

  const run = async () => {
    setError("");
    if (!ctx.audience.trim()) return setError("Say who will take the assessment (e.g. Grade 8 students, or PGT Physics candidates).");
    if (!bp.sections.length || bp.sections.some((s) => !s.parts.length)) return setError("Every section needs at least one part.");
    setBusy(true);
    const have = { ...generated };
    const todo = bp.sections.filter((s) => !have[s.id]);
    const results = await Promise.allSettled(todo.map((s) => generateSection(s, bp.title)));
    let failed = 0;
    let firstError = "";
    results.forEach((r, i) => {
      if (r.status === "fulfilled") have[todo[i].id] = r.value;
      else {
        failed++;
        firstError ||= r.reason?.message || "unknown error";
      }
    });
    setGenerated(have);
    if (failed) {
      setBusy(false);
      return setError(`${failed} section(s) failed: ${firstError}. Press Generate again to retry only those.`);
    }
    await finish({ ...bp, sections: bp.sections.map((s) => have[s.id]) });
  };

  const retry = (_si: number) => run();

  /** Create pictures and audio, then hand the paper to the editor. */
  const finish = async (paper: Paper) => {
    const jobs: { label: string; run: () => Promise<void> }[] = [];
    for (const s of paper.sections)
      for (const p of s.parts) {
        const st = p.stimulus;
        st?.images?.forEach((img) => {
          if (!img.url && (img.aiPrompt || img.caption)) jobs.push({ label: "picture", run: async () => void (img.url = (await paperApi(panel, "image", { prompt: img.aiPrompt || img.caption })).url) });
        });
        if (st?.kind === "audio" && st.transcript && !st.audioUrl) jobs.push({ label: "audio", run: async () => void (st.audioUrl = (await paperApi(panel, "tts", { transcript: st.transcript })).audioUrl) });
        for (const q of p.questions)
          q.options?.forEach((o) => {
            if (q.type === "mcq_image" && !o.imageUrl && (o.aiPrompt || o.text))
              jobs.push({ label: "picture", run: async () => void (o.imageUrl = (await paperApi(panel, "image", { prompt: o.aiPrompt || o.text, style: "icon" })).url) });
          });
      }
    let done = 0;
    let failed = 0;
    const next = async (): Promise<void> => {
      const job = jobs.shift();
      if (!job) return;
      try {
        await job.run();
      } catch {
        failed++;
      }
      done++;
      setMedia(`Creating pictures and audio… ${done}/${done + jobs.length}`);
      return next();
    };
    if (jobs.length) {
      setMedia(`Creating pictures and audio… 0/${jobs.length}`);
      await Promise.all([next(), next(), next()]);
      setMedia(failed ? `${failed} picture/audio item(s) could not be created — add them in the editor.` : "");
    }
    setBusy(false);
    onDone(normalizeIds(paper));
  };

  return (
    <div className="space-y-4">
      {/* Templates */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <LayoutTemplate size={16} className="text-[#20407D]" />
          <h3 className="text-sm font-black flex-1">Start from a template</h3>
          <Btn variant="ghost" onClick={() => setBp(blankBlueprint())}>
            Blank
          </Btn>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {templates.map((t) => (
            <button key={t.id} type="button" onClick={() => loadTemplate(t)} className="text-left border border-gray-200 hover:border-[#20407D] p-3 bg-white cursor-pointer group">
              <p className="text-xs font-bold text-gray-900 group-hover:text-[#20407D]">{t.name}</p>
              <p className="text-[10px] text-gray-500 mt-1">
                {t.blueprint.sections.map((s) => s.title).join(" · ")}
                {!t.builtIn && <> · {t.mine ? "yours" : `by ${t.ownerName}`}</>}
              </p>
              {!t.builtIn && t.mine && (
                <span
                  role="button"
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (!confirm(`Delete template "${t.name}"?`)) return;
                    await paperApi(panel, `templates?id=${t.id}`, undefined, "DELETE").catch(() => {});
                    setTemplates((l) => l.filter((x) => x.id !== t.id));
                  }}
                  className="text-[10px] text-[#C72323] mt-1 inline-flex items-center gap-1"
                >
                  <Trash2 size={10} /> delete
                </span>
              )}
            </button>
          ))}
          {!templates.length && <p className="text-xs text-gray-400">Loading templates…</p>}
        </div>
      </Card>

      {/* Context */}
      <Card className="p-4 grid sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <Label>Paper title</Label>
          <Input value={bp.title} onChange={(e) => mutate((p) => void (p.title = e.target.value))} />
        </div>
        <div>
          <Label>Who takes it *</Label>
          <Input value={ctx.audience} onChange={(e) => setCtx({ ...ctx, audience: e.target.value })} placeholder="e.g. Grade 8 CBSE students / primary teachers" />
        </div>
        <div>
          <Label>Subject</Label>
          <Input value={ctx.subject} onChange={(e) => setCtx({ ...ctx, subject: e.target.value })} placeholder="e.g. English, Physics, Pedagogy" />
        </div>
        <div>
          <Label>Topic / chapter focus</Label>
          <Input value={ctx.topic} onChange={(e) => setCtx({ ...ctx, topic: e.target.value })} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <Label>Difficulty</Label>
            <Select value={ctx.difficulty} onChange={(e) => setCtx({ ...ctx, difficulty: e.target.value })}>
              {["easy", "medium", "hard", "mixed"].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Language</Label>
            <Input value={ctx.language} onChange={(e) => setCtx({ ...ctx, language: e.target.value })} />
          </div>
          <div>
            <Label>Total min</Label>
            <Input type="number" min={1} value={bp.durationMin} onChange={(e) => mutate((p) => void (p.durationMin = Math.max(1, Number(e.target.value) || 1)))} />
          </div>
        </div>
        <div className="sm:col-span-2">
          <Label>Extra instructions for the AI</Label>
          <TextArea rows={2} value={ctx.extra} onChange={(e) => setCtx({ ...ctx, extra: e.target.value })} placeholder="e.g. Use Indian school contexts. Reading texts about classroom practice." />
        </div>
        <div className="sm:col-span-2 flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold border border-gray-300 px-3 py-2 cursor-pointer hover:border-[#20407D]">
            <FileText size={12} /> {sourceName ? "Change source document" : "Base questions on a document (optional)"}
            <input type="file" accept=".pdf,.txt,.md" hidden onChange={(e) => e.target.files?.[0] && readSource(e.target.files[0])} />
          </label>
          {sourceName && (
            <>
              <Badge tone="blue">
                {sourceName} · {Math.round(sourceText.length / 1000)}k chars
              </Badge>
              <Btn variant="ghost" onClick={() => (setSourceName(""), setSourceText(""))}>
                <X size={12} />
              </Btn>
            </>
          )}
        </div>
      </Card>

      {/* Blueprint */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center">
          <h3 className="text-sm font-black flex-1">Blueprint</h3>
          <span className="text-xs text-gray-500">≈ {totalMarks} marks</span>
        </div>
        {bp.sections.map((s, si) => (
          <div key={s.id} className="border border-gray-200">
            <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 border-b">
              <Input value={s.code} onChange={(e) => mutate((p) => void (p.sections[si].code = e.target.value.toUpperCase().slice(0, 3)))} className="!w-12 text-center !font-black" />
              <Input value={s.title} onChange={(e) => mutate((p) => void (p.sections[si].title = e.target.value))} className="!font-bold" placeholder="Section title (e.g. Reading)" />
              <Input type="number" min={0} value={s.durationMin} onChange={(e) => mutate((p) => void (p.sections[si].durationMin = Math.max(0, Number(e.target.value) || 0)))} className="!w-16" title="Minutes" />
              <span className="text-[10px] text-gray-500">min</span>
              {gen[s.id] === "run" && <Loader2 size={14} className="animate-spin text-[#20407D]" />}
              {gen[s.id] === "ok" && <CheckCircle2 size={14} className="text-emerald-600" />}
              {gen[s.id] === "err" && (
                <Btn variant="danger" className="!py-1" onClick={() => retry(si)} disabled={busy}>
                  <RotateCcw size={12} /> Retry
                </Btn>
              )}
              <Btn variant="ghost" className="!px-1" onClick={() => mutate((p) => void p.sections.splice(si, 1))}>
                <Trash2 size={13} />
              </Btn>
            </div>
            <div className="p-2 space-y-1.5">
              {s.parts.map((part, pi) => (
                <SpecRow key={part.id} part={part} onChange={(fn) => mutate((p) => fn(p.sections[si].parts[pi]))} onDelete={() => mutate((p) => void p.sections[si].parts.splice(pi, 1))} />
              ))}
              <Btn
                className="!py-1"
                onClick={() =>
                  mutate((p) => void p.sections[si].parts.push({ id: `P-${rid()}`, title: `Part ${p.sections[si].parts.length + 1}`, instructions: "", questions: [], spec: { questionType: "mcq_single", count: 4, marksEach: 1 } }))
                }
              >
                <Plus size={12} /> Part
              </Btn>
            </div>
          </div>
        ))}
        <Btn
          onClick={() =>
            mutate((p) => {
              const code = String.fromCharCode(65 + p.sections.length);
              p.sections.push({ id: `S-${rid()}`, code, title: "", instructions: "", durationMin: 0, parts: [{ id: `P-${rid()}`, title: "Part 1", instructions: "", questions: [], spec: { questionType: "mcq_single", count: 4, marksEach: 1 } }] });
            })
          }
        >
          <Plus size={14} /> Section
        </Btn>
      </Card>

      {error && <p className="text-xs text-[#C72323] bg-red-50 border border-red-100 px-3 py-2">{error}</p>}
      {media && (
        <p className="text-xs text-gray-700 flex items-center gap-2">
          {busy && <Loader2 size={12} className="animate-spin" />} {media}
        </p>
      )}
      <Btn variant="primary" className="w-full !py-3" onClick={run} disabled={busy}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} {busy ? "Generating…" : "Generate the paper"}
      </Btn>
    </div>
  );
}

function SpecRow({ part, onChange, onDelete }: { part: Part; onChange: (fn: (p: Part) => void) => void; onDelete: () => void }) {
  const spec = part.spec || { questionType: "mcq_single" as const, count: 4, marksEach: 1 };
  const S = (fn: (s: NonNullable<Part["spec"]>) => void) =>
    onChange((p) => {
      p.spec = p.spec || { ...spec };
      fn(p.spec);
    });
  return (
    <div className="grid grid-cols-12 gap-1.5 items-center">
      <Input value={part.title} onChange={(e) => onChange((p) => void (p.title = e.target.value))} className="col-span-12 md:col-span-2 !py-1.5" placeholder="Part title" />
      <Select value={spec.questionType} onChange={(e) => S((s) => void (s.questionType = e.target.value as any))} className="col-span-6 md:col-span-2 !py-1.5">
        {QUESTION_TYPES.map((t) => (
          <option key={t} value={t}>
            {TYPE_LABELS[t]}
          </option>
        ))}
      </Select>
      <div className="col-span-3 md:col-span-1 flex items-center gap-1">
        <Input type="number" min={1} max={50} value={spec.count} onChange={(e) => S((s) => void (s.count = Math.max(1, Number(e.target.value) || 1)))} className="!py-1.5" title="How many questions" />
        <span className="text-[10px] text-gray-400">×</span>
      </div>
      <div className="col-span-3 md:col-span-1 flex items-center gap-1">
        <Input type="number" min={0} step={0.5} value={spec.marksEach} onChange={(e) => S((s) => void (s.marksEach = Math.max(0, Number(e.target.value) || 0)))} className="!py-1.5" title="Marks each" />
        <span className="text-[10px] text-gray-400">mk</span>
      </div>
      <Select value={spec.stimulusKind || ""} onChange={(e) => S((s) => void (s.stimulusKind = (e.target.value || undefined) as any))} className="col-span-6 md:col-span-2 !py-1.5" title="Shared material">
        <option value="">No shared material</option>
        {STIMULUS_KINDS.map((k) => (
          <option key={k} value={k}>
            + {STIM_LABEL[k]}
          </option>
        ))}
      </Select>
      <label className={cx("col-span-6 md:col-span-1 flex items-center gap-1 text-[10px] text-gray-600")} title="Candidates answer only N of these">
        <input type="checkbox" checked={!!part.choose} onChange={(e) => onChange((p) => (e.target.checked ? (p.choose = { pick: 1 }) : delete p.choose))} />
        pick
        {part.choose && <Input type="number" min={1} value={part.choose.pick} onChange={(e) => onChange((p) => void (p.choose = { pick: Math.max(1, Number(e.target.value) || 1) }))} className="!w-10 !py-0.5 !px-1" />}
      </label>
      <Input value={spec.brief || ""} onChange={(e) => S((s) => void (s.brief = e.target.value))} className="col-span-11 md:col-span-2 !py-1.5" placeholder="Brief (optional)" />
      <Btn variant="ghost" className="col-span-1 !px-1" onClick={onDelete}>
        <Trash2 size={12} />
      </Btn>
    </div>
  );
}
