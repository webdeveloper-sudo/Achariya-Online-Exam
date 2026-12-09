import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { errorResponse, HttpError, requirePanelUser, type PanelUser } from "@/lib/paper/server";
import { updateParticipant, v2Paper } from "@/lib/paper/live";
import { applyReview, gradePending, scoreInstant, type ScoreDetail } from "@/lib/paper/scoring";

export const maxDuration = 300;

/** Load a participant of a session owned by this user, with the full paper. */
async function load(user: PanelUser, participantId: string) {
  const include = { session: { include: { assessment: true } } };
  const where = { id: participantId };
  const p: any =
    user.panel === "teacher"
      ? await prisma.liveSessionParticipant.findUnique({ where, include })
      : user.panel === "recruitment"
        ? await prisma.recruitmentLiveSessionParticipant.findUnique({ where, include })
        : await prisma.directorLiveSessionParticipant.findUnique({ where, include });
  if (!p) throw new HttpError(404, "Participant not found.");
  const ownerId = p.session.teacherId ?? p.session.recruiterId ?? p.session.directorId;
  if (ownerId !== user.id && p.session.assessment.createdById !== user.id) throw new HttpError(403, "Not your session.");
  const paper = v2Paper(p.session.assessment);
  if (!paper) throw new HttpError(400, "This assessment does not use a structured paper.");
  return { p, paper };
}

/** GET ?participantId= → paper (with answers), the participant's answers and marks. */
export async function GET(request: Request) {
  try {
    const user = await requirePanelUser(request);
    const participantId = new URL(request.url).searchParams.get("participantId");
    if (!participantId) throw new HttpError(400, "participantId is required.");
    const { p, paper } = await load(user, participantId);
    return NextResponse.json({
      success: true,
      paper,
      participant: {
        id: p.id,
        name: p.name,
        answers: p.answers || {},
        scoreDetail: p.scoreDetail,
        marksScored: p.marksScored,
        maxScore: p.maxScore,
        completedAt: p.completedAt,
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

/**
 * POST { participantId, overrides?: { [questionId]: { marks, feedback? } }, regrade?: boolean }
 *  - overrides: a person confirms / changes marks (status → "reviewed")
 *  - regrade:   run AI marking again for writing / speaking items
 */
export async function POST(request: Request) {
  try {
    const user = await requirePanelUser(request);
    const { participantId, overrides, regrade } = await request.json();
    if (!participantId) throw new HttpError(400, "participantId is required.");
    const { p, paper } = await load(user, String(participantId));
    const answers = (p.answers || {}) as Record<string, unknown>;

    let detail: ScoreDetail = (p.scoreDetail as ScoreDetail) || scoreInstant(paper, answers);
    if (regrade) {
      const fresh = scoreInstant(paper, answers);
      detail = await gradePending(paper, answers, fresh);
    }
    if (overrides && typeof overrides === "object") detail = applyReview(paper, detail, overrides);

    await updateParticipant(user.panel, p.id, {
      scoreDetail: detail as any,
      marksScored: detail.total,
      maxScore: detail.max,
      score: Math.round(detail.total),
      totalQuestions: Math.round(detail.max),
    });
    return NextResponse.json({ success: true, scoreDetail: detail });
  } catch (err) {
    return errorResponse(err);
  }
}
