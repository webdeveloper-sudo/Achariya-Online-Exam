/**
 * Server-only helpers: authenticate a panel user, and read/write v2 papers in
 * the right assessment table for that panel.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyToken } from "@/lib/auth";
import { AiError } from "@/lib/ai/error";
import { sharingData, SharingError } from "@/lib/campuses";
import { PANEL_CONFIG, type Panel } from "./panels";
import { flattenToLegacy, normalizeIds, paperMarks } from "./utils";
import { parsePaper, type Paper } from "./schema";

export interface PanelUser {
  panel: Panel;
  id: string;
  email: string;
  name: string;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) return NextResponse.json({ success: false, message: err.message }, { status: err.status });
  if (err instanceof AiError) return NextResponse.json({ success: false, message: err.message }, { status: 502 });
  if (err instanceof SharingError) return NextResponse.json({ success: false, message: err.message }, { status: 400 });
  if (err && typeof err === "object" && "issues" in err) {
    return NextResponse.json({ success: false, message: "The paper is not valid.", issues: (err as any).issues }, { status: 400 });
  }
  console.error("[paper]", err);
  return NextResponse.json(
    { success: false, message: "Internal server error: " + ((err as Error)?.message || "unknown") },
    { status: 500 },
  );
}

/** Verify the Bearer token and return the panel user. */
export async function requirePanelUser(request: Request): Promise<PanelUser> {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) throw new HttpError(401, "Access denied: missing token.");
  const decoded = verifyToken(header.slice(7));
  if (!decoded) throw new HttpError(401, "Access denied: invalid or expired token.");

  const panel = (Object.keys(PANEL_CONFIG) as Panel[]).find((p) => PANEL_CONFIG[p].jwtRole === decoded.role);
  if (!panel) throw new HttpError(403, "This account cannot create assessments.");

  if (panel === "teacher") {
    const t = await prisma.teacher.findUnique({ where: { id: decoded.id } });
    if (!t) throw new HttpError(404, "Teacher account not found.");
    return { panel, id: t.id, email: t.email, name: t.userName };
  }
  if (panel === "recruitment") {
    const r = await prisma.recruiter.findUnique({ where: { id: decoded.id } });
    if (!r) throw new HttpError(404, "Recruiter account not found.");
    return { panel, id: r.id, email: r.email, name: r.name };
  }
  const d = await prisma.director.findUnique({ where: { id: decoded.id } });
  if (!d) throw new HttpError(404, "Director account not found.");
  return { panel, id: d.id, email: d.email, name: d.name };
}

/** Panel-specific metadata sent with a save (all optional, sensible defaults). */
export interface PaperMeta {
  title?: string;
  durationMin?: number;
  source?: "ai" | "pdf";
  // teacher
  subject?: string;
  lesson?: string;
  // recruitment / director
  teaching?: string;
  department?: string;
  position?: string;
  /** private / public answer and the ticked campuses (see src/lib/sharing.ts) */
  isPublic?: boolean;
  campuses?: { all: boolean; ids: string[] };
  /** director only: who sits the assessment */
  audience?: "teachers" | "students";
  date?: string;
  day?: string;
}

function preparePaper(input: unknown) {
  const paper = normalizeIds(parsePaper(input));
  return { paper, legacy: flattenToLegacy(paper), totalMarks: paperMarks(paper) };
}

export async function createPaperAssessment(user: PanelUser, meta: PaperMeta, paperInput: unknown) {
  const { paper, legacy } = preparePaper(paperInput);
  const title = (meta.title || paper.title || "Untitled paper").trim();
  paper.title = title;
  const duration = Math.max(1, Math.round(meta.durationMin || paper.durationMin || 30));
  paper.durationMin = duration;
  const common = { title, duration, questions: legacy as any, paper: paper as any, format: 2, source: meta.source || "ai" };
  const today = new Date();
  const date = meta.date || today.toLocaleDateString("en-IN");
  const day = meta.day || today.toLocaleDateString("en-IN", { weekday: "long" });
  const sharing = await sharingData(user.panel, meta, user.id);

  if (user.panel === "teacher") {
    return prisma.assessment.create({
      data: {
        ...common,
        subject: (meta.subject || paper.header.programme || "General").trim(),
        lesson: (meta.lesson || paper.header.subtitle || title).trim(),
        ...sharing,
        createdById: user.id,
        createdByEmail: user.email,
        createdByTeacherName: user.name,
      },
    });
  }
  if (!("campusIds" in sharing)) throw new HttpError(400, "Choose the campuses and whether the assessment is private or public.");
  const shared = {
    ...common,
    teaching: meta.teaching || "teaching",
    department: meta.department || "General",
    date,
    day,
    generatedBy: user.name,
    position: (meta.position || "Teacher").trim(),
    recruitmentFor: "",
    ...sharing,
    createdById: user.id,
  };
  if (user.panel === "recruitment") return prisma.recruitmentAssessment.create({ data: shared });
  return prisma.directorAssessment.create({ data: { ...shared, audience: meta.audience === "students" ? "students" : "teachers" } });
}

async function ownedAssessment(user: PanelUser, id: string) {
  const where = { id };
  const row =
    user.panel === "teacher"
      ? await prisma.assessment.findUnique({ where })
      : user.panel === "recruitment"
        ? await prisma.recruitmentAssessment.findUnique({ where })
        : await prisma.directorAssessment.findUnique({ where });
  if (!row) throw new HttpError(404, "Assessment not found.");
  if (row.createdById !== user.id) throw new HttpError(403, "You can only change your own assessments.");
  return row;
}

export async function getPaperAssessment(user: PanelUser, id: string) {
  return ownedAssessment(user, id);
}

export async function updatePaperAssessment(user: PanelUser, id: string, meta: PaperMeta, paperInput: unknown) {
  await ownedAssessment(user, id);
  const { paper, legacy } = preparePaper(paperInput);
  if (meta.title) paper.title = meta.title.trim();
  const data = {
    title: paper.title,
    duration: Math.max(1, Math.round(meta.durationMin || paper.durationMin)),
    questions: legacy as any,
    paper: paper as any,
    format: 2,
    ...(await sharingData(user.panel, meta, user.id)),
  };
  if (user.panel === "teacher") return prisma.assessment.update({ where: { id }, data });
  if (user.panel === "recruitment") return prisma.recruitmentAssessment.update({ where: { id }, data });
  return prisma.directorAssessment.update({
    where: { id },
    data: { ...data, ...(meta.audience ? { audience: meta.audience === "students" ? "students" : "teachers" } : {}) },
  });
}

export type { Paper };
