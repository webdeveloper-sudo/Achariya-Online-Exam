import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { campusFinder } from "@/lib/campuses";
import { emailTaken, normalizeEmail, requireDirector } from "@/lib/access";

export async function POST(request: Request) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;

    const body = await request.json();
    const { teachers } = body;

    if (!teachers || !Array.isArray(teachers) || teachers.length === 0) {
      return NextResponse.json({ message: "No teacher data provided" }, { status: 400 });
    }

    let saved = 0;
    let skipped = 0;
    const errors = [];
    const findCampus = await campusFinder();

    for (const t of teachers) {
      try {
        if (!t.userId || !t.userName || !t.joiningDate || !t.branch || !t.designation) {
          skipped++;
          errors.push({
            userId: t.userId || "Unknown",
            error: "Missing mandatory fields",
          });
          continue;
        }

        const checks = [];
        checks.push({ userId: t.userId });
        if (t.mobileNo && t.mobileNo.trim() !== "") {
          checks.push({ mobileNo: t.mobileNo.trim() });
        }
        if (t.email && t.email.trim() !== "") {
          checks.push({ email: t.email.trim() });
        }

        if (normalizeEmail(t.email) && (await emailTaken(t.email))) {
          skipped++;
          errors.push({ userId: t.userId, error: "This email already belongs to another staff account" });
          continue;
        }

        const existing = await prisma.teacher.findFirst({
          where: {
            OR: checks,
          },
        });

        if (existing) {
          skipped++;
          let field = "Employee ID";
          if (existing.userId === t.userId) field = "Employee ID";
          else if (t.mobileNo && existing.mobileNo === t.mobileNo.trim()) field = "Mobile Number";
          else if (t.email && existing.email === t.email.trim()) field = "Email Address";
          
          errors.push({
            userId: t.userId,
            error: `Teacher with this ${field} already exists`,
          });
          continue;
        }

        const campus = findCampus(t.branch);
        if (!campus) {
          skipped++;
          errors.push({ userId: t.userId, error: `"${t.branch}" is not in Campus Management` });
          continue;
        }

        const teacherData = {
          userName: t.userName,
          joiningDate: new Date(t.joiningDate),
          branch: campus.name,
          campusId: campus.id,
          designation: t.designation,
          subjects: t.subjects || [],
          qualifications: t.qualifications || "",
          gradesInCharge: t.gradesInCharge || [],
          experience: t.experience || "",
          mobileNo: t.mobileNo || "",
          email: normalizeEmail(t.email),
        };

        await prisma.teacher.create({
          data: {
            userId: t.userId,
            ...teacherData,
          },
        });
        saved++;
      } catch (err: any) {
        skipped++;
        errors.push({ userId: t.userId || "Unknown", error: err.message });
      }
    }

    return NextResponse.json({
      message: "Teachers bulk save completed",
      saved,
      skipped,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error: any) {
    console.error("Error in POST bulk save teachers:", error);
    return NextResponse.json(
      { message: "Internal server error: " + error.message },
      { status: 500 }
    );
  }
}
