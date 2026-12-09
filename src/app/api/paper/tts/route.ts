import { NextResponse } from "next/server";
import { errorResponse, HttpError, requirePanelUser } from "@/lib/paper/server";
import { textToSpeech } from "@/lib/paper/ai";
import { uploadBuffer } from "@/lib/paper/cloudinary-sign";

export const maxDuration = 120;

/** Turn a listening transcript into an audio clip stored on Cloudinary. Body: { transcript, style? } */
export async function POST(request: Request) {
  try {
    const user = await requirePanelUser(request);
    const { transcript, style } = await request.json();
    if (!transcript || String(transcript).trim().length < 3) throw new HttpError(400, "Transcript is empty.");
    if (String(transcript).length > 6000) throw new HttpError(400, "Transcript is too long (max 6000 characters).");
    const wav = await textToSpeech(String(transcript), style ? String(style) : undefined);
    // Cloudinary stores audio under resource_type "video".
    const url = await uploadBuffer(wav, "video", `achariya-online-exam-portal/papers/${user.panel}/audio`);
    return NextResponse.json({ success: true, audioUrl: url });
  } catch (err) {
    return errorResponse(err);
  }
}
