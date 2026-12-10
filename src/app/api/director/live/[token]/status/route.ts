import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { candidatePaper, isStaffRequest } from "@/lib/paper/live";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    if (!token) {
      return NextResponse.json({ message: "Token is required." }, { status: 400 });
    }

    const session = await prisma.directorLiveSession.findUnique({
      where: { token },
      include: {
        assessment: {
          select: {
            id: true,
            title: true,
            duration: true,
            questions: true,
            paper: true,
            format: true,
            teaching: true,
            department: true,
            position: true,
            recruitmentFor: true,
            campusIds: true,
          },
        },
        participants: {
          orderBy: { joinedAt: "asc" },
        },
      },
    });

    if (!session) {
      return NextResponse.json({ message: "Live session not found." }, { status: 404 });
    }

    // Determine safe output questions (mask correct answers unless status is COMPLETED or caller is Director)
    const authHeader = request.headers.get("Authorization");
    let showAnswers = session.status === "COMPLETED";

    if (authHeader?.startsWith("Bearer ")) {
      showAnswers = true; 
    }

    let safeQuestions = session.assessment.questions;
    if (!showAnswers && Array.isArray(safeQuestions)) {
      safeQuestions = safeQuestions.map((q: any) => {
        const { correctAnswer, explanation, ...rest } = q;
        return rest;
      });
    }

    return NextResponse.json({
      success: true,
      status: session.status,
      sessionId: session.id,
      audience: session.audience === "students" ? "students" : "teachers",
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      assessment: {
        ...session.assessment,
        questions: safeQuestions,
        paper: candidatePaper(session.assessment, session.status === "COMPLETED" || isStaffRequest(request)),
      },
      participants: session.participants,
    });
  } catch (error: any) {
    console.error("Error fetching live session status:", error);
    return NextResponse.json(
      { message: "Internal server error: " + error.message },
      { status: 500 }
    );
  }
}
