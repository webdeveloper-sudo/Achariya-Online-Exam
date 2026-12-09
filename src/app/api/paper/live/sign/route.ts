import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isPanel } from "@/lib/paper/panels";
import { errorResponse, HttpError } from "@/lib/paper/server";
import { signUpload } from "@/lib/paper/cloudinary-sign";

/**
 * Signed upload for a candidate's speaking recording.
 * Body: { panel, token, participantId } — only for an ACTIVE session the
 * participant has joined and not yet submitted.
 */
export async function POST(request: Request) {
  try {
    const { panel, token, participantId } = await request.json();
    if (!isPanel(panel) || !token || !participantId) throw new HttpError(400, "panel, token and participantId are required.");

    const where = { token: String(token) };
    const include = { participants: { where: { id: String(participantId) }, select: { id: true, completedAt: true } } };
    const session =
      panel === "teacher"
        ? await prisma.liveSession.findUnique({ where, include })
        : panel === "recruitment"
          ? await prisma.recruitmentLiveSession.findUnique({ where, include })
          : await prisma.directorLiveSession.findUnique({ where, include });

    if (!session) throw new HttpError(404, "Session not found.");
    if (session.status !== "ACTIVE") throw new HttpError(409, "Session is not active.");
    const p = session.participants[0];
    if (!p) throw new HttpError(404, "Participant not found.");
    if (p.completedAt) throw new HttpError(409, "Already submitted.");

    const folder = `achariya-online-exam-portal/recordings/${panel}/${session.id}`;
    return NextResponse.json({ success: true, ...signUpload(folder, { public_id: `${participantId}-${Date.now()}` }) });
  } catch (err) {
    return errorResponse(err);
  }
}
