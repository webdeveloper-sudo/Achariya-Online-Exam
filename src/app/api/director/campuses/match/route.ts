import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireDirector } from "@/lib/access";

const bad = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/** Link everyone whose old free-text branch is `branch` to a campus. */
export async function POST(request: Request) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    const { branch, campusId } = await request.json();
    const campus = await prisma.campus.findUnique({ where: { id: String(campusId ?? "") } });
    if (!campus) return bad("Choose a campus.");
    const { count } = await prisma.teacher.updateMany({ where: { campusId: null, branch: String(branch ?? "") }, data: { campusId: campus.id, branch: campus.name } });
    return NextResponse.json({ success: true, message: `${count} staff linked to ${campus.name}.` });
  } catch (error) {
    console.error("Error matching campus:", error);
    return bad("Could not link these staff.", 500);
  }
}
