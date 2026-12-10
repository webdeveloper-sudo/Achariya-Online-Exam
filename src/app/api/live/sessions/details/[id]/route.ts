import { NextResponse } from "next/server";
import { legacyTotal } from "@/lib/paper/totals";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/db";
import { canOpenPage } from "@/lib/access";

const JWT_SECRET = process.env.JWT_SECRET || "achariya_secure_jwt_secret_key_987654321";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    if (!sessionId) {
      return NextResponse.json({ message: "Session ID is required." }, { status: 400 });
    }

    const authHeader = request.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json({ message: "Access Denied: Missing or malformed token." }, { status: 401 });
    }

    const token = authHeader.split(" ")[1];
    let decoded: any;

    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return NextResponse.json({ message: "Access Denied: Invalid token." }, { status: 401 });
    }

    // Fetch the live session
    const session = await prisma.liveSession.findUnique({
      where: { id: sessionId },
      include: {
        assessment: true,
        participants: {
          orderBy: {
            score: "desc",
          },
        },
      },
    });

    if (!session) {
      return NextResponse.json({ message: "Live session not found." }, { status: 404 });
    }

    // Auth Guard: Only Admin OR the Teacher who conducted the session can view details
    const isAdmin = await canOpenPage(decoded, "live_sessions");
    const isHost = decoded.id === session.teacherId;

    if (!isAdmin && !isHost) {
      return NextResponse.json({ message: "Access Denied: You do not have permissions to view this session." }, { status: 403 });
    }

    // Fetch Host Teacher profile
    const hostTeacher = await prisma.teacher.findUnique({
      where: { id: session.teacherId },
      select: {
        userName: true,
        email: true,
        branch: true,
        designation: true,
      },
    });

    const host = hostTeacher || {
      userName: "System / Unknown",
      email: "unknown@achariya.org",
      branch: "Main Campus",
      designation: "Educator",
    };

    const scores = session.participants
      .map((p: { score: number | null }) => p.score)
      .filter((s: number | null): s is number => s !== null);

    const participantCount = session.participants.length;
    const avgScore = scores.length > 0 ? parseFloat((scores.reduce((a: number, b: number) => a + b, 0) / scores.length).toFixed(1)) : 0;
    const highScore = scores.length > 0 ? Math.max(...scores) : 0;
    const lowScore = scores.length > 0 ? Math.min(...scores) : 0;

    let totalQuestions = 0;
    if (session.assessment?.questions) {
      try {
        const qs = typeof session.assessment.questions === "string"
          ? JSON.parse(session.assessment.questions)
          : session.assessment.questions;
        totalQuestions = legacyTotal(qs);
      } catch {
        totalQuestions = 0;
      }
    }

    return NextResponse.json({
      success: true,
      session: {
        id: session.id,
        token: session.token,
        status: session.status,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        createdAt: session.createdAt,
        assessment: {
          id: session.assessment?.id,
          title: session.assessment?.title || "Untitled Assessment",
          subject: session.assessment?.subject || "N/A",
          lesson: session.assessment?.lesson || "N/A",
          totalQuestions,
          questions: session.assessment?.questions,
        },
        host,
        participants: session.participants,
        stats: {
          participantCount,
          avgScore,
          highScore,
          lowScore,
        },
      },
    });
  } catch (error: any) {
    console.error("Error retrieving detailed session report:", error);
    return NextResponse.json(
      { message: "Internal server error: " + error.message },
      { status: 500 }
    );
  }
}
