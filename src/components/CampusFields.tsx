"use client";
import { useEffect, useState } from "react";
import { ChevronDown, Globe, Lock, Search, Share2, X } from "lucide-react";
import { Spinner } from "@/components/Loader";
import { Btn, cx, Label, Select } from "@/components/paper/ui";
import { PANEL_CONFIG, type Panel } from "@/lib/paper/panels";
import { panelToken } from "@/lib/paper/client";
import { useStaff } from "@/lib/staff-client";
import { ALL_CAMPUSES, campusNames, NO_SHARING, sharingError, sharingOf, type CampusLite, type CampusPick, type Sharing } from "@/lib/sharing";

// ── The campus list (from Campus Management) ──────────────────────────────

let cached: Promise<CampusLite[]> | null = null;
/** Fetched once per page load and shared by every select. */
export function loadCampuses(): Promise<CampusLite[]> {
  cached ??= fetch("/api/campuses")
    .then(async (r) => {
      const d = await r.json();
      if (!r.ok) throw new Error(d.message);
      return d.campuses as CampusLite[];
    })
    .catch((e) => {
      cached = null; // try again next time
      throw e;
    });
  return cached;
}
/** Call after the director changes a campus. */
export const forgetCampuses = () => void (cached = null);

export function useCampuses(): CampusLite[] {
  const [list, setList] = useState<CampusLite[]>([]);
  useEffect(() => {
    let live = true;
    loadCampuses()
      .then((l) => live && setList(l))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return list;
}

/**
 * Campus <select> that stores the campus name. A saved value that is not in
 * the list (an old free-text branch) is still shown, so nothing is lost by
 * opening a form.
 */
export function CampusSelect({
  value,
  onChange,
  blank = "Select a campus",
  extra,
  className,
  ...rest
}: {
  value: string;
  onChange: (name: string) => void;
  blank?: string;
  /** an additional fixed first choice, e.g. the group's name for printed headers */
  extra?: string;
  className?: string;
  required?: boolean;
  id?: string;
  "aria-label"?: string;
}) {
  const campuses = useCampuses();
  const known = !value || value === extra || campuses.some((c) => c.name === value);
  return (
    <Select aria-label="Campus" {...rest} value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      {extra ? <option value={extra}>{extra}</option> : <option value="">{blank}</option>}
      {!known && <option value={value}>{value} (not in the campus list)</option>}
      {campuses.map((c) => (
        <option key={c.id} value={c.name}>
          {c.name}
        </option>
      ))}
    </Select>
  );
}

/** Tick list with "All campuses" on top. */
export function CampusChecklist({ value, onChange }: { value: CampusPick; onChange: (v: CampusPick) => void }) {
  const campuses = useCampuses();
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = campuses.filter((c) => !needle || c.name.toLowerCase().includes(needle));
  const on = (id: string) => value.all || value.ids.includes(id);
  const toggle = (id: string) => {
    const now = value.all ? campuses.map((c) => c.id) : value.ids;
    onChange({ all: false, ids: now.includes(id) ? now.filter((x) => x !== id) : [...now, id] });
  };
  const row = "flex items-start gap-2.5 px-3 py-2 text-xs cursor-pointer hover:bg-gray-50";
  return (
    <div className="border border-gray-200 rounded-lg bg-white overflow-hidden">
      <label className={cx(row, "border-b border-gray-200 font-medium text-gray-900")}>
        <input type="checkbox" className="mt-0.5" checked={value.all} onChange={(e) => onChange({ all: e.target.checked, ids: [] })} />
        <span className="flex-1">
          {ALL_CAMPUSES} <span className="text-gray-500 font-normal">({campuses.length})</span>
        </span>
        {!value.all && value.ids.length > 0 && <span className="text-brand-600">{value.ids.length} ticked</span>}
      </label>
      <div className="relative border-b border-gray-200">
        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input aria-label="Find a campus" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder="Find a campus" className="w-full pl-9 pr-3 py-2 text-xs outline-none bg-transparent" />
      </div>
      <div className="max-h-44 overflow-y-auto py-1">
        {shown.map((c) => (
          <label key={c.id} className={row}>
            <input type="checkbox" className="mt-0.5" checked={on(c.id)} onChange={() => toggle(c.id)} />
            <span className="text-gray-800">{c.name}</span>
          </label>
        ))}
        {!shown.length && <p className="px-3 py-3 text-xs text-gray-500">{campuses.length ? "No campus matches." : "No campuses yet. The director adds them in Campus Management."}</p>}
      </div>
    </div>
  );
}

/** The checklist folded into one line, for the generator forms. */
export function CampusPicker({ value, onChange }: { value: CampusPick; onChange: (v: CampusPick) => void }) {
  const campuses = useCampuses();
  const [open, setOpen] = useState(false);
  const text = value.all ? ALL_CAMPUSES : value.ids.length === 1 ? campusNames(value, campuses) : value.ids.length ? `${value.ids.length} campuses` : "Select campuses";
  return (
    <div className="space-y-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full flex items-center gap-2 bg-white border border-gray-300 px-4 py-2.5 text-xs text-left text-gray-900 font-medium rounded-lg cursor-pointer">
        <span className="flex-1 truncate">{text}</span>
        <ChevronDown size={14} className={cx("text-gray-500 transition-transform", open && "rotate-180")} />
      </button>
      {open && <CampusChecklist value={value} onChange={onChange} />}
    </div>
  );
}

// ── Private or public ─────────────────────────────────────────────────────

const WORKSPACE = { teacher: "teacher", recruitment: "recruiter", director: "director" } as const;

/** "Private or public?", asked every time an assessment is saved. */
export function SharingField({ panel, value, onChange }: { panel: Panel; value: Sharing; onChange: (s: Sharing) => void }) {
  const staff = useStaff(WORKSPACE[panel]);
  const campus = staff?.campus;
  const text = {
    teacher: {
      private: !staff ? "Teachers of your school" : campus ? `Teachers of ${campus.name}` : "Only you, until the director links your account to a campus",
      public: "Teachers of every school in the portal",
    },
    director: { private: "Only the campuses you tick", public: "Every campus in the portal" },
    recruitment: { private: "Only you", public: "Every recruiter in the portal" },
  }[panel];
  const pick = (isPublic: boolean) => onChange({ isPublic, campuses: panel === "director" ? { all: isPublic, ids: isPublic ? [] : value.campuses.ids } : value.campuses });

  return (
    <div className="space-y-3">
      <div>
        <Label>Private or public? *</Label>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Private or public">
          {[
            { v: false, icon: Lock, title: "Private", note: text.private },
            { v: true, icon: Globe, title: "Public", note: text.public },
          ].map(({ v, icon: Icon, title, note }) => {
            const on = value.isPublic === v;
            return (
              <button key={title} type="button" role="radio" aria-checked={on} onClick={() => on || pick(v)} className={cx("flex flex-col items-start text-left border p-3 gap-1 bg-white cursor-pointer transition-colors", on ? "border-brand-600 ring-1 ring-brand-600" : "border-gray-200 hover:border-gray-300")}>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-900">
                  <Icon size={13} className="text-brand-600" /> {title}
                </span>
                <span className="text-2xs text-gray-600 leading-snug">{note}</span>
              </button>
            );
          })}
        </div>
      </div>
      {panel !== "teacher" && (
        <div>
          <Label>{panel === "director" ? "Campuses *" : "Campuses you are recruiting for *"}</Label>
          <CampusChecklist
            value={value.campuses}
            onChange={(campuses) => onChange({ campuses, isPublic: panel === "director" ? campuses.all : value.isPublic })}
          />
        </div>
      )}
    </div>
  );
}

/** The same question in its own dialog, for saving an assessment that already exists. */
export function ShareDialog({
  panel,
  assessment,
  title = "Save changes",
  confirmLabel = "Save",
  onConfirm,
  onClose,
}: {
  panel: Panel;
  assessment: { isPublic?: boolean; campusIds?: string[]; recruitmentFor?: string };
  title?: string;
  confirmLabel?: string;
  /** Throw to show the message and keep the dialog open. */
  onConfirm: (s: Sharing) => Promise<void>;
  onClose: () => void;
}) {
  const [value, setValue] = useState<Sharing>(NO_SHARING);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    const prefill = (l: CampusLite[]) => setValue(sharingOf(assessment, l));
    loadCampuses().then(prefill, () => prefill([]));
    // only when the dialog opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirm = async () => {
    const problem = sharingError(panel, value);
    if (problem) return setErr(problem);
    setErr("");
    setBusy(true);
    try {
      await onConfirm(value);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save.");
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-gray-950/50 flex items-center justify-center p-4 print:hidden" role="dialog" aria-modal="true" aria-label={title}>
      <div className="bg-white border border-gray-200 shadow-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 rounded-xl">
        <div className="flex items-center">
          <h3 className="text-lg font-semibold text-gray-900 flex-1">{title}</h3>
          <Btn variant="ghost" onClick={onClose} aria-label="Close">
            <X size={16} />
          </Btn>
        </div>
        <SharingField panel={panel} value={value} onChange={setValue} />
        {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" onClick={confirm} disabled={busy}>
            {busy && <Spinner size={14} />} {confirmLabel}
          </Btn>
        </div>
      </div>
    </div>
  );
}

/** Change who can use a saved assessment without editing it. */
export function ShareButton({ panel, assessment, onSaved }: { panel: Panel; assessment: any; onSaved: (updated: any) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn onClick={() => setOpen(true)}>
        <Share2 size={14} /> Sharing
      </Btn>
      {open && (
        <ShareDialog
          panel={panel}
          assessment={assessment}
          title="Who can use this assessment?"
          onClose={() => setOpen(false)}
          onConfirm={async (s) => {
            const res = await fetch(`/api/${PANEL_CONFIG[panel].panel}/assessment/${assessment.id}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${panelToken(panel)}` },
              body: JSON.stringify(s),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(d.message || "Could not save.");
            setOpen(false);
            onSaved(d.assessment);
          }}
        />
      )}
    </>
  );
}

/** Private / public badge for cards and headings. */
export function SharingBadge({ panel, assessment: a }: { panel: Panel; assessment: { isPublic?: boolean; campusIds?: string[] } }) {
  const n = a.campusIds?.length ?? 0;
  const label = a.isPublic
    ? panel === "recruitment" ? "Public" : "Public · all schools"
    : panel === "teacher" ? (n ? "Private · your school" : "Private · only you")
    : panel === "director" ? (n ? `Private · ${n} campus${n === 1 ? "" : "es"}` : "Not shared")
    : "Private";
  return (
    <span className={cx("inline-flex items-center gap-1 px-2.5 py-0.5 text-2xs font-medium rounded-sm whitespace-nowrap border", a.isPublic ? "bg-brand-50 text-brand-600 border-brand-100" : "bg-gray-100 text-gray-600 border-gray-200")}>
      {a.isPublic ? <Globe size={9} /> : <Lock size={9} />}
      {label}
    </span>
  );
}
