"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2, RefreshCw, Save } from "lucide-react";
import type { Panel } from "@/lib/paper/panels";
import type { Paper } from "@/lib/paper/schema";
import type { ScoreDetail, ScoreItem } from "@/lib/paper/scoring";
import { paperApi } from "@/lib/paper/client";
import { isAutoScored } from "@/lib/paper/utils";
import QuestionView from "./QuestionView";
import StimulusView from "./StimulusView";
import { SectionTitle, PartHeading } from "./PaperPreview";
import { Badge, Btn, Card, cx, Input, TextArea } from "./ui";

const STATUS: Record<ScoreItem["status"], { label: string; tone: "gray" | "blue" | "amber" | "red" | "green" }> = {
  auto: { label: "Auto", tone: "gray" },
  ai: { label: "AI — check", tone: "amber" },
  pending: { label: "Not marked", tone: "red" },
  reviewed: { label: "Confirmed", tone: "green" },
  unanswered: { label: "No answer", tone: "gray" },
  not_chosen: { label: "Not chosen", tone: "gray" },
};

/** Review one participant: see every answer, confirm or change AI marks. */
export default function GradingPanel({ panel, participantId }: { panel: Panel; participantId: string }) {
  const router = useRouter();
  const [data, setData] = useState<{ paper: Paper; participant: any } | null>(null);
  const [detail, setDetail] = useState<ScoreDetail | null>(null);
  const [edits, setEdits] = useState<Record<string, { marks: number; feedback?: string }>>({});
  const [busy, setBusy] = useState<"" | "save" | "regrade">("");
  const [err, setErr] = useState("");
  const [onlyOpen, setOnlyOpen] = useState(true);

  const load = () =>
    paperApi<{ paper: Paper; participant: any }>(panel, `review?participantId=${participantId}`)
      .then((r) => {
        setData(r);
        setDetail(r.participant.scoreDetail);
      })
      .catch((e) => setErr(e.message));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, participantId]);

  const submit = async (body: object, kind: "save" | "regrade") => {
    setBusy(kind);
    setErr("");
    try {
      const r = await paperApi<{ scoreDetail: ScoreDetail }>(panel, "review", { participantId, ...body });
      setDetail(r.scoreDetail);
      setEdits({});
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  };

  if (err && !data) return <p className="p-8 text-sm text-[#C72323]">{err}</p>;
  if (!data || !detail)
    return (
      <div className="flex items-center justify-center py-32 text-gray-500 gap-2">
        <Loader2 className="animate-spin" /> Loading answers…
      </div>
    );

  const { paper, participant } = data;
  const answers: Record<string, string> = participant.answers || {};
  const toReview = Object.entries(detail.items).filter(([, v]) => v.status === "ai" || v.status === "pending");

  const confirmAll = () => {
    const o: Record<string, { marks: number }> = {};
    for (const [id, v] of toReview) o[id] = { marks: edits[id]?.marks ?? v.marks };
    submit({ overrides: { ...o, ...edits } }, "save");
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex items-center gap-3 flex-wrap">
        <Btn variant="ghost" onClick={() => router.back()}>
          <ArrowLeft size={14} />
        </Btn>
        <div className="flex-1">
          <h1 className="text-xl font-black">{participant.name}</h1>
          <p className="text-xs text-gray-500">{paper.title}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-black text-[#20407D]">
            {detail.total} <span className="text-sm text-gray-400">/ {detail.max}</span>
          </p>
          <p className="text-[10px] uppercase font-bold text-gray-500">{detail.grading ? "AI marking in progress" : detail.needsReview ? "Provisional" : "Final"}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {Object.values(detail.sections).map((s) => (
          <Card key={s.code} className="p-3">
            <p className="text-[10px] uppercase font-bold text-gray-500">
              {s.code} · {s.title}
            </p>
            <p className="text-lg font-black">
              {s.marks} <span className="text-xs text-gray-400">/ {s.max}</span>
            </p>
          </Card>
        ))}
      </div>

      <Card className="p-3 flex items-center gap-3 flex-wrap">
        <span className="text-xs font-bold">{toReview.length ? `${toReview.length} answer(s) need checking` : "All marks confirmed"}</span>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} /> Show only writing & speaking
        </label>
        <div className="flex-1" />
        {detail.grading && (
          <Btn onClick={load}>
            <RefreshCw size={12} /> Refresh
          </Btn>
        )}
        <Btn onClick={() => submit({ regrade: true }, "regrade")} disabled={!!busy}>
          {busy === "regrade" ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Re-run AI marking
        </Btn>
        <Btn variant="success" onClick={confirmAll} disabled={!!busy || (!toReview.length && !Object.keys(edits).length)}>
          {busy === "save" ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />} Confirm marks
        </Btn>
      </Card>
      {err && <p className="text-xs text-[#C72323]">{err}</p>}

      {paper.sections.map((s) => (
        <Card key={s.id} className="p-5 space-y-5">
          <SectionTitle section={s} />
          {s.parts.map((p) => {
            const qs = p.questions.filter((q) => !onlyOpen || !isAutoScored(q));
            if (!qs.length) return null;
            return (
              <div key={p.id} className="space-y-4">
                <PartHeading part={p} />
                {p.stimulus && !onlyOpen && <StimulusView stimulus={p.stimulus} preview />}
                {qs.map((q) => {
                  const item = detail.items[q.id];
                  if (!item || item.status === "not_chosen") return null;
                  const st = STATUS[item.status];
                  const edit = edits[q.id];
                  return (
                    <div key={q.id} className={cx("border p-4 space-y-3", item.status === "ai" || item.status === "pending" ? "border-amber-300" : "border-gray-200")}>
                      <QuestionView q={q} value={answers[q.id] || ""} disabled showKey />
                      {q.type === "speaking" && answers[q.id] && <audio src={answers[q.id]} controls className="w-full" />}
                      <div className="bg-gray-50 border border-gray-200 p-3 space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge tone={st.tone}>{st.label}</Badge>
                          {item.wordCount != null && <span className="text-[11px] text-gray-500">{item.wordCount} words</span>}
                          <div className="flex-1" />
                          <span className="text-xs font-bold">Marks</span>
                          <Input
                            type="number"
                            min={0}
                            max={item.max}
                            step={0.5}
                            value={edit?.marks ?? item.marks}
                            onChange={(e) => setEdits({ ...edits, [q.id]: { marks: Number(e.target.value), feedback: edit?.feedback ?? item.feedback } })}
                            className="!w-20"
                          />
                          <span className="text-xs text-gray-500">/ {item.max}</span>
                        </div>
                        {item.breakdown && (
                          <ul className="text-[11px] text-gray-600 grid sm:grid-cols-2 gap-x-4">
                            {item.breakdown.map((b) => (
                              <li key={b.criterion}>
                                {b.criterion}: <b>{b.marks}</b>/{b.max}
                              </li>
                            ))}
                          </ul>
                        )}
                        {(item.feedback || !isAutoScored(q)) && (
                          <TextArea
                            rows={2}
                            value={edit?.feedback ?? item.feedback ?? ""}
                            onChange={(e) => setEdits({ ...edits, [q.id]: { marks: edit?.marks ?? item.marks, feedback: e.target.value } })}
                            placeholder="Feedback"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </Card>
      ))}

      {Object.keys(edits).length > 0 && (
        <div className="sticky bottom-4 flex justify-end">
          <Btn variant="primary" onClick={() => submit({ overrides: edits }, "save")} disabled={!!busy} className="shadow-lg !py-3">
            <Save size={14} /> Save {Object.keys(edits).length} change(s)
          </Btn>
        </div>
      )}
    </div>
  );
}
