import { NextResponse } from "next/server";
import { createPaperAssessment, errorResponse, requirePanelUser } from "@/lib/paper/server";

/** Save a new structured-paper assessment. Body: { meta: PaperMeta, paper: Paper } */
export async function POST(request: Request) {
  try {
    const user = await requirePanelUser(request);
    const { meta = {}, paper } = await request.json();
    const assessment = await createPaperAssessment(user, meta, paper);
    return NextResponse.json({ success: true, message: "Assessment saved.", assessment: { id: assessment.id, title: assessment.title } });
  } catch (err) {
    return errorResponse(err);
  }
}
