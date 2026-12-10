"use client";

import { useCallback, useEffect, useState } from "react";
import { FileSpreadsheet, Pencil, Search, Trash2, UserPlus, X } from "lucide-react";
import Loader, { Spinner } from "@/components/Loader";
import StudentImport from "@/components/teacher/StudentImport";
import { Badge, Btn, Card, ConfirmDialog, Input, Label, Select } from "@/components/paper/ui";
import { useToast } from "@/components/Toast";
import { GRADES, SECTIONS } from "@/lib/grades";
import { messageOf, staffFetch } from "@/lib/staff-api";
import type { StudentInput } from "@/lib/students";

interface Student extends StudentInput {
  id: string;
  status: string;
}
interface Result {
  campus: { name: string };
  students: Student[];
  total: number;
  pages: number;
}

const EMPTY: StudentInput = { studentId: "", name: "", grade: "", section: "", parentName: "", parentPhone: "", email: "" };

export default function StudentsRegistryPage() {
  const toast = useToast();
  const [data, setData] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState({ q: "", grade: "", section: "", status: "", page: 1 });
  const [editing, setEditing] = useState<Student | "new" | null>(null);
  const [deleting, setDeleting] = useState<Student | null>(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(() => {
    const p = new URLSearchParams(Object.entries(filter).map(([k, v]) => [k, String(v)]));
    return staffFetch<Result>("teacher", `/api/students?${p}`)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e) => setError(messageOf(e)));
  }, [filter]);
  // waits for typing to pause
  useEffect(() => {
    const t = setTimeout(load, filter.q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, filter.q]);

  const set = (patch: Partial<typeof filter>) => setFilter((f) => ({ ...f, page: 1, ...patch }));
  const remove = async (s: Student) => {
    setDeleting(null);
    try {
      toast.success((await staffFetch("teacher", `/api/students/${s.id}`, "DELETE")).message);
      load();
    } catch (e) {
      toast.error(messageOf(e));
    }
  };
  const filtered = !!(filter.q || filter.grade || filter.section || filter.status);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6">
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.name}?`}
        message="They are removed from the registry. Results of exams they already took are kept. If they only left the school, set their status to Inactive instead."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)}
      />
      {editing && (
        <StudentDialog
          student={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(m) => {
            setEditing(null);
            toast.success(m);
            load();
          }}
        />
      )}
      {importing && <StudentImport onClose={() => setImporting(false)} onDone={load} />}

      <div className="flex items-start gap-4 flex-wrap">
        <div className="flex-1 min-w-[240px]">
          <h1 className="text-2xl font-semibold text-gray-900">Students Registry</h1>
          <p className="text-sm text-gray-600 mt-1">{data ? data.campus.name : "The students of your school."}</p>
        </div>
        {!error && (
          <div className="flex gap-2 flex-wrap">
            <Btn onClick={() => setImporting(true)}>
              <FileSpreadsheet size={14} /> Upload Excel
            </Btn>
            <Btn variant="primary" onClick={() => setEditing("new")}>
              <UserPlus size={14} /> Add student
            </Btn>
          </div>
        )}
      </div>

      {error ? (
        <Card className="p-6 text-sm text-red-600 flex items-center gap-3">
          {error} <Btn onClick={load}>Try again</Btn>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
            <div className="relative col-span-3">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <Input aria-label="Search students" className="!pl-9" placeholder="Search name, ID, parent or mobile" value={filter.q} onChange={(e) => set({ q: e.target.value })} />
            </div>
            <Select aria-label="Class" value={filter.grade} onChange={(e) => set({ grade: e.target.value })}>
              <option value="">All classes</option>
              {GRADES.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </Select>
            <Select aria-label="Section" value={filter.section} onChange={(e) => set({ section: e.target.value })}>
              <option value="">All sections</option>
              {SECTIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
            <Select aria-label="Status" value={filter.status} onChange={(e) => set({ status: e.target.value })}>
              <option value="">Any status</option>
              <option>Active</option>
              <option>Inactive</option>
            </Select>
          </div>

          {!data ? (
            <Loader variant="card" message="Loading students..." className="min-h-[250px]" />
          ) : data.students.length === 0 ? (
            <Card className="p-12 text-center text-sm text-gray-600">{filtered ? "No student matches these filters." : "No students yet. Upload an Excel sheet or add them one by one."}</Card>
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[760px]">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-gray-600">
                    <th className="px-5 py-3 font-medium">Student</th>
                    <th className="px-5 py-3 font-medium">Class</th>
                    <th className="px-5 py-3 font-medium">Parent</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {data.students.map((s) => (
                    <tr key={s.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <p className="font-medium text-gray-900">{s.name}</p>
                        <p className="text-gray-500">{s.studentId}</p>
                      </td>
                      <td className="px-5 py-3 text-gray-700">
                        {s.grade} · {s.section}
                      </td>
                      <td className="px-5 py-3 text-gray-700">
                        <p>{s.parentName || "Not given"}</p>
                        <p className="text-gray-500">{[s.parentPhone, s.email].filter(Boolean).join(" · ")}</p>
                      </td>
                      <td className="px-5 py-3">
                        <Badge tone={s.status === "Active" ? "green" : "gray"}>{s.status}</Badge>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-2">
                          <Btn onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}>
                            <Pencil size={13} /> Edit
                          </Btn>
                          <Btn variant="danger" onClick={() => setDeleting(s)} aria-label={`Delete ${s.name}`}>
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
          {data && data.total > 0 && (
            <div className="flex items-center justify-between text-xs text-gray-600">
              <span>
                {data.total} student{data.total === 1 ? "" : "s"}
              </span>
              {data.pages > 1 && (
                <div className="flex items-center gap-2">
                  <Btn disabled={filter.page <= 1} onClick={() => set({ page: filter.page - 1 })}>
                    Previous
                  </Btn>
                  Page {filter.page} of {data.pages}
                  <Btn disabled={filter.page >= data.pages} onClick={() => set({ page: filter.page + 1 })}>
                    Next
                  </Btn>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function StudentDialog({ student, onClose, onSaved }: { student: Student | null; onClose: () => void; onSaved: (m: string) => void }) {
  const [form, setForm] = useState<StudentInput & { status: string }>(student ?? { ...EMPTY, status: "Active" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = (k: keyof StudentInput, label: string) => ({
    "aria-label": label,
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value }),
  });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = student ? await staffFetch("teacher", `/api/students/${student.id}`, "PATCH", form) : await staffFetch("teacher", "/api/students", "POST", form);
      onSaved(d.message);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  const title = student ? "Edit student" : "Add student";
  return (
    <div className="fixed inset-0 z-[200] bg-gray-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <form onSubmit={save} className="bg-white border border-gray-200 shadow-lg w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4 rounded-xl">
        <div className="flex items-center">
          <h2 className="text-lg font-semibold text-gray-900 flex-1">{title}</h2>
          <Btn variant="ghost" onClick={onClose} aria-label="Close">
            <X size={16} />
          </Btn>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label>Student ID *</Label>
            <Input required {...field("studentId", "Student ID")} />
          </div>
          <div>
            <Label>Full name *</Label>
            <Input required {...field("name", "Full name")} />
          </div>
          <div>
            <Label>Class *</Label>
            <Select required {...field("grade", "Class of the student")}>
              <option value="">Select a class</option>
              {GRADES.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Section *</Label>
            <Select required {...field("section", "Section of the student")}>
              <option value="">Select a section</option>
              {SECTIONS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Parent name</Label>
            <Input {...field("parentName", "Parent name")} />
          </div>
          <div>
            <Label>Parent mobile</Label>
            <Input type="tel" {...field("parentPhone", "Parent mobile")} />
          </div>
          <div>
            <Label>Email</Label>
            <Input type="email" {...field("email", "Email")} />
          </div>
          {student && (
            <div>
              <Label>Status</Label>
              <Select aria-label="Status of the student" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option>Active</option>
                <option value="Inactive">Inactive (left the school)</option>
              </Select>
            </div>
          )}
        </div>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn type="submit" variant="primary" disabled={busy}>
            {busy && <Spinner size={14} />} {student ? "Save changes" : "Add student"}
          </Btn>
        </div>
      </form>
    </div>
  );
}
