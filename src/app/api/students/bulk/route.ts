import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { teacherWithCampus } from "@/lib/campuses";
import { cleanStudent, MAX_IMPORT, type StudentInput } from "@/lib/students";

const bad = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/**
 * Import rows from an Excel sheet. Body: { students, updateExisting }.
 * Students already in the registry are skipped, or updated when asked.
 */
export async function POST(request: Request) {
  try {
    const me = await teacherWithCampus(request);
    if (me.error) return bad(me.error, me.status);
    const { students, updateExisting } = await request.json();
    if (!Array.isArray(students) || !students.length) return bad("The sheet has no students.");
    if (students.length > MAX_IMPORT) return bad(`Import up to ${MAX_IMPORT} students at a time.`);

    const rows = new Map<string, StudentInput>();
    const errors: string[] = [];
    for (const raw of students) {
      const { value, error } = cleanStudent(raw ?? {});
      const k = value.studentId.toLowerCase();
      if (error) errors.push(`${value.studentId || value.name || "Row"}: ${error}`);
      else if (rows.has(k)) errors.push(`${value.studentId}: appears twice in the sheet`);
      else rows.set(k, value);
    }

    const campusId = me.campus.id;
    const existing = new Map((await prisma.student.findMany({ where: { campusId }, select: { id: true, studentId: true } })).map((s) => [s.studentId.toLowerCase(), s.id]));
    const fresh = [...rows].filter(([k]) => !existing.has(k)).map(([, v]) => ({ ...v, campusId, addedBy: me.user.name }));
    const known = [...rows].filter(([k]) => existing.has(k));

    const { count } = await prisma.student.createMany({ data: fresh, skipDuplicates: true });
    if (updateExisting)
      for (let i = 0; i < known.length; i += 100)
        await prisma.$transaction(
          known.slice(i, i + 100).map(([k, v]) => {
            // Empty cells do not wipe details that are already on file.
            const data = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== ""));
            return prisma.student.update({ where: { id: existing.get(k)! }, data: { ...data, status: "Active" } });
          }),
        );
    return NextResponse.json({ success: true, added: count, updated: updateExisting ? known.length : 0, skipped: updateExisting ? 0 : known.length, errors });
  } catch (error) {
    console.error("Error importing students:", error);
    return bad("Could not import the students.", 500);
  }
}
