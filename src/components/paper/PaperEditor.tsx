"use client";
import { useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, ChevronDown, ChevronRight, Copy, Plus, Trash2 } from "lucide-react";
import type { Panel } from "@/lib/paper/panels";
import {
  OPTION_TYPES,
  QUESTION_TYPES,
  STIMULUS_KINDS,
  TYPE_LABELS,
  type Paper,
  type Part,
  type Question,
  type QuestionType,
  type Section,
  type Stimulus,
  type StimulusKind,
} from "@/lib/paper/schema";
import { defaultSpeakingRubric, defaultWritingRubric, gapRefsIn, isAutoScored, newPart, newQuestion, newSection, partMarks, paperMarks, sectionMarks } from "@/lib/paper/utils";
import { AudioField, ImageField, type RequestSnip } from "./MediaFields";
import { Badge, Btn, Card, cx, Input, Label, Select, TextArea } from "./ui";

type Mutate = (fn: (p: Paper) => void) => void;

const STIMULUS_LABEL: Record<StimulusKind, string> = {
  image: "Picture",
  image_set: "Pictures (set)",
  passage: "Passage (with gaps)",
  article: "Article (numbered paragraphs)",
  poem: "Poem",
  audio: "Listening audio",
};

function move<T>(arr: T[], i: number, d: number) {
  const j = i + d;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export default function PaperEditor({
  paper,
  onChange,
  panel,
  requestSnip,
}: {
  paper: Paper;
  onChange: (p: Paper) => void;
  panel: Panel;
  requestSnip?: RequestSnip;
}) {
  const mutate: Mutate = (fn) => {
    const next = clone(paper);
    fn(next);
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <PaperSettings paper={paper} mutate={mutate} />
      {paper.sections.map((s, si) => (
        <SectionEditor key={s.id} section={s} si={si} count={paper.sections.length} mutate={mutate} panel={panel} requestSnip={requestSnip} />
      ))}
      <Btn
        variant="primary"
        onClick={() =>
          mutate((p) => {
            p.sections.push(newSection(p.sections.length));
          })
        }
      >
        <Plus size={14} /> Add section
      </Btn>
    </div>
  );
}

// ── Paper settings ────────────────────────────────────────────────────────

function PaperSettings({ paper, mutate }: { paper: Paper; mutate: Mutate }) {
  const [open, setOpen] = useState(true);
  const totalSectionMin = paper.sections.reduce((t, s) => t + (s.durationMin || 0), 0);
  return (
    <Card className="p-4">
      <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-2 w-full text-left cursor-pointer">
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <h3 className="text-sm font-black text-gray-900 flex-1">Paper details</h3>
        <span className="text-xs text-gray-500">
          {paperMarks(paper)} marks · {paper.durationMin} min
        </span>
      </button>
      {open && (
        <div className="mt-4 grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <Label>Paper title</Label>
            <Input value={paper.title} onChange={(e) => mutate((p) => void (p.title = e.target.value))} />
          </div>
          <div>
            <Label>Organisation (header)</Label>
            <Input value={paper.header.organisation || ""} onChange={(e) => mutate((p) => void (p.header.organisation = e.target.value))} placeholder="ACHARIYA CENTRE OF EXCELLENCE" />
          </div>
          <div>
            <Label>Programme</Label>
            <Input value={paper.header.programme || ""} onChange={(e) => mutate((p) => void (p.header.programme = e.target.value))} placeholder="BHASHA ACHARIYA" />
          </div>
          <div>
            <Label>Subtitle</Label>
            <Input value={paper.header.subtitle || ""} onChange={(e) => mutate((p) => void (p.header.subtitle = e.target.value))} placeholder="Question Paper" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Academic year</Label>
              <Input value={paper.header.academicYear || ""} onChange={(e) => mutate((p) => void (p.header.academicYear = e.target.value))} placeholder="2026 – 2027" />
            </div>
            <div>
              <Label>Total time (min)</Label>
              <Input type="number" min={1} value={paper.durationMin} onChange={(e) => mutate((p) => void (p.durationMin = Math.max(1, Number(e.target.value) || 1)))} />
            </div>
          </div>
          <div className="sm:col-span-2">
            <Label>General instructions (one per line)</Label>
            <TextArea
              rows={4}
              value={paper.instructions.join("\n")}
              onChange={(e) => mutate((p) => void (p.instructions = e.target.value.split("\n")))}
              onBlur={() => mutate((p) => void (p.instructions = p.instructions.map((s) => s.trim()).filter(Boolean)))}
            />
          </div>
          <div className="sm:col-span-2 flex flex-wrap gap-x-6 gap-y-2 text-xs">
            {(
              [
                ["oneWay", "One question at a time, no going back"],
                ["perSectionTimer", "Each section has its own timer"],
                ["blockPaste", "Block copy & paste"],
                ["shuffleOptions", "Shuffle options"],
                ["requireCamera", "Camera must be allowed to start"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={!!paper.rules[k]} onChange={(e) => mutate((p) => void ((p.rules as any)[k] = e.target.checked))} />
                {label}
              </label>
            ))}
            <label className="flex items-center gap-2">
              Allowed tab switches
              <Input type="number" min={0} className="!w-16 !py-1" value={paper.rules.maxTabSwitches} onChange={(e) => mutate((p) => void (p.rules.maxTabSwitches = Math.max(0, Number(e.target.value) || 0)))} />
            </label>
          </div>
          {paper.rules.perSectionTimer && totalSectionMin > paper.durationMin && (
            <p className="sm:col-span-2 text-xs text-amber-700 flex items-center gap-1.5">
              <AlertTriangle size={12} /> Section times add up to {totalSectionMin} min, more than the {paper.durationMin} min total.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

// ── Section ───────────────────────────────────────────────────────────────

function SectionEditor({ section, si, count, mutate, panel, requestSnip }: { section: Section; si: number; count: number; mutate: Mutate; panel: Panel; requestSnip?: RequestSnip }) {
  const [open, setOpen] = useState(true);
  const S = (fn: (s: Section, p: Paper) => void) => mutate((p) => fn(p.sections[si], p));
  return (
    <Card className="border-l-4 border-l-[#1f2a5a]">
      <div className="flex items-center gap-2 px-4 py-3 bg-gray-50 border-b border-gray-200">
        <button type="button" onClick={() => setOpen(!open)} className="cursor-pointer">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
        <Input value={section.code} onChange={(e) => S((s) => void (s.code = e.target.value.toUpperCase().slice(0, 3)))} className="!w-12 text-center !font-black" />
        <Input value={section.title} onChange={(e) => S((s) => void (s.title = e.target.value))} className="!font-black flex-1" placeholder="Section title" />
        <span className="text-[11px] text-gray-500 whitespace-nowrap">{sectionMarks(section)} marks</span>
        <div className="flex items-center gap-1">
          <Input type="number" min={0} value={section.durationMin} onChange={(e) => S((s) => void (s.durationMin = Math.max(0, Number(e.target.value) || 0)))} className="!w-16 !py-1" title="Minutes (0 = no section timer)" />
          <span className="text-[10px] text-gray-500">min</span>
        </div>
        <Btn variant="ghost" className="!px-1.5" disabled={si === 0} onClick={() => mutate((p) => move(p.sections, si, -1))} title="Move up">
          <ArrowUp size={14} />
        </Btn>
        <Btn variant="ghost" className="!px-1.5" disabled={si === count - 1} onClick={() => mutate((p) => move(p.sections, si, 1))} title="Move down">
          <ArrowDown size={14} />
        </Btn>
        <Btn variant="danger" className="!px-1.5" onClick={() => confirm(`Delete section ${section.code}?`) && mutate((p) => void p.sections.splice(si, 1))} title="Delete section">
          <Trash2 size={14} />
        </Btn>
      </div>
      {open && (
        <div className="p-4 space-y-4">
          <div>
            <Label>Section instructions</Label>
            <Input value={section.instructions} onChange={(e) => S((s) => void (s.instructions = e.target.value))} placeholder="e.g. Plan before you type; check before you move on." />
          </div>
          {section.parts.map((part, pi) => (
            <PartEditor key={part.id} part={part} si={si} pi={pi} count={section.parts.length} mutate={mutate} panel={panel} requestSnip={requestSnip} />
          ))}
          <Btn onClick={() => S((s) => void s.parts.push(newPart(s.parts.length + 1)))}>
            <Plus size={14} /> Add part
          </Btn>
        </div>
      )}
    </Card>
  );
}

// ── Part ──────────────────────────────────────────────────────────────────

function PartEditor({ part, si, pi, count, mutate, panel, requestSnip }: { part: Part; si: number; pi: number; count: number; mutate: Mutate; panel: Panel; requestSnip?: RequestSnip }) {
  const [addType, setAddType] = useState<QuestionType>(part.questions[part.questions.length - 1]?.type || part.spec?.questionType || "mcq_single");
  const P = (fn: (p: Part) => void) => mutate((paper) => fn(paper.sections[si].parts[pi]));

  return (
    <div className="border border-gray-200">
      <div className="flex items-center gap-2 px-3 py-2 bg-[#faf7f0] border-b border-gray-200">
        <Input value={part.title} onChange={(e) => P((p) => void (p.title = e.target.value))} className="!font-bold flex-1" placeholder="Part title, e.g. Part 1 · Questions 1–4" />
        <span className="text-[11px] text-gray-500 whitespace-nowrap">{partMarks(part)} marks</span>
        <label className="flex items-center gap-1 text-[11px] text-gray-600 whitespace-nowrap" title="Candidates answer only some of the questions in this part">
          <input type="checkbox" checked={!!part.choose} onChange={(e) => P((p) => (e.target.checked ? (p.choose = { pick: 1 }) : delete p.choose))} />
          Answer
          {part.choose ? (
            <Input type="number" min={1} max={part.questions.length || 1} value={part.choose.pick} onChange={(e) => P((p) => void (p.choose = { pick: Math.max(1, Number(e.target.value) || 1) }))} className="!w-12 !py-0.5" />
          ) : (
            " some"
          )}
          {part.choose && ` of ${part.questions.length}`}
        </label>
        <Btn variant="ghost" className="!px-1.5" disabled={pi === 0} onClick={() => mutate((p) => move(p.sections[si].parts, pi, -1))}>
          <ArrowUp size={14} />
        </Btn>
        <Btn variant="ghost" className="!px-1.5" disabled={pi === count - 1} onClick={() => mutate((p) => move(p.sections[si].parts, pi, 1))}>
          <ArrowDown size={14} />
        </Btn>
        <Btn variant="danger" className="!px-1.5" onClick={() => confirm("Delete this part and its questions?") && mutate((p) => void p.sections[si].parts.splice(pi, 1))}>
          <Trash2 size={14} />
        </Btn>
      </div>
      <div className="p-3 space-y-3">
        <Input value={part.instructions} onChange={(e) => P((p) => void (p.instructions = e.target.value))} placeholder="Part instructions, e.g. Read the text. Choose the best word (a, b, c or d) for each gap." />

        <StimulusEditor stimulus={part.stimulus} onChange={(fn) => P(fn)} panel={panel} requestSnip={requestSnip} />
        <GapMap part={part} P={P} />

        {part.questions.map((q, qi) => (
          <QuestionEditor
            key={q.id}
            q={q}
            index={qi}
            count={part.questions.length}
            part={part}
            panel={panel}
            requestSnip={requestSnip}
            mutateQ={(fn) => P((p) => fn(p.questions[qi]))}
            onMove={(d) => P((p) => move(p.questions, qi, d))}
            onDelete={() => P((p) => void p.questions.splice(qi, 1))}
            onDuplicate={() =>
              P((p) => {
                const copy = clone(p.questions[qi]);
                copy.id = `Q-${Math.random().toString(36).slice(2, 8)}`;
                p.questions.splice(qi + 1, 0, copy);
              })
            }
          />
        ))}

        <div className="flex items-center gap-2">
          <Select value={addType} onChange={(e) => setAddType(e.target.value as QuestionType)} className="!w-48">
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
          <Btn
            onClick={() =>
              P((p) => {
                const q = newQuestion(addType, p.questions.length + 1);
                const prev = p.questions[p.questions.length - 1];
                if (prev) {
                  const m = /^(\D*)(\d+)(\D*)$/.exec(prev.displayNo);
                  if (m) q.displayNo = `${m[1]}${Number(m[2]) + 1}${m[3]}`;
                  if (prev.type === addType) q.marks = prev.marks;
                }
                p.questions.push(q);
              })
            }
          >
            <Plus size={14} /> Add question
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ── Stimulus ──────────────────────────────────────────────────────────────

function StimulusEditor({ stimulus, onChange, panel, requestSnip }: { stimulus?: Stimulus; onChange: (fn: (p: Part) => void) => void; panel: Panel; requestSnip?: RequestSnip }) {
  const S = (fn: (s: Stimulus) => void) => onChange((p) => p.stimulus && fn(p.stimulus));
  if (!stimulus) {
    return (
      <div className="flex items-center gap-2 text-xs text-gray-500">
        Shared material:
        {STIMULUS_KINDS.map((k) => (
          <Btn key={k} className="!px-2 !py-1" onClick={() => onChange((p) => void (p.stimulus = { kind: k, images: k === "image" || k === "image_set" ? [{ url: "" }] : undefined, maxPlays: k === "audio" ? 2 : undefined }))}>
            <Plus size={11} /> {STIMULUS_LABEL[k]}
          </Btn>
        ))}
      </div>
    );
  }
  const k = stimulus.kind;
  const textual = k === "passage" || k === "article" || k === "poem" || k === "audio";
  return (
    <div className="border border-[#e8dcc0] bg-[#fdfbf6] p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Badge tone="blue">{STIMULUS_LABEL[k]}</Badge>
        <Input value={stimulus.label || ""} onChange={(e) => S((s) => void (s.label = e.target.value))} placeholder="Label, e.g. PICTURE 1" className="!w-36" />
        <Input value={stimulus.title || ""} onChange={(e) => S((s) => void (s.title = e.target.value))} placeholder="Title" className="flex-1" />
        <Btn variant="danger" className="!px-1.5" onClick={() => confirm("Remove the shared material?") && onChange((p) => void delete p.stimulus)}>
          <Trash2 size={14} />
        </Btn>
      </div>
      {(k === "article" || k === "poem" || k === "passage") && (
        <Input value={stimulus.source || ""} onChange={(e) => S((s) => void (s.source = e.target.value))} placeholder="Source line, e.g. From the ACHARIYA teachers' newsletter" />
      )}
      {k === "audio" && (
        <>
          <div className="flex items-center gap-2 text-xs">
            <Label>Plays allowed</Label>
            <Input type="number" min={1} max={5} value={stimulus.maxPlays || 2} onChange={(e) => S((s) => void (s.maxPlays = Math.max(1, Number(e.target.value) || 1)))} className="!w-16 !py-1" />
          </div>
          <AudioField panel={panel} url={stimulus.audioUrl} transcript={stimulus.transcript} onChange={(u) => S((s) => void (s.audioUrl = u))} onTranscriptChange={(t) => S((s) => void (s.transcript = t))} />
          <p className="text-[10px] text-gray-500">Optional text shown on screen while listening (e.g. a poem with gaps):</p>
        </>
      )}
      {textual && (
        <>
          <TextArea
            rows={k === "poem" ? 10 : 6}
            value={stimulus.text || ""}
            onChange={(e) => S((s) => void (s.text = e.target.value))}
            placeholder={"Text. Mark gaps as {{5}}, {{6}} … and set the same number as the question's gap reference.\nLeave a blank line between paragraphs / stanzas."}
            className="font-serif !text-sm"
          />
          {k === "article" && (
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={!!stimulus.numberedParagraphs} onChange={(e) => S((s) => void (s.numberedParagraphs = e.target.checked))} /> Number the paragraphs
            </label>
          )}
        </>
      )}
      {(k === "image" || k === "image_set") && (
        <div className="space-y-2">
          {(stimulus.images || []).map((img, i) => (
            <div key={i} className="space-y-1">
              <ImageField
                panel={panel}
                url={img.url}
                prompt={img.aiPrompt}
                onPromptChange={(t) => S((s) => void (s.images![i].aiPrompt = t))}
                onChange={(u) => S((s) => void (s.images![i].url = u))}
                requestSnip={requestSnip}
              />
              <div className="flex gap-2">
                <Input value={img.caption || ""} onChange={(e) => S((s) => void (s.images![i].caption = e.target.value))} placeholder="Caption" />
                <Btn variant="ghost" onClick={() => S((s) => void s.images!.splice(i, 1))}>
                  <Trash2 size={12} />
                </Btn>
              </div>
            </div>
          ))}
          <Btn className="!py-1" onClick={() => S((s) => void (s.images = [...(s.images || []), { url: "" }]))}>
            <Plus size={12} /> Add picture
          </Btn>
        </div>
      )}
    </div>
  );
}

// ── Gap map ───────────────────────────────────────────────────────────────

/**
 * Every {{N}} gap in the part's text next to the question that answers it:
 * type, answer and status on one row, missing gaps added in one click,
 * questions pointing at a gap that is not in the text flagged.
 */
function GapMap({ part, P }: { part: Part; P: (fn: (p: Part) => void) => void }) {
  const refs = gapRefsIn(part.stimulus?.text);
  if (!refs.length) return null;
  const gapQs = part.questions.filter((q) => q.type === "gap_fill_text" || q.type === "gap_fill_choice");
  const byRef = new Map(gapQs.filter((q) => q.gapRef).map((q) => [q.gapRef!, q]));
  const missing = refs.filter((r) => !byRef.has(r));
  const orphans = gapQs.filter((q) => !q.gapRef || !refs.includes(q.gapRef));
  const dupRefs = refs.filter((r, i) => refs.indexOf(r) !== i);

  const add = (rs: string[]) =>
    P((p) => {
      const sample = p.questions.find((q) => q.type === "gap_fill_choice" || q.type === "gap_fill_text");
      const type: QuestionType = sample?.type === "gap_fill_choice" ? "gap_fill_choice" : "gap_fill_text";
      for (const r of rs) {
        const q = newQuestion(type);
        q.id = `Q-${Math.random().toString(36).slice(2, 8)}`;
        q.gapRef = r;
        q.displayNo = sample && /^Q/i.test(sample.displayNo) ? `Q${r}` : r;
        q.prompt = "";
        q.marks = sample?.marks ?? 1;
        // keep the questions in the order the gaps appear in the text
        const after = p.questions.reduce((idx, x, i) => (x.gapRef && refs.indexOf(x.gapRef) < refs.indexOf(r) ? i : idx), -1);
        p.questions.splice(after + 1, 0, q);
      }
    });
  const Q = (id: string, fn: (q: Question) => void) => P((p) => { const q = p.questions.find((x) => x.id === id); if (q) fn(q); });

  return (
    <div className="border border-[#e8dcc0] bg-white">
      <div className="flex items-center gap-2 px-3 py-2 bg-[#faf7f0] border-b border-[#e8dcc0]">
        <span className="text-xs font-black text-[#1f2a5a]">Gaps in the text</span>
        <span className="text-[11px] text-gray-500">
          {refs.length - missing.length} of {refs.length} linked
        </span>
        <div className="flex-1" />
        {missing.length > 0 && (
          <Btn className="!py-1" onClick={() => add(missing)}>
            <Plus size={12} /> Add {missing.length} missing gap{missing.length === 1 ? "" : "s"}
          </Btn>
        )}
      </div>
      <table className="w-full text-xs">
        <tbody>
          {refs.filter((r, i) => refs.indexOf(r) === i).map((r) => {
            const q = byRef.get(r);
            return (
              <tr key={r} className="border-t border-gray-100 first:border-t-0">
                <td className="px-3 py-1.5 w-14 font-bold text-[#a07a1f]">({r})</td>
                {q ? (
                  <>
                    <td className="py-1.5 w-40">
                      <Select
                        value={q.type}
                        className="!py-1 !text-xs"
                        onChange={(e) =>
                          Q(q.id, (x) => {
                            x.type = e.target.value as QuestionType;
                            if (x.type === "gap_fill_choice" && !x.options?.length) x.options = newQuestion("gap_fill_choice").options;
                            x.answer = "";
                          })
                        }
                      >
                        <option value="gap_fill_text">Write the word</option>
                        <option value="gap_fill_choice">Choose the word</option>
                      </Select>
                    </td>
                    <td className="px-2 py-1.5">
                      {q.type === "gap_fill_choice" ? (
                        <Select value={q.answer} className="!py-1 !text-xs" onChange={(e) => Q(q.id, (x) => void ((x.answer = e.target.value), (x.aiSuggested = false)))}>
                          <option value="">— correct option —</option>
                          {(q.options || []).map((o) => (
                            <option key={o.id} value={o.id}>
                              ({o.id}) {o.text}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <Input value={q.answer} placeholder="Missing word" className="!py-1 !text-xs" onChange={(e) => Q(q.id, (x) => void ((x.answer = e.target.value), (x.aiSuggested = false)))} />
                      )}
                    </td>
                    <td className="px-3 py-1.5 w-40 text-right whitespace-nowrap">
                      {!q.answer.trim() ? (
                        <Badge tone="red">No answer</Badge>
                      ) : q.aiSuggested ? (
                        <button type="button" onClick={() => Q(q.id, (x) => void (x.aiSuggested = false))} className="cursor-pointer" title="Confirm the AI answer">
                          <Badge tone="amber">Check · confirm ✓</Badge>
                        </button>
                      ) : (
                        <Badge tone="green">Linked to {q.displayNo || "question"}</Badge>
                      )}
                    </td>
                  </>
                ) : (
                  <td colSpan={3} className="px-2 py-1.5 text-gray-500">
                    No question answers this gap.{" "}
                    <button type="button" className="text-[#20407D] font-bold underline cursor-pointer" onClick={() => add([r])}>
                      Add it
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {(orphans.length > 0 || dupRefs.length > 0) && (
        <div className="px-3 py-2 border-t border-amber-200 bg-amber-50 text-[11px] text-amber-800 space-y-0.5">
          {orphans.map((q) => (
            <p key={q.id}>
              Question {q.displayNo || "?"} is a gap question but {q.gapRef ? `gap (${q.gapRef}) is not in the text` : "is not linked to a gap"} — set its gap below or delete it.
            </p>
          ))}
          {dupRefs.length > 0 && <p>Gap number{dupRefs.length > 1 ? "s" : ""} {[...new Set(dupRefs)].map((r) => `(${r})`).join(", ")} appear more than once in the text.</p>}
        </div>
      )}
    </div>
  );
}

// ── Question ──────────────────────────────────────────────────────────────

function QuestionEditor({
  q,
  index,
  count,
  part,
  panel,
  requestSnip,
  mutateQ,
  onMove,
  onDelete,
  onDuplicate,
}: {
  q: Question;
  index: number;
  count: number;
  part: Part;
  panel: Panel;
  requestSnip?: RequestSnip;
  mutateQ: (fn: (q: Question) => void) => void;
  onMove: (d: number) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}) {
  const [open, setOpen] = useState(!q.prompt);
  const hasOptions = OPTION_TYPES.includes(q.type);
  const gapRefs = Array.from((part.stimulus?.text || "").matchAll(/\{\{([^}]+)\}\}/g)).map((m) => m[1].trim());
  const missingAnswer = isAutoScored(q) && !q.answer;

  const changeType = (t: QuestionType) =>
    mutateQ((x) => {
      const fresh = newQuestion(t);
      x.type = t;
      if (OPTION_TYPES.includes(t) && !x.options?.length) x.options = fresh.options;
      if (t === "mcq_image") x.options = (x.options || fresh.options!).slice(0, 4).map((o) => ({ ...o, imageUrl: o.imageUrl || "" }));
      if (t === "true_false") x.answer = "True";
      if (t === "long_writing") Object.assign(x, { wordLimit: x.wordLimit || fresh.wordLimit, rubric: x.rubric?.length ? x.rubric : defaultWritingRubric(x.marks) });
      if (t === "speaking") Object.assign(x, { durationSec: fresh.durationSec, maxAttempts: 1, bulletPoints: x.bulletPoints || fresh.bulletPoints, rubric: x.rubric?.length ? x.rubric : defaultSpeakingRubric(x.marks) });
      if (t === "matching") Object.assign(x, { matchLeft: x.matchLeft || fresh.matchLeft, options: x.options || fresh.options });
      if (t === "ordering") x.orderItems = x.orderItems || fresh.orderItems;
    });

  return (
    <div className={cx("border bg-white", q.aiSuggested ? "border-amber-300" : missingAnswer ? "border-red-200" : "border-gray-200")}>
      <div className="flex items-center gap-2 px-3 py-2">
        <button type="button" onClick={() => setOpen(!open)} className="cursor-pointer">
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        <Input value={q.displayNo} onChange={(e) => mutateQ((x) => void (x.displayNo = e.target.value))} className="!w-14 !py-1 !font-bold text-center" />
        <button type="button" onClick={() => setOpen(!open)} className="flex-1 text-left text-xs text-gray-700 truncate cursor-pointer">
          {q.prompt || <span className="text-gray-400 italic">{q.gapRef ? `Gap (${q.gapRef})` : "New question"}</span>}
        </button>
        <Badge>{TYPE_LABELS[q.type]}</Badge>
        {q.aiSuggested && <Badge tone="amber">Check answer</Badge>}
        {missingAnswer && <Badge tone="red">No answer</Badge>}
        <Input type="number" min={0} step={0.5} value={q.marks} onChange={(e) => mutateQ((x) => void (x.marks = Math.max(0, Number(e.target.value) || 0)))} className="!w-14 !py-1" title="Marks" />
        <span className="text-[10px] text-gray-400">mk</span>
        <Btn variant="ghost" className="!px-1" disabled={index === 0} onClick={() => onMove(-1)}>
          <ArrowUp size={13} />
        </Btn>
        <Btn variant="ghost" className="!px-1" disabled={index === count - 1} onClick={() => onMove(1)}>
          <ArrowDown size={13} />
        </Btn>
        <Btn variant="ghost" className="!px-1" onClick={onDuplicate} title="Duplicate">
          <Copy size={13} />
        </Btn>
        <Btn variant="ghost" className="!px-1 hover:!text-[#C72323]" onClick={onDelete} title="Delete">
          <Trash2 size={13} />
        </Btn>
      </div>

      {open && (
        <div className="px-3 pb-3 pt-1 space-y-3 border-t border-gray-100">
          <div className="grid sm:grid-cols-3 gap-2">
            <div>
              <Label>Type</Label>
              <Select value={q.type} onChange={(e) => changeType(e.target.value as QuestionType)}>
                {QUESTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </div>
            {(q.type === "gap_fill_choice" || q.type === "gap_fill_text") && (
              <div>
                <Label>Gap in the text</Label>
                <Select value={q.gapRef || ""} onChange={(e) => mutateQ((x) => void (x.gapRef = e.target.value || undefined))}>
                  <option value="">— none —</option>
                  {gapRefs.map((g) => (
                    <option key={g} value={g}>
                      ({g})
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          <div>
            <Label>{q.type === "speaking" ? "Topic" : "Question"}</Label>
            <TextArea rows={2} value={q.prompt} onChange={(e) => mutateQ((x) => void (x.prompt = e.target.value))} />
          </div>

          {hasOptions && <OptionsEditor q={q} panel={panel} requestSnip={requestSnip} mutateQ={mutateQ} />}

          {q.type === "true_false" && (
            <div className="flex gap-2 items-center">
              <Label>Answer</Label>
              {["True", "False"].map((v) => (
                <Btn key={v} variant={q.answer === v ? "primary" : "secondary"} onClick={() => mutateQ((x) => void ((x.answer = v), (x.aiSuggested = false)))}>
                  {v}
                </Btn>
              ))}
            </div>
          )}

          {(q.type === "gap_fill_text" || q.type === "short_answer" || q.type === "numeric") && (
            <div className="grid sm:grid-cols-2 gap-2">
              <div>
                <Label>{q.type === "short_answer" ? "Model answer (used for marking)" : "Correct answer"}</Label>
                <Input value={q.answer} onChange={(e) => mutateQ((x) => void (x.answer = e.target.value))} />
              </div>
              {q.type === "gap_fill_text" && (
                <div>
                  <Label>Also accept (comma separated)</Label>
                  <Input
                    value={(q.acceptedAnswers || []).join(", ")}
                    onChange={(e) => mutateQ((x) => void (x.acceptedAnswers = e.target.value.split(",").map((s) => s.trim()).filter(Boolean)))}
                  />
                </div>
              )}
              {q.type === "numeric" && (
                <div>
                  <Label>Allowed difference (±)</Label>
                  <Input type="number" step="any" value={q.tolerance ?? 0} onChange={(e) => mutateQ((x) => void (x.tolerance = Number(e.target.value) || 0))} />
                </div>
              )}
            </div>
          )}

          {q.type === "matching" && <MatchingEditor q={q} mutateQ={mutateQ} />}
          {q.type === "ordering" && <OrderingEditor q={q} mutateQ={mutateQ} />}
          {(q.type === "long_writing" || q.type === "speaking") && <OpenTaskEditor q={q} mutateQ={mutateQ} />}

          <div className="grid sm:grid-cols-2 gap-2">
            <div>
              <Label>Picture with the question (optional)</Label>
              <ImageField panel={panel} url={q.imageUrl} onChange={(u) => mutateQ((x) => void (x.imageUrl = u || undefined))} requestSnip={requestSnip} compact />
            </div>
            <div>
              <Label>Explanation (shown in answer key)</Label>
              <TextArea rows={3} value={q.explanation || ""} onChange={(e) => mutateQ((x) => void (x.explanation = e.target.value))} />
            </div>
          </div>

          {q.aiSuggested && (
            <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              <AlertTriangle size={14} />
              <span className="flex-1">The answer was worked out by AI. Check it, then confirm.</span>
              <Btn variant="success" className="!py-1" onClick={() => mutateQ((x) => void (x.aiSuggested = false))}>
                <CheckCircle2 size={12} /> Answer is correct
              </Btn>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OptionsEditor({ q, panel, requestSnip, mutateQ }: { q: Question; panel: Panel; requestSnip?: RequestSnip; mutateQ: (fn: (q: Question) => void) => void }) {
  const multi = q.type === "multi_select";
  const picture = q.type === "mcq_image";
  const keys = new Set(q.answer.split(",").map((s) => s.trim()).filter(Boolean));
  const toggle = (id: string) =>
    mutateQ((x) => {
      x.aiSuggested = false;
      if (!multi) return void (x.answer = id);
      const s = new Set(keys);
      s.has(id) ? s.delete(id) : s.add(id);
      x.answer = [...s].sort().join(",");
    });
  return (
    <div className="space-y-1.5">
      <Label>Options — tick the correct {multi ? "ones" : "one"}</Label>
      <div className={picture ? "grid sm:grid-cols-3 gap-2" : "space-y-1.5"}>
        {(q.options || []).map((o, i) => (
          <div key={i} className={cx("flex gap-2", picture ? "flex-col border border-gray-200 p-2" : "items-center")}>
            <div className="flex items-center gap-2">
              <input type={multi ? "checkbox" : "radio"} checked={keys.has(o.id)} onChange={() => toggle(o.id)} name={`ans-${q.id}`} className="cursor-pointer" />
              <span className="font-bold text-xs w-5">({o.id})</span>
              {!picture && <Input value={o.text} onChange={(e) => mutateQ((x) => void (x.options![i].text = e.target.value))} className="flex-1" />}
              <Btn
                variant="ghost"
                className="!px-1 ml-auto"
                onClick={() =>
                  mutateQ((x) => {
                    x.options!.splice(i, 1);
                    x.options!.forEach((op, j) => (op.id = String.fromCharCode(97 + j)));
                    x.answer = "";
                  })
                }
              >
                <Trash2 size={12} />
              </Btn>
            </div>
            {picture && (
              <>
                <ImageField
                  panel={panel}
                  url={o.imageUrl}
                  prompt={o.aiPrompt}
                  onPromptChange={(t) => mutateQ((x) => void (x.options![i].aiPrompt = t))}
                  onChange={(u) => mutateQ((x) => void (x.options![i].imageUrl = u))}
                  requestSnip={requestSnip}
                  style="icon"
                  compact
                />
                <Input value={o.text} onChange={(e) => mutateQ((x) => void (x.options![i].text = e.target.value))} placeholder="Label (optional)" />
              </>
            )}
          </div>
        ))}
      </div>
      {(q.options?.length || 0) < 8 && (
        <Btn className="!py-1" onClick={() => mutateQ((x) => void (x.options = [...(x.options || []), { id: String.fromCharCode(97 + (x.options?.length || 0)), text: "", ...(picture ? { imageUrl: "" } : {}) }]))}>
          <Plus size={12} /> Option
        </Btn>
      )}
    </div>
  );
}

function MatchingEditor({ q, mutateQ }: { q: Question; mutateQ: (fn: (q: Question) => void) => void }) {
  const pairs = Object.fromEntries(q.answer.split(",").filter(Boolean).map((p) => p.split("-")));
  const setPair = (l: string, r: string) =>
    mutateQ((x) => {
      const next = { ...pairs, [l]: r };
      x.answer = Object.entries(next).filter(([, v]) => v).map(([k, v]) => `${k}-${v}`).join(",");
      x.aiSuggested = false;
    });
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <Label>Left items and their match</Label>
        {(q.matchLeft || []).map((l, i) => (
          <div key={i} className="flex gap-1.5 items-center">
            <span className="text-xs font-bold w-4">{l.id}</span>
            <Input value={l.text} onChange={(e) => mutateQ((x) => void (x.matchLeft![i].text = e.target.value))} />
            <Select value={pairs[l.id] || ""} onChange={(e) => setPair(l.id, e.target.value)} className="!w-16">
              <option value="">—</option>
              {(q.options || []).map((o) => (
                <option key={o.id}>{o.id}</option>
              ))}
            </Select>
          </div>
        ))}
        <Btn className="!py-1" onClick={() => mutateQ((x) => void (x.matchLeft = [...(x.matchLeft || []), { id: String((x.matchLeft?.length || 0) + 1), text: "" }]))}>
          <Plus size={12} /> Left item
        </Btn>
      </div>
      <div className="space-y-1.5">
        <Label>Right items</Label>
        {(q.options || []).map((o, i) => (
          <div key={i} className="flex gap-1.5 items-center">
            <span className="text-xs font-bold w-4">{o.id}</span>
            <Input value={o.text} onChange={(e) => mutateQ((x) => void (x.options![i].text = e.target.value))} />
          </div>
        ))}
        <Btn className="!py-1" onClick={() => mutateQ((x) => void (x.options = [...(x.options || []), { id: String.fromCharCode(97 + (x.options?.length || 0)), text: "" }]))}>
          <Plus size={12} /> Right item
        </Btn>
      </div>
    </div>
  );
}

function OrderingEditor({ q, mutateQ }: { q: Question; mutateQ: (fn: (q: Question) => void) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>Items in the CORRECT order (candidates see them shuffled)</Label>
      {(q.orderItems || []).map((it, i) => (
        <div key={i} className="flex gap-1.5 items-center">
          <span className="text-xs font-bold w-4">{i + 1}</span>
          <Input
            value={it.text}
            onChange={(e) =>
              mutateQ((x) => {
                x.orderItems![i].text = e.target.value;
              })
            }
          />
          <Btn variant="ghost" className="!px-1" onClick={() => mutateQ((x) => void x.orderItems!.splice(i, 1))}>
            <Trash2 size={12} />
          </Btn>
        </div>
      ))}
      <Btn
        className="!py-1"
        onClick={() =>
          mutateQ((x) => {
            const items = x.orderItems || [];
            const used = new Set(items.map((i) => i.id));
            let n = items.length + 1;
            while (used.has(String(n))) n++;
            x.orderItems = [...items, { id: String(n), text: "" }];
          })
        }
      >
        <Plus size={12} /> Item
      </Btn>
    </div>
  );
}

function OpenTaskEditor({ q, mutateQ }: { q: Question; mutateQ: (fn: (q: Question) => void) => void }) {
  const writing = q.type === "long_writing";
  const rubricTotal = (q.rubric || []).reduce((s, r) => s + r.marks, 0);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {writing ? (
          <>
            <div>
              <Label>Min words</Label>
              <Input type="number" min={0} value={q.wordLimit?.min ?? ""} onChange={(e) => mutateQ((x) => void (x.wordLimit = { ...x.wordLimit, min: Number(e.target.value) || undefined }))} />
            </div>
            <div>
              <Label>Max words</Label>
              <Input type="number" min={0} value={q.wordLimit?.max ?? ""} onChange={(e) => mutateQ((x) => void (x.wordLimit = { ...x.wordLimit, max: Number(e.target.value) || undefined }))} />
            </div>
            <div>
              <Label>About (minutes)</Label>
              <Input type="number" min={0} value={q.suggestedMinutes ?? ""} onChange={(e) => mutateQ((x) => void (x.suggestedMinutes = Number(e.target.value) || undefined))} />
            </div>
          </>
        ) : (
          <>
            <div>
              <Label>Min seconds</Label>
              <Input type="number" min={0} value={q.durationSec?.min ?? ""} onChange={(e) => mutateQ((x) => void (x.durationSec = { ...x.durationSec, min: Number(e.target.value) || undefined }))} />
            </div>
            <div>
              <Label>Max seconds</Label>
              <Input type="number" min={10} value={q.durationSec?.max ?? ""} onChange={(e) => mutateQ((x) => void (x.durationSec = { ...x.durationSec, max: Number(e.target.value) || undefined }))} />
            </div>
            <div>
              <Label>Recordings allowed</Label>
              <Input type="number" min={1} max={5} value={q.maxAttempts ?? 1} onChange={(e) => mutateQ((x) => void (x.maxAttempts = Math.max(1, Number(e.target.value) || 1)))} />
            </div>
          </>
        )}
      </div>
      <div>
        <Label>{writing ? "Content points (one per line, optional)" : "Talking points (one per line)"}</Label>
        <TextArea rows={3} value={(q.bulletPoints || []).join("\n")} onChange={(e) => mutateQ((x) => void (x.bulletPoints = e.target.value.split("\n")))} />
      </div>
      <div>
        <Label>Marking notes / model answer (examiners only)</Label>
        <TextArea rows={2} value={q.answer} onChange={(e) => mutateQ((x) => void (x.answer = e.target.value))} />
      </div>
      <div className="space-y-1.5">
        <Label>
          Rubric — {rubricTotal} of {q.marks} marks
          {rubricTotal !== q.marks && <span className="text-amber-700 normal-case"> (should add up to the question marks)</span>}
        </Label>
        {(q.rubric || []).map((r, i) => (
          <div key={i} className="flex gap-1.5">
            <Input value={r.criterion} onChange={(e) => mutateQ((x) => void (x.rubric![i].criterion = e.target.value))} placeholder="Criterion" />
            <Input value={r.descriptor || ""} onChange={(e) => mutateQ((x) => void (x.rubric![i].descriptor = e.target.value))} placeholder="What full marks looks like (optional)" />
            <Input type="number" min={0} step={0.5} value={r.marks} onChange={(e) => mutateQ((x) => void (x.rubric![i].marks = Number(e.target.value) || 0))} className="!w-16" />
            <Btn variant="ghost" className="!px-1" onClick={() => mutateQ((x) => void x.rubric!.splice(i, 1))}>
              <Trash2 size={12} />
            </Btn>
          </div>
        ))}
        <div className="flex gap-2">
          <Btn className="!py-1" onClick={() => mutateQ((x) => void (x.rubric = [...(x.rubric || []), { criterion: "", marks: 1 }]))}>
            <Plus size={12} /> Criterion
          </Btn>
          <Btn className="!py-1" variant="ghost" onClick={() => mutateQ((x) => void (x.rubric = writing ? defaultWritingRubric(x.marks) : defaultSpeakingRubric(x.marks)))}>
            Reset to default rubric
          </Btn>
        </div>
      </div>
    </div>
  );
}
