import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { teacherWithCampus } from "@/lib/campuses";
import { cleanStudent } from "@/lib/students";

const bad = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });
const PAGE = 50;

/** Students of the signed-in teacher's campus. ?q= ?grade= ?section= ?status= ?page= */
export async function GET(request: Request) {
  try {
    const me = await teacherWithCampus(request);
    if (me.error) return bad(me.error, me.status);
    const p = new URL(request.url).searchParams;
    const q = (p.get("q") || "").trim();
    const page = Math.max(1, Number(p.get("page")) || 1);
    const contains = { contains: q, mode: "insensitive" as const };
    const where = {
      campusId: me.campus.id,
      ...(p.get("grade") ? { grade: p.get("grade")! } : {}),
      ...(p.get("section") ? { section: p.get("section")! } : {}),
      ...(p.get("status") ? { status: p.get("status")! } : {}),
      ...(q ? { OR: [{ name: contains }, { studentId: contains }, { parentName: contains }, { parentPhone: contains }] } : {}),
    };
    const [total, students] = await Promise.all([
      prisma.student.count({ where }),
      prisma.student.findMany({ where, orderBy: [{ grade: "asc" }, { section: "asc" }, { name: "asc" }], skip: (page - 1) * PAGE, take: PAGE }),
    ]);
    return NextResponse.json({ success: true, campus: me.campus, students, total, page, pages: Math.max(1, Math.ceil(total / PAGE)) });
  } catch (error) {
    console.error("Error listing students:", error);
    return bad("Could not load the students.", 500);
  }
}

/** Add one student. */
export async function POST(request: Request) {
  try {
    const me = await teacherWithCampus(request);
    if (me.error) return bad(me.error, me.status);
    const { value, error } = cleanStudent(await request.json());
    if (error) return bad(`${error}.`);
    if (await prisma.student.findFirst({ where: { campusId: me.campus.id, studentId: { equals: value.studentId, mode: "insensitive" } } })) return bad("A student with this ID is already in your registry.", 409);
    const student = await prisma.student.create({ data: { ...value, campusId: me.campus.id, addedBy: me.user.name } });
    return NextResponse.json({ success: true, message: `${student.name} was added.`, student }, { status: 201 });
  } catch (error) {
    console.error("Error adding student:", error);
    return bad("Could not add the student.", 500);
  }
}
