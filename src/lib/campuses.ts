/** Server-only: campus lookups and the rules for who can use an assessment. */
import { prisma } from "@/lib/db";
import { staffFromRequest } from "@/lib/access";
import type { Panel } from "@/lib/paper/panels";
import { ALL_CAMPUSES } from "@/lib/sharing";

const key = (v: unknown) => String(v ?? "").trim().toLowerCase();

export const UNKNOWN_CAMPUS = "Choose a campus from the list. The director can add new ones in Campus Management.";

/** Finds campuses by name or short code, ignoring case. */
export async function campusFinder() {
  const all = await prisma.campus.findMany({ select: { id: true, name: true, code: true } });
  return (value: unknown) => {
    const k = key(value);
    if (!k) return undefined;
    return all.find((c) => key(c.name) === k) ?? all.find((c) => key(c.code) === k);
  };
}

/** The teacher columns for a campus name, or null when there is no such campus. */
export async function campusFields(value: unknown) {
  const c = (await campusFinder())(value);
  return c ? { campusId: c.id, branch: c.name } : null;
}

type Viewer = { id: string; campusId: string | null };

/** Can this teacher or principal open, host and copy the assessment? */
export const canUse = (t: Viewer, a: { createdById: string; isPublic: boolean; campusIds: string[] }) =>
  a.createdById === t.id || a.isPublic || (!!t.campusId && a.campusIds.includes(t.campusId));

export async function teacherCanUse(teacherId: string, a: Parameters<typeof canUse>[1]) {
  if (a.createdById === teacherId || a.isPublic) return true;
  const t = await prisma.teacher.findUnique({ where: { id: teacherId }, select: { id: true, campusId: true } });
  return !!t && canUse(t, a);
}

export class SharingError extends Error {}

/**
 * The sharing columns to store, from the private / public answer in a request.
 * Returns {} when the request does not mention sharing (nothing changes).
 */
export async function sharingData(panel: Panel, body: { isPublic?: unknown; campuses?: { all?: unknown; ids?: unknown } }, teacherId?: string) {
  if (panel === "teacher") {
    if (typeof body.isPublic !== "boolean") return {};
    const t = await prisma.teacher.findUnique({ where: { id: teacherId }, select: { campusId: true } });
    return { isPublic: body.isPublic, campusIds: !body.isPublic && t?.campusId ? [t.campusId] : [] };
  }
  if (!body.campuses) return panel === "recruitment" && typeof body.isPublic === "boolean" ? { isPublic: body.isPublic } : {};
  const all = panel === "director" ? body.isPublic === true : body.campuses.all === true;
  const ids = Array.isArray(body.campuses.ids) ? body.campuses.ids.map(String) : [];
  const found = all ? [] : await prisma.campus.findMany({ where: { id: { in: ids } }, orderBy: { name: "asc" } });
  if (!all && !found.length) throw new SharingError("Tick at least one campus, or choose all campuses.");
  return { isPublic: body.isPublic === true, campusIds: found.map((c) => c.id), recruitmentFor: all ? ALL_CAMPUSES : found.map((c) => c.name).join("; ") };
}

/** The signed-in teacher or principal together with their campus (for the student registry). */
export async function teacherWithCampus(request: Request) {
  const user = await staffFromRequest(request);
  if (!user) return { error: "Please sign in again.", status: 401 } as const;
  if (user.role !== "Teacher" && user.role !== "Principal") return { error: "Only teachers and principals can open the student registry.", status: 403 } as const;
  if (!user.campus) return { error: "Your account is not linked to a campus yet. Ask the director to set it in Admins Management.", status: 409 } as const;
  return { user, campus: user.campus } as const;
}
