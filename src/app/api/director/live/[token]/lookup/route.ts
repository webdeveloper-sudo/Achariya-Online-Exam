import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    
    // Verify that the live session room exists
    const session = await prisma.directorLiveSession.findUnique({
      where: { token },
      include: { assessment: { select: { campusIds: true } } },
    });

    if (!session) {
      return NextResponse.json({ message: "Live session not found." }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");

    if (!query) {
      return NextResponse.json(
        { message: "Search query (Employee ID or Email) is required." },
        { status: 400 }
      );
    }

    const normalizedQuery = query.toLowerCase().trim();

    // Student sessions: look in the student registry of the campuses the paper is for
    if (session.audience === "students") {
      const campusIds = session.assessment.campusIds;
      const found = await prisma.student.findMany({
        where: {
          status: "Active",
          studentId: { equals: query.trim(), mode: "insensitive" },
          ...(campusIds.length ? { campusId: { in: campusIds } } : {}),
        },
        include: { campus: true },
        take: 2,
      });
      if (found.length !== 1) {
        return NextResponse.json({
          success: false,
          message: found.length ? "More than one campus uses this number. Please fill in your details." : "No student found with this number. Please fill in your details.",
        });
      }
      const s = found[0];
      return NextResponse.json({
        success: true,
        teacher: { userId: s.studentId, userName: s.name, branch: s.campus.name, designation: `${s.grade} - ${s.section}` },
      });
    }

    // Look up in the Teacher table
    const match = await prisma.teacher.findFirst({
      where: {
        OR: [
          { userId: { equals: query.trim(), mode: "insensitive" } },
          { email: normalizedQuery }
        ]
      }
    });

    if (!match) {
      return NextResponse.json({
        success: false,
        message: "No registered teacher found with this Employee ID or Email."
      });
    }

    return NextResponse.json({
      success: true,
      teacher: {
        userId: match.userId,
        userName: match.userName,
        branch: match.branch,
        designation: match.designation,
        email: match.email,
        mobileNo: match.mobileNo,
        qualifications: match.qualifications,
        activated: match.activated
      }
    });
  } catch (error: any) {
    console.error("Error in teacher lookup:", error);
    return NextResponse.json(
      { message: "Internal server error: " + error.message },
      { status: 500 }
    );
  }
}
