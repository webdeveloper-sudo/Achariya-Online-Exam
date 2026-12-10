/** Server-only: who is signed in, and which admin pages they can open. */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { signToken, verifyToken } from "@/lib/auth";
import { ALL_ADMIN_PAGES, cleanPages, type AdminPage, type StaffRole, type StaffUser } from "@/lib/admin-pages";

type Claims = { id: string; role: string };

function staffUser(row: { id: string; email: string }, name: string, role: StaffRole, pages: AdminPage[]): StaffUser {
  const workspace = { Director: "/director/dashboard", Admin: "/admin/dashboard", Recruiter: "/recruitment/dashboard", Teacher: "/teacher/dashboard", Principal: "/teacher/dashboard" }[role];
  return { id: row.id, email: row.email, name, role, pages, home: role === "Principal" && pages.length ? "/admin/dashboard" : workspace };
}

export const directorUser = (d: { id: string; email: string; name: string }) => staffUser(d, d.name, "Director", ALL_ADMIN_PAGES);
export const adminUser = (a: { id: string; email: string; name: string; pages: string[] }) => staffUser(a, a.name || "Admin", "Admin", cleanPages(a.pages));
export const recruiterUser = (r: { id: string; email: string; name: string }) => staffUser(r, r.name, "Recruiter", []);
export const teacherUser = (t: { id: string; email: string; userName: string; staffRole: string; pages: string[]; campusId: string | null; branch: string }): StaffUser => ({
  ...staffUser(t, t.userName, t.staffRole === "Principal" ? "Principal" : "Teacher", cleanPages(t.pages)),
  campus: t.campusId ? { id: t.campusId, name: t.branch } : null,
});

/**
 * Token + user for a signed-in person. Principals use the teacher workspace,
 * so their token carries the "Teacher" role the teacher APIs expect; pages are
 * not stored in the token because they are always read from the database.
 */
export function sessionFor(user: StaffUser) {
  return {
    token: signToken({ id: user.id, email: user.email, name: user.name, role: user.role === "Principal" ? "Teacher" : user.role }),
    user,
  };
}

/** Load the person behind a token. Null when the account is gone or switched off. */
export async function loadStaff(claims: Claims | null): Promise<StaffUser | null> {
  if (!claims?.id) return null;
  const where = { id: claims.id };
  if (claims.role === "Director") {
    const d = await prisma.director.findUnique({ where });
    return d && directorUser(d);
  }
  if (claims.role === "Admin") {
    const a = await prisma.admin.findUnique({ where });
    return a && adminUser(a);
  }
  if (claims.role === "Recruiter") {
    const r = await prisma.recruiter.findUnique({ where });
    return r && recruiterUser(r);
  }
  if (claims.role === "Teacher") {
    const t = await prisma.teacher.findUnique({ where });
    return t && t.activated && t.status !== "Inactive" ? teacherUser(t) : null;
  }
  return null;
}

export async function staffFromRequest(request: Request): Promise<StaffUser | null> {
  const h = request.headers.get("authorization");
  return h?.startsWith("Bearer ") ? loadStaff(verifyToken(h.slice(7))) : null;
}

/** Can this token open an admin page right now? */
export async function canOpenPage(claims: Claims, page: AdminPage): Promise<boolean> {
  return !!(await loadStaff(claims))?.pages.includes(page);
}

const deny = (status: number, message: string) => NextResponse.json({ success: false, message }, { status });

/** `{ user }` when allowed, otherwise `{ denied }` with the response to return. */
export async function requirePage(request: Request, page: AdminPage): Promise<{ user: StaffUser; denied?: never } | { user?: never; denied: NextResponse }> {
  const user = await staffFromRequest(request);
  if (!user) return { denied: deny(401, "Please sign in again.") };
  if (!user.pages.includes(page)) return { denied: deny(403, "You don't have access to this page. Ask the director to turn it on for you.") };
  return { user };
}

export async function requireDirector(request: Request): Promise<{ user: StaffUser; denied?: never } | { user?: never; denied: NextResponse }> {
  const user = await staffFromRequest(request);
  if (!user) return { denied: deny(401, "Please sign in again.") };
  if (user.role !== "Director") return { denied: deny(403, "Only the director can do this.") };
  return { user };
}

export const normalizeEmail = (v: unknown) => String(v ?? "").toLowerCase().trim();

/**
 * Every account with this email, strongest role first. The login works out the
 * role from the email, so the order decides which account wins. Matches are
 * re-checked in code because a case-insensitive SQL match treats _ and % as
 * wildcards.
 */
export async function findAccounts(rawEmail: string) {
  const email = normalizeEmail(rawEmail);
  if (!email) return [];
  const where = { email: { equals: email, mode: "insensitive" as const } };
  const [directors, admins, recruiters, teachers] = await Promise.all([
    prisma.director.findMany({ where }),
    prisma.admin.findMany({ where }),
    prisma.recruiter.findMany({ where }),
    prisma.teacher.findMany({ where }),
  ]);
  return [
    ...directors.map((row) => ({ kind: "director" as const, id: row.id, email: row.email, hash: row.passwordHash as string | null, blocked: null, user: directorUser(row) })),
    ...admins.map((row) => ({ kind: "admin" as const, id: row.id, email: row.email, hash: row.passwordHash as string | null, blocked: null, user: adminUser(row) })),
    ...recruiters.map((row) => ({ kind: "recruiter" as const, id: row.id, email: row.email, hash: row.passwordHash as string | null, blocked: null, user: recruiterUser(row) })),
    ...teachers.map((row) => ({
      kind: "teacher" as const,
      id: row.id,
      email: row.email,
      hash: row.password,
      blocked: !row.activated || !row.password ? ("not_activated" as const) : row.status === "Inactive" ? ("inactive" as const) : null,
      user: teacherUser(row),
    })),
  ].filter((a) => normalizeEmail(a.email) === email);
}

/** An email can belong to one staff account only. */
export async function emailTaken(email: string, exceptId?: string) {
  return (await findAccounts(email)).some((a) => a.id !== exceptId);
}
