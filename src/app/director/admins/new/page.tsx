"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, GraduationCap, School, ShieldCheck, UserPlus } from "lucide-react";
import { Spinner } from "@/components/Loader";
import { CampusSelect } from "@/components/CampusFields";
import { PageAccess } from "@/components/director/PageAccess";
import { Btn, Card, Input, Label } from "@/components/paper/ui";
import { useToast } from "@/components/Toast";
import type { AdminPage } from "@/lib/admin-pages";

type Role = "Admin" | "Principal" | "Teacher";

const ROLES: { id: Role; icon: typeof School; text: string }[] = [
  { id: "Admin", icon: ShieldCheck, text: "Office staff. Opens only the admin pages you tick." },
  { id: "Principal", icon: School, text: "Own teaching workspace, plus the admin pages you tick." },
  { id: "Teacher", icon: GraduationCap, text: "Own teaching workspace. Admin pages are optional." },
];

const EMPTY = { name: "", email: "", password: "", userId: "", branch: "", designation: "", mobileNo: "", joiningDate: "" };

export default function AddAdminPage() {
  const router = useRouter();
  const toast = useToast();
  const [role, setRole] = useState<Role>("Admin");
  const [form, setForm] = useState(EMPTY);
  const [pages, setPages] = useState<AdminPage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const field = (k: keyof typeof EMPTY) => ({ id: k, value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value }) });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/director/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("directorToken")}` },
        body: JSON.stringify({ ...form, role, pages }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Could not add this person.");
      toast.success(data.message);
      router.push("/director/admins");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add this person.");
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 pb-12 space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/director/admins" aria-label="Back to Admins Management" className="p-2.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-600 rounded-lg">
          <ArrowLeft size={16} />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Add Admin</h1>
          <p className="text-sm text-gray-600">Add an admin, principal or teacher and choose what they can open. Everyone signs in at /admin.</p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-5">
        <div className="grid sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Role">
          {ROLES.map(({ id, icon: Icon, text }) => (
            <button key={id} type="button" role="radio" aria-checked={role === id} onClick={() => setRole(id)} className={`text-left border p-4 space-y-1.5 bg-white transition-colors cursor-pointer ${role === id ? "border-brand-600 ring-1 ring-brand-600" : "border-gray-200 hover:border-gray-300"}`}>
              <Icon size={20} className="text-brand-600" />
              <span className="block font-semibold text-sm text-gray-900">{id}</span>
              <span className="block text-2xs text-gray-600 leading-relaxed">{text}</span>
            </button>
          ))}
        </div>

        <Card className="p-5 grid sm:grid-cols-2 gap-4">
          <div>
            <Label>Full name *</Label>
            <Input required aria-label="Full name" {...field("name")} />
          </div>
          <div>
            <Label>Email (used to sign in) *</Label>
            <Input required type="email" aria-label="Email" autoComplete="off" {...field("email")} />
          </div>
          {role !== "Admin" && (
            <>
              <div>
                <Label>Employee ID *</Label>
                <Input required aria-label="Employee ID" {...field("userId")} />
              </div>
              <div>
                <Label>Campus *</Label>
                <CampusSelect required value={form.branch} onChange={(branch) => setForm({ ...form, branch })} />
              </div>
              <div>
                <Label>Designation</Label>
                <Input aria-label="Designation" placeholder={role} {...field("designation")} />
              </div>
              <div>
                <Label>Mobile number</Label>
                <Input type="tel" aria-label="Mobile number" {...field("mobileNo")} />
              </div>
              <div>
                <Label>Joining date</Label>
                <Input type="date" aria-label="Joining date" {...field("joiningDate")} />
              </div>
            </>
          )}
          <div>
            <Label>{role === "Admin" ? "Password *" : "Password (optional)"}</Label>
            <Input type="password" aria-label="Password" required={role === "Admin"} minLength={8} autoComplete="new-password" {...field("password")} />
            <p className="text-2xs text-gray-500 mt-1">
              At least 8 characters.{role !== "Admin" && " Leave empty to let them activate the account with a code sent to their email."}
            </p>
          </div>
        </Card>

        <Card className="p-5">
          <PageAccess value={pages} onChange={setPages} />
        </Card>

        {error && (
          <p role="alert" className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-200 px-4 py-3 rounded-lg">
            <AlertCircle size={16} className="shrink-0" /> {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Btn onClick={() => router.push("/director/admins")}>Cancel</Btn>
          <Btn type="submit" variant="primary" disabled={busy}>
            {busy ? <Spinner size={14} /> : <UserPlus size={14} />} Add {role.toLowerCase()}
          </Btn>
        </div>
      </form>
    </div>
  );
}
