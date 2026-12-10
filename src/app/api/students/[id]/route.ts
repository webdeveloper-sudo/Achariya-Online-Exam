import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { teacherWithCampus } from "@/lib/campuses";
import { cleanStudent } from "@/lib/students";

type Ctx = { params: Promise<{ id: string }> };
const bad = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/** Change a student of your own campus. */
export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const me = await teacherWithCampus(request);
    if (me.error) return bad(me.error, me.status);
    const { id } = await ctx.params;
    const old = await prisma.student.findFirst({ where: { id, campusId: me.campus.id } });
    if (!old) return bad("Student not found.", 404);
    const body = await request.json();
    const { value, error } = cleanStudent({ ...old, ...body });
    if (error) return bad(`${error}.`);
    const status = body.status ?? old.status;
    if (status !== "Active" && status !== "Inactive") return bad("Unknown status.");
    if (await prisma.student.findFirst({ where: { campusId: me.campus.id, id: { not: id }, studentId: { equals: value.studentId, mode: "insensitive" } } })) return bad("Another student already has this ID.", 409);
    await prisma.student.update({ where: { id }, data: { ...value, status } });
    return NextResponse.json({ success: true, message: "Changes saved." });
  } catch (error) {
    console.error("Error updating student:", error);
    return bad("Could not save the changes.", 500);
  }
}

/** Remove a student from the registry. Their exam results are stored separately and stay. */
export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const me = await teacherWithCampus(request);
    if (me.error) return bad(me.error, me.status);
    const { id } = await ctx.params;
    const { count } = await prisma.student.deleteMany({ where: { id, campusId: me.campus.id } });
    return count ? NextResponse.json({ success: true, message: "Student deleted." }) : bad("Student not found.", 404);
  } catch (error) {
    console.error("Error deleting student:", error);
    return bad("Could not delete the student.", 500);
  }
}
