import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { broadcast, LeaderboardEntry } from "@/lib/sse-store";
import { paperSubmission, scheduleGrading } from "@/lib/paper/live";
import { isShortAnswerCorrect } from "@/lib/ai/marking";

/**
 * POST /api/live/[token]/submit
 * Public — authenticated by participantId stored in localStorage.
 * Body: { participantId, answers: Record<questionId, answer>, tabSwitches? }
 * Calculates score, saves to DB, and broadcasts leaderboard if all submitted.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const body = await request.json() as {
      participantId?: string;
      answers?: Record<string, string>;
      tabSwitches?: number;
    };

    const { participantId, answers = {}, tabSwitches = 0 } = body;

    if (!participantId) {
      return NextResponse.json({ message: "participantId is required." }, { status: 400 });
    }

    const session = await prisma.liveSession.findUnique({
      where: { token },
      include: {
        assessment: { select: { questions: true, paper: true, format: true } },
        participants: true,
      },
    });

    if (!session) {
      return NextResponse.json({ message: "Session not found." }, { status: 404 });
    }
    if (session.status !== "ACTIVE") {
      return NextResponse.json({ message: "Session is not active." }, { status: 409 });
    }

    const participant = session.participants.find((p: any) => p.id === participantId);
    if (!participant) {
      return NextResponse.json({ message: "Participant not found in this session." }, { status: 404 });
    }
    if (participant.completedAt) {
      return NextResponse.json({ message: "Already submitted." }, { status: 409 });
    }

    // Score calculation
    const questions = (Array.isArray(session.assessment.questions)
      ? session.assessment.questions
      : JSON.parse(session.assessment.questions as string)
    ) as Array<{ id: string; correctAnswer: string; question?: string; options?: string[]; type?: string }>;

    // Structured papers (format 2) are scored by marks; AI marking of writing/speaking runs afterwards.
    const v2 = paperSubmission(session.assessment, answers);

    const evaluationPromises = (v2 ? [] : questions).map(async (q) => {
      const pAnswer = answers[q.id];
      if (!pAnswer) return false;

      const isShortAnswer = q.type === "short_answer" || (!q.options && q.type !== "true_false");
      if (isShortAnswer) {
        return await isShortAnswerCorrect(
          q.question || `Short answer prompt for question ${q.id}`,
          q.correctAnswer,
          String(pAnswer)
        );
      } else {
        return pAnswer === q.correctAnswer;
      }
    });

    const results = await Promise.all(evaluationPromises);
    const score = v2 ? v2.score : results.filter(Boolean).length;
    const totalQuestions = v2 ? v2.totalQuestions : questions.length;

    const completedAt = new Date();
    const timeTakenSeconds = session.startedAt
      ? Math.floor((completedAt.getTime() - session.startedAt.getTime()) / 1000)
      : null;

    await prisma.liveSessionParticipant.update({
      where: { id: participantId },
      data: {
        completedAt,
        timeTakenSeconds,
        score,
        totalQuestions,
        answers: answers as object,
        ...(v2 ? v2.data : {}),
        tabSwitches,
      },
    });

    if (v2) scheduleGrading("teacher", participantId, v2.paper, answers, v2.detail);

    broadcast(token, { type: "student:submitted", participantId });

    // Check if all participants have submitted
    const allParticipants = await prisma.liveSessionParticipant.findMany({
      where: { sessionId: session.id },
    });

    const allDone = allParticipants.every((p: any) => p.completedAt !== null);

    if (allDone) {
      await endSessionAndBroadcast(token, session.id, allParticipants);
    }

    return NextResponse.json({
      success: true,
      score,
      totalQuestions,
      timeTakenSeconds,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ message: "Internal server error: " + msg }, { status: 500 });
  }
}

// Helper reused also by /end route
export async function endSessionAndBroadcast(
  token: string,
  sessionId: string,
  participants: Array<{
    id: string;
    name: string;
    grade: string;
    section: string;
    studentId: string;
    score: number | null;
    totalQuestions: number | null;
    timeTakenSeconds: number | null;
    tabSwitches: number;
  }>
) {
  await prisma.liveSession.update({
    where: { id: sessionId },
    data: { status: "COMPLETED", endedAt: new Date() },
  });

  const leaderboard = buildLeaderboard(participants);
  broadcast(token, { type: "session:end", leaderboard });
  return leaderboard;
}

export function buildLeaderboard(
  participants: Array<{
    id: string;
    name: string;
    grade: string;
    section: string;
    studentId: string;
    score: number | null;
    totalQuestions: number | null;
    timeTakenSeconds: number | null;
    tabSwitches: number;
  }>
): LeaderboardEntry[] {
  const sorted = [...participants].sort((a, b) => {
    const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
    if (scoreDiff !== 0) return scoreDiff;
    return (a.timeTakenSeconds ?? Infinity) - (b.timeTakenSeconds ?? Infinity);
  });

  return sorted.map((p: any, i: number) => ({
    rank: i + 1,
    id: p.id,
    name: p.name,
    grade: p.grade,
    section: p.section,
    studentId: p.studentId,
    score: p.score ?? 0,
    totalQuestions: p.totalQuestions ?? 0,
    timeTakenSeconds: p.timeTakenSeconds ?? 0,
    tabSwitches: p.tabSwitches,
  }));
}
