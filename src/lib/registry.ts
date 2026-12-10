/** Server-only: find a student in the registry of the hosting teacher's campus. */
import { prisma } from "@/lib/db";

/** Only what the join form shows. Parent details never leave the registry. */
export async function registryStudent(teacherId: string, studentId: string) {
  const host = await prisma.teacher.findUnique({ where: { id: teacherId }, select: { campusId: true } });
  if (!host?.campusId) return null;
  return prisma.student.findFirst({
    where: { campusId: host.campusId, status: "Active", studentId: { equals: studentId, mode: "insensitive" } },
    select: { name: true, grade: true, section: true, studentId: true },
  });
}
