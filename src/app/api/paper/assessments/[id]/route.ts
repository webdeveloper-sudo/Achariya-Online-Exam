import { NextResponse } from "next/server";
import { errorResponse, getPaperAssessment, requirePanelUser, updatePaperAssessment } from "@/lib/paper/server";

/** Load one of your own structured-paper assessments (for editing). */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePanelUser(request);
    const { id } = await ctx.params;
    const a = await getPaperAssessment(user, id);
    return NextResponse.json({ success: true, assessment: a });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Update a structured-paper assessment. Body: { meta, paper } */
export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requirePanelUser(request);
    const { id } = await ctx.params;
    const { meta = {}, paper } = await request.json();
    const a = await updatePaperAssessment(user, id, meta, paper);
    return NextResponse.json({ success: true, message: "Assessment updated.", assessment: { id: a.id, title: a.title, isPublic: a.isPublic, campusIds: a.campusIds, ...("recruitmentFor" in a ? { recruitmentFor: a.recruitmentFor } : {}) } });
  } catch (err) {
    return errorResponse(err);
  }
}
