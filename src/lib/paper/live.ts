/**
 * Live-session glue for structured papers (format = 2), shared by the
 * teacher, recruitment and director live routes.
 */
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { verifyToken } from "@/lib/auth";
import type { Panel } from "./panels";
import { safeParsePaper, type Paper } from "./schema";
import { gradePending, scoreInstant, type ScoreDetail } from "./scoring";
import { stripAnswers } from "./utils";

type AssessmentLike = { format?: number | null; paper?: unknown };

export function v2Paper(a: AssessmentLike): Paper | null {
  if (a.format !== 2 || !a.paper) return null;
  const parsed = safeParsePaper(a.paper);
  return parsed.success ? parsed.data : null;
}

/** True only for a request carrying a valid staff JWT (not just any Bearer header). */
export function isStaffRequest(request: Request): boolean {
  const h = request.headers.get("Authorization");
  return !!(h?.startsWith("Bearer ") && verifyToken(h.slice(7)));
}

/** Paper safe to send to a candidate (no answer key, no transcripts). */
export function candidatePaper(a: AssessmentLike, showAnswers: boolean): Paper | null {
  const paper = v2Paper(a);
  if (!paper) return null;
  return showAnswers ? paper : stripAnswers(paper);
}

/**
 * Score a v2 submission. Returns null for legacy (flat) assessments.
 * `score` / `totalQuestions` keep their old meaning for existing screens:
 * whole marks scored / whole marks available.
 */
export function paperSubmission(a: AssessmentLike, answers: Record<string, unknown>) {
  const paper = v2Paper(a);
  if (!paper) return null;
  const detail = scoreInstant(paper, answers);
  return {
    paper,
    detail,
    score: Math.round(detail.total),
    totalQuestions: Math.round(detail.max),
    data: { marksScored: detail.total, maxScore: detail.max, scoreDetail: detail as any },
  };
}

async function updateParticipant(panel: Panel, id: string, data: Record<string, unknown>) {
  if (panel === "teacher") return prisma.liveSessionParticipant.update({ where: { id }, data });
  if (panel === "recruitment") return prisma.recruitmentLiveSessionParticipant.update({ where: { id }, data });
  return prisma.directorLiveSessionParticipant.update({ where: { id }, data });
}

/** Run AI marking for writing / speaking after the response has been sent. */
export function scheduleGrading(panel: Panel, participantId: string, paper: Paper, answers: Record<string, unknown>, detail: ScoreDetail) {
  if (!detail.grading) return;
  after(async () => {
    try {
      const graded = await gradePending(paper, answers, detail);
      await updateParticipant(panel, participantId, {
        scoreDetail: graded as any,
        marksScored: graded.total,
        score: Math.round(graded.total),
      });
    } catch (err) {
      console.error(`[paper-grade] participant ${participantId} failed:`, err);
    }
  });
}

export { updateParticipant };
