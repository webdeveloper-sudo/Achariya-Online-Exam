"use client";
import { useEffect, useState } from "react";
import { GraduationCap, Users, X } from "lucide-react";

/**
 * Director assessments and live sessions are for teachers (staff evaluations)
 * or students. These helpers keep the choice consistent across the director
 * pages: the tab picked on one page is remembered for the others.
 */
export type Audience = "teachers" | "students";

const KEY = "directorAudience";

export const audienceOf = (v: unknown): Audience => (v === "students" ? "students" : "teachers");

export const AUDIENCE_LABEL: Record<Audience, string> = { teachers: "Teachers", students: "Students" };

/** The selected tab, remembered in localStorage (and overridable with ?for=students). */
export function useAudienceTab(): [Audience, (a: Audience) => void] {
  const [tab, setTab] = useState<Audience>("teachers");
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("for");
    setTab(audienceOf(fromUrl || localStorage.getItem(KEY)));
  }, []);
  const set = (a: Audience) => {
    setTab(a);
    localStorage.setItem(KEY, a);
  };
  return [tab, set];
}

export function AudienceTabs({
  value,
  onChange,
  counts,
}: {
  value: Audience;
  onChange: (a: Audience) => void;
  counts?: Partial<Record<Audience, number>>;
}) {
  const tabs: { id: Audience; icon: typeof Users }[] = [
    { id: "teachers", icon: Users },
    { id: "students", icon: GraduationCap },
  ];
  return (
    <div className="flex border-b border-gray-200" role="tablist">
      {tabs.map(({ id, icon: Icon }) => {
        const on = value === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(id)}
            className={`flex items-center gap-2 px-5 py-3 text-xs font-black uppercase tracking-wider border-b-2 -mb-px transition-colors cursor-pointer ${
              on ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Icon size={14} /> {AUDIENCE_LABEL[id]}
            {counts?.[id] !== undefined && (
              <span className={`px-1.5 py-0.5 text-[10px] ${on ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-500"}`}>{counts[id]}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function AudienceBadge({ audience }: { audience: unknown }) {
  const a = audienceOf(audience);
  return (
    <span
      className={`text-[10px] font-bold px-2 py-0.5 border ${
        a === "students" ? "text-emerald-700 bg-emerald-50 border-emerald-100" : "text-blue-600 bg-blue-50 border-blue-100"
      }`}
    >
      For {AUDIENCE_LABEL[a]}
    </span>
  );
}

/** Asked when the director launches a live session: who is going to join? */
export function LaunchAudienceDialog({
  open,
  title,
  defaultAudience,
  busy,
  onPick,
  onClose,
}: {
  open: boolean;
  title?: string;
  defaultAudience?: unknown;
  busy?: boolean;
  onPick: (a: Audience) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  const def = audienceOf(defaultAudience);
  const options: { id: Audience; icon: typeof Users; text: string }[] = [
    { id: "teachers", icon: Users, text: "Staff join with employee ID, branch and designation." },
    { id: "students", icon: GraduationCap, text: "Students join with roll number, school and class." },
  ];
  return (
    <div className="fixed inset-0 z-[300] bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="max-w-lg w-full bg-white border border-gray-200 shadow-lg p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <h3 className="text-lg font-black text-gray-900">Who is this assessment for?</h3>
            {title && <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{title}</p>}
          </div>
          <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-gray-800 cursor-pointer" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {options.map(({ id, icon: Icon, text }) => (
            <button
              key={id}
              type="button"
              disabled={busy}
              onClick={() => onPick(id)}
              className={`text-left border p-4 space-y-2 transition-colors cursor-pointer disabled:opacity-50 hover:border-blue-600 hover:bg-blue-50/40 ${
                id === def ? "border-blue-600" : "border-gray-200"
              }`}
            >
              <Icon size={22} className="text-blue-600" />
              <p className="font-black text-gray-900">{AUDIENCE_LABEL[id]}</p>
              <p className="text-[11px] text-gray-500 leading-relaxed">{text}</p>
              {id === def && <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">Saved for {AUDIENCE_LABEL[id].toLowerCase()}</p>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
