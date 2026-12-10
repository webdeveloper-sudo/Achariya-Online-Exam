import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { staffFromRequest } from "@/lib/access";
import { canUse } from "@/lib/campuses";

const bad = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/**
 * Copy a student paper the director shared with your campus into your own
 * assessments, where it can be edited and hosted. Body: { id }
 */
export async function POST(request: Request) {
  try {
    const user = await staffFromRequest(request);
    if (!user) return bad("Please sign in again.", 401);
    if (user.role !== "Teacher" && user.role !== "Principal") return bad("Only teachers and principals can copy assessments.", 403);
    const { id } = await request.json();
    const a = await prisma.directorAssessment.findUnique({ where: { id: String(id ?? "") } });
    if (!a || a.audience !== "students" || !canUse({ id: user.id, campusId: user.campus?.id ?? null }, a)) return bad("This assessment is not shared with your campus.", 404);
    const copy = await prisma.assessment.create({
      data: {
        title: a.title,
        duration: a.duration,
        subject: a.department,
        lesson: a.position,
        questions: a.questions ?? [],
        ...(a.paper ? { paper: a.paper } : {}),
        format: a.format,
        source: a.source,
        createdById: user.id,
        createdByEmail: user.email,
        createdByTeacherName: user.name,
      },
    });
    return NextResponse.json({ success: true, message: "Copied to your assessments.", id: copy.id }, { status: 201 });
  } catch (error) {
    console.error("Error copying assessment:", error);
    return bad("Could not copy the assessment.", 500);
  }
}
