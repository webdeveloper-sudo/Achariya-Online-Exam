"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, FileSpreadsheet, KeyRound, RefreshCw, Search, Trash2, UserPlus, X } from "lucide-react";
import Loader, { Spinner } from "@/components/Loader";
import { CampusSelect } from "@/components/CampusFields";
import { PageAccess } from "@/components/director/PageAccess";
import { Badge, Btn, Card, ConfirmDialog, Input, Label, Select } from "@/components/paper/ui";
import { useToast } from "@/components/Toast";
import { ADMIN_PAGES, ALL_ADMIN_PAGES, type AdminPage } from "@/lib/admin-pages";

interface Person {
  kind: "admin" | "staff";
  id: string;
  role: "Admin" | "Principal" | "Teacher";
  name: string;
  email: string;
  pages: AdminPage[];
  status: string;
  activated: boolean;
  userId: string;
  branch: string;
  campusId: string | null;
  designation: string;
  assessments: number;
}

const TABS = ["All", "Admin", "Principal", "Teacher"] as const;
const TAB_LABEL = { All: "Everyone", Admin: "Admins", Principal: "Principals", Teacher: "Teachers" };

async function staffApi(path = "", method = "GET", body?: unknown) {
  const res = await fetch(`/api/director/staff${path}`, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${localStorage.getItem("directorToken")}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Something went wrong.");
  return data;
}
const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export default function AdminsManagementPage() {
  const toast = useToast();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]>("All");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Person | null>(null);
  const [deleting, setDeleting] = useState<Person | null>(null);

  const load = useCallback(
    () =>
      staffApi()
        .then((d) => {
          setPeople(d.people);
          setError("");
        })
        .catch((e) => setError(messageOf(e))),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const remove = async (p: Person) => {
    setDeleting(null);
    try {
      const d = await staffApi(`/${p.id}?kind=${p.kind}`, "DELETE");
      toast.success(d.message);
      load();
    } catch (e) {
      toast.error(messageOf(e));
    }
  };

  const q = query.trim().toLowerCase();
  const shown = (people ?? []).filter((p) => (tab === "All" || p.role === tab) && (!q || [p.name, p.email, p.userId, p.branch, p.designation].some((v) => v.toLowerCase().includes(q))));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 pb-12 space-y-6">
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.name}?`}
        message={
          deleting?.assessments
            ? `This also deletes their ${deleting.assessments} saved assessment${deleting.assessments === 1 ? "" : "s"}. This can't be undone. To stop access but keep everything, set their status to Inactive instead.`
            : "They will no longer be able to sign in. This can't be undone."
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)}
      />
      {editing && (
        <EditPerson
          key={editing.id}
          person={editing}
          onClose={() => setEditing(null)}
          onSaved={(m) => {
            setEditing(null);
            toast.success(m);
            load();
          }}
        />
      )}

      <div className="flex items-start gap-4 flex-wrap">
        <div className="flex-1 min-w-[240px]">
          <h1 className="text-2xl font-semibold text-gray-900">Admins Management</h1>
          <p className="text-sm text-gray-600 mt-1">Add or remove staff and choose which admin pages each person can open.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href="/director/teachers" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-gray-300 hover:border-brand-600 hover:text-brand-600 rounded-lg">
            <ClipboardList size={14} /> Evaluation records
          </Link>
          <Link href="/director/teachers/onboard" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-gray-300 hover:border-brand-600 hover:text-brand-600 rounded-lg">
            <FileSpreadsheet size={14} /> Bulk add teachers
          </Link>
          <Link href="/director/admins/new" className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-brand-600 border border-brand-600 text-white hover:bg-brand-700 rounded-lg">
            <UserPlus size={14} /> Add admin
          </Link>
        </div>
      </div>

      <div className="flex items-end gap-4 flex-wrap justify-between border-b border-gray-200">
        <div className="flex overflow-x-auto" role="tablist">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-4 py-3 text-xs font-medium border-b-2 -mb-px whitespace-nowrap cursor-pointer ${tab === t ? "border-brand-600 text-brand-600" : "border-transparent text-gray-600 hover:text-gray-900"}`}>
              {TAB_LABEL[t]} {people && <span className="text-gray-500 ml-1">{people.filter((p) => t === "All" || p.role === t).length}</span>}
            </button>
          ))}
        </div>
        <div className="flex gap-2 pb-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <Input aria-label="Search staff" className="!pl-9" placeholder="Search name, email, ID or campus" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Btn onClick={load} aria-label="Reload">
            <RefreshCw size={14} />
          </Btn>
        </div>
      </div>

      {error ? (
        <Card className="p-6 text-sm text-red-600 flex items-center gap-3">
          {error} <Btn onClick={load}>Try again</Btn>
        </Card>
      ) : !people ? (
        <Loader variant="card" message="Loading staff..." className="min-h-[250px]" />
      ) : shown.length === 0 ? (
        <Card className="p-12 text-center text-sm text-gray-600">{q ? "No one matches your search." : "No one here yet. Use Add admin to add the first person."}</Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-gray-600">
                <th className="px-5 py-3 font-medium">Person</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Admin pages</th>
                <th className="px-5 py-3 font-medium">Account</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {shown.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50 align-top">
                  <td className="px-5 py-4">
                    <p className="font-medium text-sm text-gray-900">{p.name}</p>
                    <p className="text-gray-600">{p.email || "No email"}</p>
                    {p.kind === "staff" && <p className="text-gray-500 mt-0.5">{[p.userId, p.designation, p.branch].filter(Boolean).join(" · ")}</p>}
                    {p.kind === "staff" && !p.campusId && <Badge tone="amber">Campus not in the list</Badge>}
                  </td>
                  <td className="px-5 py-4">
                    <Badge tone={p.role === "Admin" ? "blue" : p.role === "Principal" ? "amber" : "gray"}>{p.role}</Badge>
                  </td>
                  <td className="px-5 py-4 max-w-[280px] text-gray-700 leading-relaxed">
                    {p.pages.length === 0 ? <span className="text-gray-500">None</span> : p.pages.length === ALL_ADMIN_PAGES.length ? "All admin pages" : ADMIN_PAGES.filter((x) => p.pages.includes(x.id)).map((x) => x.label).join(", ")}
                  </td>
                  <td className="px-5 py-4">
                    <Badge tone={!p.activated ? "amber" : p.status === "Inactive" ? "red" : "green"}>{!p.activated ? "Not activated" : p.status}</Badge>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-2">
                      <Btn onClick={() => setEditing(p)}>
                        <KeyRound size={13} /> Edit access
                      </Btn>
                      <Btn variant="danger" onClick={() => setDeleting(p)} aria-label={`Delete ${p.name}`}>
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

function EditPerson({ person, onClose, onSaved }: { person: Person; onClose: () => void; onSaved: (message: string) => void }) {
  const [form, setForm] = useState({ name: person.name, email: person.email, role: person.role, status: person.status, branch: person.branch, password: "" });
  const [pages, setPages] = useState<AdminPage[]>(person.pages);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const staff = person.kind === "staff";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await staffApi(`/${person.id}`, "PATCH", {
        kind: person.kind,
        name: form.name,
        pages,
        ...(form.email !== person.email ? { email: form.email } : {}),
        ...(form.password ? { password: form.password } : {}),
        ...(staff ? { role: form.role, status: form.status, ...(form.branch !== person.branch ? { branch: form.branch } : {}) } : {}),
      });
      onSaved(d.message);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-gray-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={`Edit ${person.name}`}>
      <form onSubmit={save} className="bg-white border border-gray-200 shadow-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5 rounded-xl">
        <div className="flex items-start">
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">{person.name}</h2>
            <p className="text-xs text-gray-500">Changes apply straight away, without signing in again.</p>
          </div>
          <Btn variant="ghost" onClick={onClose} aria-label="Close">
            <X size={16} />
          </Btn>
        </div>
        <PageAccess value={pages} onChange={setPages} />
        <div className="grid sm:grid-cols-2 gap-4 border-t border-gray-100 pt-5">
          <div>
            <Label>Name</Label>
            <Input required aria-label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <Label>Email</Label>
            <Input type="email" aria-label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          {staff && (
            <>
              <div>
                <Label>Role</Label>
                <Select aria-label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Person["role"] })}>
                  <option>Teacher</option>
                  <option>Principal</option>
                </Select>
              </div>
              <div>
                <Label>Campus</Label>
                <CampusSelect required value={form.branch} onChange={(branch) => setForm({ ...form, branch })} />
              </div>
              <div>
                <Label>Status</Label>
                <Select aria-label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option>Active</option>
                  <option>On Leave</option>
                  <option value="Inactive">Inactive (can&apos;t sign in)</option>
                </Select>
              </div>
            </>
          )}
          <div>
            <Label>New password</Label>
            <Input type="password" aria-label="New password" minLength={8} autoComplete="new-password" placeholder="Leave empty to keep the current one" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
        </div>
        {error && <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">{error}</p>}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn type="submit" variant="primary" disabled={busy}>
            {busy && <Spinner size={14} />} Save changes
          </Btn>
        </div>
      </form>
    </div>
  );
}
