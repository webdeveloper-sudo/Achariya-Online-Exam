import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { campusFields, UNKNOWN_CAMPUS } from "@/lib/campuses";
import { emailTaken, normalizeEmail, requireDirector, requirePage } from "@/lib/access";

export async function PUT(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { user, denied } = await requirePage(request, "teachers");
    if (denied) return denied;

    const { id } = params;
    const body = await request.json();

    const existing = await prisma.teacher.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json({ message: "Teacher not found" }, { status: 404 });
    }

    // Sign-in details decide who gets into an account, so only the director can change them.
    const changesSignIn =
      !!body.password?.trim() ||
      (body.email !== undefined && normalizeEmail(body.email) !== normalizeEmail(existing.email)) ||
      (body.status !== undefined && body.status !== existing.status);
    if (changesSignIn && user.role !== "Director") {
      return NextResponse.json({ message: "Only the director can change an email, password or account status." }, { status: 403 });
    }
    if (normalizeEmail(body.email) && (await emailTaken(body.email, id))) {
      return NextResponse.json({ message: "This email already belongs to another staff account." }, { status: 409 });
    }

    // Validate uniqueness of Teacher ID, email, and mobile number against other existing teachers
    const checks: any[] = [];
    const userId = body.userId?.trim();
    const email = body.email === undefined ? undefined : normalizeEmail(body.email);
    const mobileNo = body.mobileNo?.trim();

    if (userId && userId !== "") {
      checks.push({ userId });
    }
    if (email && email !== "") {
      checks.push({ email });
    }
    if (mobileNo && mobileNo !== "") {
      checks.push({ mobileNo });
    }

    if (checks.length > 0) {
      const conflict = await prisma.teacher.findFirst({
        where: {
          id: { not: id }, // Exclude the teacher currently being updated
          OR: checks,
        },
      });

      if (conflict) {
        let field = "Employee ID";
        if (userId && conflict.userId === userId) field = "Employee ID";
        else if (mobileNo && conflict.mobileNo === mobileNo) field = "Mobile Number";
        else if (email && conflict.email === email) field = "Email Address";

        return NextResponse.json(
          { message: `Teacher with this ${field} already exists` },
          { status: 409 }
        );
      }
    }

    const updateData: any = {
      userId: userId || undefined,
      userName: body.userName,
      joiningDate: body.joiningDate ? new Date(body.joiningDate) : undefined,
      branch: body.branch,
      designation: body.designation,
      subjects: body.subjects,
      qualifications: body.qualifications,
      gradesInCharge: body.gradesInCharge,
      experience: body.experience,
      mobileNo: mobileNo,
      email: email,
      status: body.status,
    };

    // The branch has to be a campus from Campus Management (an old, unmatched one may stay as it is).
    const current = body.branch === undefined ? null : await prisma.teacher.findUnique({ where: { id }, select: { branch: true } });
    if (current && body.branch !== current.branch) {
      const campus = await campusFields(body.branch);
      if (!campus) return NextResponse.json({ message: UNKNOWN_CAMPUS }, { status: 400 });
      Object.assign(updateData, campus);
    }

    // If password is provided (Admin Password Reset)
    if (body.password && body.password.trim() !== "") {
      const salt = await bcrypt.genSalt(10);
      updateData.password = await bcrypt.hash(body.password, salt);
    }

    // Clean undefined values
    Object.keys(updateData).forEach(
      (key) => updateData[key] === undefined && delete updateData[key]
    );

    const updatedTeacher = await prisma.teacher.update({
      where: { id },
      data: updateData,
      omit: { password: true },
    });

    return NextResponse.json({
      message: "Teacher updated successfully",
      teacher: updatedTeacher,
    });
  } catch (error: any) {
    console.error("Error in PUT teacher:", error);
    return NextResponse.json(
      { message: "Internal server error: " + error.message },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;

    const { id } = params;

    const existing = await prisma.teacher.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json({ message: "Teacher not found" }, { status: 404 });
    }

    const sessions = await prisma.liveSession.count({ where: { assessment: { createdById: id } } });
    if (sessions) {
      return NextResponse.json(
        { message: "This teacher has run live sessions. Set their status to Inactive instead, so the results are kept." },
        { status: 409 }
      );
    }

    await prisma.teacher.delete({
      where: { id },
    });

    return NextResponse.json({
      message: "Teacher deleted successfully",
    });
  } catch (error: any) {
    console.error("Error in DELETE teacher:", error);
    return NextResponse.json(
      { message: "Internal server error: " + error.message },
      { status: 500 }
    );
  }
}
