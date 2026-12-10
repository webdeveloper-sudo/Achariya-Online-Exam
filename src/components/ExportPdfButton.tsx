"use client";
import { useState } from "react";
import { FileDown, X } from "lucide-react";
import { CampusSelect } from "@/components/CampusFields";
import { Spinner } from "@/components/Loader";
import { useToast } from "@/components/Toast";
import { Btn, Label } from "@/components/paper/ui";
import { downloadPdf } from "@/lib/paper/pdf";
import { ALL_CAMPUSES, GROUP_NAME } from "@/lib/sharing";

/** The campus to print: the author's own, or the single campus the assessment is for. */
const campusOf = (a: any): string => {
  // teachers and principals print their own campus
  const own = window.location.pathname.startsWith("/teacher") && JSON.parse(localStorage.getItem("teacherUser") || "{}").campus?.name;
  const one = own || a.createdBy?.branch || (a.campusIds?.length === 1 && a.recruitmentFor) || "";
  return one && one !== ALL_CAMPUSES ? one : GROUP_NAME;
};

/** "Export PDF" for any assessment: structured (assessment.paper) or a flat question list. */
export default function ExportPdfButton({ assessment, campus, label = "Export PDF" }: { assessment: any; campus?: string; label?: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [answers, setAnswers] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const a = assessment;
      const missing = await downloadPdf(a, {
        campus: name,
        includeAnswers: answers,
        detail: [a.subject, a.lesson, a.position, a.department].filter(Boolean).join("  ·  "),
        generatedBy: a.createdByTeacherName || a.generatedBy || "",
      });
      setOpen(false);
      if (missing) toast.info(`PDF downloaded. ${missing} picture${missing === 1 ? "" : "s"} could not be loaded.`);
      else toast.success("PDF downloaded.");
    } catch (e) {
      console.error("PDF export failed:", e);
      toast.error("The PDF could not be made. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Btn onClick={() => (setName(campus || campusOf(assessment)), setOpen(true))}>
        <FileDown size={14} /> {label}
      </Btn>
      {open && (
        <div className="fixed inset-0 z-[200] bg-gray-950/50 flex items-center justify-center p-4 print:hidden" role="dialog" aria-modal="true" aria-label="Export PDF">
          <div className="bg-white border border-gray-200 shadow-lg w-full max-w-md p-6 space-y-4 rounded-xl text-left">
            <div className="flex items-center">
              <h3 className="text-lg font-semibold text-gray-900 flex-1">Export PDF</h3>
              <Btn variant="ghost" onClick={() => setOpen(false)} aria-label="Close">
                <X size={16} />
              </Btn>
            </div>
            <div>
              <Label>Campus printed at the top</Label>
              <CampusSelect value={name} onChange={setName} extra={GROUP_NAME} />
            </div>
            <div>
              <Label>What to print</Label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { v: false, title: "Question paper", note: "With space for answers" },
                  { v: true, title: "Answer key", note: "With answers and notes" },
                ].map((o) => (
                  <button key={o.title} type="button" aria-pressed={answers === o.v} onClick={() => setAnswers(o.v)} className={`text-left border p-3 rounded-lg cursor-pointer bg-white ${answers === o.v ? "border-brand-600 ring-1 ring-brand-600" : "border-gray-200 hover:border-gray-300"}`}>
                    <span className="block text-xs font-semibold text-gray-900">{o.title}</span>
                    <span className="text-2xs text-gray-600">{o.note}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Btn onClick={() => setOpen(false)}>Cancel</Btn>
              <Btn variant="primary" onClick={run} disabled={busy}>
                {busy ? <Spinner size={14} /> : <FileDown size={14} />} {busy ? "Preparing" : "Download"}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
