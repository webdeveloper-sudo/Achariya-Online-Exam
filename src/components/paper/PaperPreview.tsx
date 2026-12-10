"use client";
import type { Paper, Part, Section } from "@/lib/paper/schema";
import { isGapPart, paperMarks, partMarks, sectionMarks } from "@/lib/paper/utils";
import QuestionView from "./QuestionView";
import StimulusView from "./StimulusView";
import GapPart from "./GapPart";

/** The whole paper laid out like a printed question paper (author preview). */
export default function PaperPreview({ paper, showKey }: { paper: Paper; showKey?: boolean }) {
  const total = paperMarks(paper);
  let clock = 0;
  return (
    <div className="bg-white border border-gray-200 shadow-sm rounded-xl">
      <PaperHeader paper={paper} total={total} />

      <div className="px-6 sm:px-10 py-8 space-y-8">
        {paper.sections.some((s) => s.durationMin) || paper.sections.length > 1 ? (
          <div>
            <h3 className="text-2xs font-semibold text-brand-600 border-b border-gray-200 pb-1 mb-2">The paper at a glance</h3>
            <div className="overflow-x-auto"><table className="w-full text-sm border border-gray-200">
              <thead className="bg-brand-800 text-white text-2xs">
                <tr>
                  <th className="text-left px-3 py-2">Time</th>
                  <th className="text-left px-3 py-2">Section</th>
                  <th className="text-left px-3 py-2">Parts</th>
                  <th className="text-right px-3 py-2">Marks</th>
                </tr>
              </thead>
              <tbody>
                {paper.sections.map((s) => {
                  const from = clock;
                  clock += s.durationMin || 0;
                  return (
                    <tr key={s.id} className="border-t border-gray-200 odd:bg-gray-50">
                      <td className="px-3 py-2 font-medium text-brand-800 whitespace-nowrap">{s.durationMin ? `${from}–${clock} min` : "—"}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {s.code} {s.title}
                      </td>
                      <td className="px-3 py-2 text-gray-700">{s.parts.map((p) => p.title).join(" · ")}</td>
                      <td className="px-3 py-2 text-right">{sectionMarks(s)}</td>
                    </tr>
                  );
                })}
                <tr className="border-t border-gray-200 font-medium">
                  <td />
                  <td className="px-3 py-2">Total</td>
                  <td />
                  <td className="px-3 py-2 text-right">{total}</td>
                </tr>
              </tbody>
            </table></div>
          </div>
        ) : null}

        {paper.instructions.length > 0 && <Instructions items={paper.instructions} />}

        {paper.sections.map((s) => (
          <SectionBlock key={s.id} section={s} showKey={showKey} />
        ))}
        <p className="text-center text-xs text-brand-600 border-y border-gray-200 py-2 w-64 mx-auto">End of paper</p>
      </div>
    </div>
  );
}

export function PaperHeader({ paper, total }: { paper: Paper; total: number }) {
  const h = paper.header || {};
  return (
    <>
      <div className="bg-brand-800 text-white text-center px-6 pt-6 pb-5">
        {h.academicYear && <p className="text-right text-2xs text-brand-200">{h.academicYear}</p>}
        {h.organisation && <h1 className="text-2xl sm:text-3xl font-semibold">{h.organisation}</h1>}
        {h.programme && <p className="mt-2 text-brand-200 text-sm font-semibold">{h.programme}</p>}
        <p className="mt-1 text-2xs text-brand-200">{paper.title}</p>
        {h.subtitle && <p className="mt-2 italic">{h.subtitle}</p>}
      </div>
      <div className="grid grid-cols-3 border-b border-gray-200 bg-gray-100 text-brand-800">
        {[
          ["Time", `${paper.durationMin} minutes`],
          ["Marks", String(total)],
          ["Sections", paper.sections.map((s) => s.code).join(" · ")],
        ].map(([k, v]) => (
          <div key={k} className="px-5 py-3 border-r border-gray-200 last:border-r-0">
            <p className="text-2xs text-gray-500">{k}</p>
            <p className="font-semibold text-lg">{v}</p>
          </div>
        ))}
      </div>
    </>
  );
}

export function Instructions({ items }: { items: string[] }) {
  return (
    <div>
      <h3 className="text-2xs font-semibold text-brand-600 border-b border-gray-200 pb-1 mb-2">Instructions</h3>
      <ol className="bg-gray-100 rounded-lg px-5 py-3 space-y-1.5 text-base">
        {items.map((t, i) => (
          <li key={i} className="flex gap-4">
            <span className="text-brand-600 font-medium">{i + 1}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function SectionTitle({ section }: { section: Section }) {
  return (
    <div className="flex items-center gap-3 border-b-2 border-brand-200 pb-2">
      <span className="h-10 w-10 bg-brand-800 text-white text-xl font-semibold flex items-center justify-center rounded-lg">{section.code}</span>
      <h2 className="text-2xl font-semibold text-brand-800 flex-1">{section.title}</h2>
      <span className="italic text-sm text-gray-500">
        {sectionMarks(section)} marks{section.durationMin ? ` · ${section.durationMin} minutes` : ""}
      </span>
    </div>
  );
}

function SectionBlock({ section, showKey }: { section: Section; showKey?: boolean }) {
  return (
    <section className="space-y-5 pt-4">
      <SectionTitle section={section} />
      {section.instructions && <p className="italic text-gray-600">{section.instructions}</p>}
      {section.parts.map((p) => (
        <PartBlock key={p.id} part={p} showKey={showKey} />
      ))}
    </section>
  );
}

export function PartHeading({ part }: { part: Part }) {
  return (
    <div>
      <p className="text-2xs font-medium text-brand-600">
        {part.title}
        {part.choose ? ` · answer ${part.choose.pick} of ${part.questions.length}` : ""}
        <span className="text-gray-500 font-normal normal-case"> · {partMarks(part)} marks</span>
      </p>
      {part.instructions && <p className="italic text-gray-600">{part.instructions}</p>}
    </div>
  );
}

function PartBlock({ part, showKey }: { part: Part; showKey?: boolean }) {
  return (
    <div className="space-y-4">
      <PartHeading part={part} />
      {isGapPart(part) ? (
        <GapPart part={part} showKey={showKey} disabled preview />
      ) : (
        <>
          {part.stimulus && <StimulusView stimulus={part.stimulus} preview />}
          <div className="space-y-6">
            {part.questions.map((q) => (
              <QuestionView key={q.id} q={q} showKey={showKey} disabled />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
