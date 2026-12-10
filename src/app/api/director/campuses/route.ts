import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireDirector } from "@/lib/access";

const bad = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/** Every campus with its staff and student counts, plus branch names that match no campus. */
export async function GET(request: Request) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    const [campuses, unmatched] = await Promise.all([
      prisma.campus.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { teachers: true, students: true } } } }),
      prisma.teacher.groupBy({ by: ["branch"], where: { campusId: null }, _count: { _all: true }, orderBy: { branch: "asc" } }),
    ]);
    return NextResponse.json({
      success: true,
      campuses: campuses.map(({ _count, ...c }) => ({ ...c, staff: _count.teachers, students: _count.students })),
      unmatched: unmatched.map((u) => ({ branch: u.branch, staff: u._count._all })),
    });
  } catch (error) {
    console.error("Error listing campuses:", error);
    return bad("Could not load the campuses.", 500);
  }
}

/** Add a campus. */
export async function POST(request: Request) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    const body = await request.json();
    const name = String(body.name ?? "").trim().replace(/\s+/g, " ");
    const code = String(body.code ?? "").trim();
    const city = String(body.city ?? "").trim();
    if (!name) return bad("Campus name is required.");
    if (await prisma.campus.findFirst({ where: { name: { equals: name, mode: "insensitive" } } })) return bad("This campus is already in the list.", 409);
    if (code && (await prisma.campus.findFirst({ where: { code: { equals: code, mode: "insensitive" } } }))) return bad("Another campus already uses this short name.", 409);
    const campus = await prisma.campus.create({ data: { name, code, city } });
    return NextResponse.json({ success: true, message: "Campus added.", campus }, { status: 201 });
  } catch (error) {
    console.error("Error adding campus:", error);
    return bad("Could not add the campus.", 500);
  }
}
