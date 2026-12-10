import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireDirector } from "@/lib/access";

type Ctx = { params: Promise<{ id: string }> };
const bad = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/** Change a campus. A new name is carried over to its staff and to the assessments made for it. */
export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    const { id } = await ctx.params;
    const old = await prisma.campus.findUnique({ where: { id } });
    if (!old) return bad("Campus not found.", 404);

    const body = await request.json();
    const name = body.name === undefined ? old.name : String(body.name).trim().replace(/\s+/g, " ");
    const code = body.code === undefined ? old.code : String(body.code).trim();
    const city = body.city === undefined ? old.city : String(body.city).trim();
    const status = body.status === undefined ? old.status : body.status;
    if (!name) return bad("Campus name is required.");
    if (status !== "Active" && status !== "Inactive") return bad("Unknown status.");
    const others = { id: { not: id } };
    if (await prisma.campus.findFirst({ where: { ...others, name: { equals: name, mode: "insensitive" } } })) return bad("Another campus already has this name.", 409);
    if (code && (await prisma.campus.findFirst({ where: { ...others, code: { equals: code, mode: "insensitive" } } }))) return bad("Another campus already uses this short name.", 409);

    await prisma.$transaction(async (tx) => {
      await tx.campus.update({ where: { id }, data: { name, code, city, status } });
      if (name === old.name) return;
      await tx.teacher.updateMany({ where: { campusId: id }, data: { branch: name } });
      await tx.$executeRaw`UPDATE "director_assessments" SET "recruitmentFor" = replace("recruitmentFor", ${old.name}, ${name}) WHERE ${id} = ANY("campusIds")`;
      await tx.$executeRaw`UPDATE "recruitment_assessments" SET "recruitmentFor" = replace("recruitmentFor", ${old.name}, ${name}) WHERE ${id} = ANY("campusIds")`;
    });
    return NextResponse.json({ success: true, message: "Campus saved." });
  } catch (error) {
    console.error("Error updating campus:", error);
    return bad("Could not save the campus.", 500);
  }
}

/** Delete a campus nothing refers to. One in use is made inactive instead, so its records stay. */
export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    const { id } = await ctx.params;
    const campus = await prisma.campus.findUnique({ where: { id }, include: { _count: { select: { teachers: true, students: true } } } });
    if (!campus) return bad("Campus not found.", 404);

    const shared = { where: { campusIds: { has: id } } };
    const [a, d, r] = await Promise.all([prisma.assessment.count(shared), prisma.directorAssessment.count(shared), prisma.recruitmentAssessment.count(shared)]);
    const uses = [
      [campus._count.teachers, "staff"],
      [campus._count.students, campus._count.students === 1 ? "student" : "students"],
      [a + d + r, a + d + r === 1 ? "assessment" : "assessments"],
    ].filter(([n]) => n);
    if (uses.length) return bad(`This campus still has ${uses.map(([n, w]) => `${n} ${w}`).join(", ")}. Set it to Inactive instead: it disappears from the lists and its records are kept.`, 409);
    await prisma.campus.delete({ where: { id } });
    return NextResponse.json({ success: true, message: "Campus deleted." });
  } catch (error) {
    console.error("Error deleting campus:", error);
    return bad("Could not delete the campus.", 500);
  }
}
