"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { forgetCampuses } from "@/components/CampusFields";
import Loader, { Spinner } from "@/components/Loader";
import { Badge, Btn, Card, ConfirmDialog, Input, Label, Select } from "@/components/paper/ui";
import { useToast } from "@/components/Toast";
import { messageOf, staffFetch } from "@/lib/staff-api";

interface Campus {
  id: string;
  name: string;
  code: string;
  city: string;
  status: string;
  staff: number;
  students: number;
}
interface Unmatched {
  branch: string;
  staff: number;
}

const API = "/api/director/campuses";

export default function CampusManagementPage() {
  const toast = useToast();
  const [campuses, setCampuses] = useState<Campus[] | null>(null);
  const [unmatched, setUnmatched] = useState<Unmatched[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Campus | "new" | null>(null);
  const [deleting, setDeleting] = useState<Campus | null>(null);

  const load = useCallback(
    () =>
      staffFetch("director", API)
        .then((d) => {
          setCampuses(d.campuses);
          setUnmatched(d.unmatched);
          setError("");
          forgetCampuses();
        })
        .catch((e) => setError(messageOf(e))),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const done = (message: string) => {
    setEditing(null);
    toast.success(message);
    load();
  };
  const remove = async (c: Campus) => {
    setDeleting(null);
    try {
      done((await staffFetch("director", `${API}/${c.id}`, "DELETE")).message);
    } catch (e) {
      toast.error(messageOf(e), 8000);
    }
  };

  const q = query.trim().toLowerCase();
  const shown = (campuses ?? []).filter((c) => !q || [c.name, c.code, c.city].some((v) => v.toLowerCase().includes(q)));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 pb-12 space-y-6">
      <ConfirmDialog
        open={!!deleting}
        title="Delete this campus?"
        message={`${deleting?.name ?? ""} will be removed from every list. This can't be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)}
      />
      {editing && <CampusDialog campus={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={done} />}

      <div className="flex items-start gap-4 flex-wrap">
        <div className="flex-1 min-w-[240px]">
          <h1 className="text-2xl font-semibold text-gray-900">Campus Management</h1>
          <p className="text-sm text-gray-600 mt-1">The schools and colleges shown when adding staff, building assessments and joining exams.</p>
        </div>
        <Btn variant="primary" onClick={() => setEditing("new")}>
          <Plus size={14} /> Add campus
        </Btn>
      </div>

      {unmatched.length > 0 && campuses && <MatchBranches rows={unmatched} campuses={campuses.filter((c) => c.status === "Active")} onDone={done} />}

      <div className="relative max-w-md">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <Input aria-label="Search campuses" className="!pl-9" placeholder="Search name, short name or city" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {error ? (
        <Card className="p-6 text-sm text-red-600 flex items-center gap-3">
          {error} <Btn onClick={load}>Try again</Btn>
        </Card>
      ) : !campuses ? (
        <Loader variant="card" message="Loading campuses..." className="min-h-[250px]" />
      ) : shown.length === 0 ? (
        <Card className="p-12 text-center text-sm text-gray-600">{q ? "No campus matches your search." : "No campuses yet. Use Add campus to add the first one."}</Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-gray-600">
                <th className="px-5 py-3 font-medium">Campus</th>
                <th className="px-5 py-3 font-medium">City</th>
                <th className="px-5 py-3 font-medium text-right">Staff</th>
                <th className="px-5 py-3 font-medium text-right">Students</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {shown.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3">
                    <p className="font-medium text-gray-900">{c.name}</p>
                    {c.code && <p className="text-gray-500 mt-0.5">{c.code}</p>}
                  </td>
                  <td className="px-5 py-3 text-gray-700">{c.city || "Not set"}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{c.staff}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{c.students}</td>
                  <td className="px-5 py-3">
                    <Badge tone={c.status === "Active" ? "green" : "gray"}>{c.status}</Badge>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <Btn onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}>
                        <Pencil size={13} /> Edit
                      </Btn>
                      <Btn variant="danger" onClick={() => setDeleting(c)} aria-label={`Delete ${c.name}`}>
                        <Trash2 size={13} />
                      </Btn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

/** Staff added before this page existed have a typed branch name; link each name to a campus. */
function MatchBranches({ rows, campuses, onDone }: { rows: Unmatched[]; campuses: Campus[]; onDone: (m: string) => void }) {
  const toast = useToast();
  const [pick, setPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const link = async (branch: string) => {
    setBusy(branch);
    try {
      onDone((await staffFetch("director", `${API}/match`, "POST", { branch, campusId: pick[branch] })).message);
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card className="p-5 space-y-3 !border-amber-200">
      <div className="flex gap-2 text-sm text-gray-900">
        <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-medium">Some staff have a branch that is not in the list</p>
          <p className="text-xs text-gray-600">Choose the campus for each one. Until then these staff cannot use their school&apos;s private assessments or the student registry.</p>
        </div>
      </div>
      <div className="divide-y divide-gray-200">
        {rows.map((r) => (
          <div key={r.branch} className="flex items-center gap-3 py-2 flex-wrap">
            <span className="text-xs font-medium text-gray-900 w-56">
              {r.branch || "(empty)"} <span className="text-gray-500 font-normal">· {r.staff} staff</span>
            </span>
            <Select aria-label={`Campus for ${r.branch}`} className="flex-1 min-w-[220px] max-w-xl" value={pick[r.branch] || ""} onChange={(e) => setPick({ ...pick, [r.branch]: e.target.value })}>
              <option value="">Select a campus</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Btn variant="primary" disabled={!pick[r.branch] || busy !== null} onClick={() => link(r.branch)}>
              {busy === r.branch && <Spinner size={14} />} Link
            </Btn>
          </div>
        ))}
      </div>
    </Card>
  );
}

function CampusDialog({ campus, onClose, onSaved }: { campus: Campus | null; onClose: () => void; onSaved: (m: string) => void }) {
  const [form, setForm] = useState({ name: campus?.name ?? "", code: campus?.code ?? "", city: campus?.city ?? "", status: campus?.status ?? "Active" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = campus ? await staffFetch("director", `${API}/${campus.id}`, "PATCH", form) : await staffFetch("director", API, "POST", form);
      onSaved(d.message);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  const title = campus ? "Edit campus" : "Add campus";
  return (
    <div className="fixed inset-0 z-[200] bg-gray-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <form onSubmit={save} className="bg-white border border-gray-200 shadow-lg w-full max-w-lg p-6 space-y-4 rounded-xl">
        <div className="flex items-center">
          <h2 className="text-lg font-semibold text-gray-900 flex-1">{title}</h2>
          <Btn variant="ghost" onClick={onClose} aria-label="Close">
            <X size={16} />
          </Btn>
        </div>
        <div>
          <Label>Campus name *</Label>
          <Input required aria-label="Campus name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          {campus && form.name !== campus.name && <p className="text-2xs text-gray-600 mt-1">The new name is also used for its staff and saved assessments.</p>}
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label>Short name</Label>
            <Input aria-label="Short name" placeholder="e.g. ABSM TT" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            <p className="text-2xs text-gray-600 mt-1">Can be used in Excel sheets instead of the full name.</p>
          </div>
          <div>
            <Label>City or area</Label>
            <Input aria-label="City or area" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
        </div>
        {campus && (
          <div>
            <Label>Status</Label>
            <Select aria-label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option>Active</option>
              <option value="Inactive">Inactive (hidden from lists)</option>
            </Select>
          </div>
        )}
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn type="submit" variant="primary" disabled={busy}>
            {busy && <Spinner size={14} />} {campus ? "Save changes" : "Add campus"}
          </Btn>
        </div>
      </form>
    </div>
  );
}
