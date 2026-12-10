import { NextResponse } from "next/server";
import { staffFromRequest } from "@/lib/access";

/** The signed-in person with the admin pages they can open right now. */
export async function GET(request: Request) {
  try {
    const user = await staffFromRequest(request);
    if (!user) return NextResponse.json({ success: false, message: "Please sign in again." }, { status: 401 });
    return NextResponse.json({ success: true, user });
  } catch (error) {
    console.error("Error in /api/auth/me:", error);
    return NextResponse.json({ success: false, message: "Could not check your access." }, { status: 500 });
  }
}
