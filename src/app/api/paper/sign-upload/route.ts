import { NextResponse } from "next/server";
import { errorResponse, requirePanelUser } from "@/lib/paper/server";
import { PAPER_FOLDER, signUpload } from "@/lib/paper/cloudinary-sign";

/** Signed upload parameters for authors (question-paper PDFs, pictures, audio). */
export async function POST(request: Request) {
  try {
    const user = await requirePanelUser(request);
    return NextResponse.json({ success: true, ...signUpload(`${PAPER_FOLDER}/${user.panel}`) });
  } catch (err) {
    return errorResponse(err);
  }
}
