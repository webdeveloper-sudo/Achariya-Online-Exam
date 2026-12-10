import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/mail";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json({ message: "Email is required" }, { status: 400 });
    }

    const teacher = await prisma.teacher.findFirst({
      where: { email: email.toLowerCase().trim() },
    });

    if (!teacher) {
      return NextResponse.json({ message: "Teacher profile not found" }, { status: 404 });
    }

    const otp = crypto.randomInt(100000, 999999).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 mins

    await prisma.otp.deleteMany({
      where: { identifier: email.toLowerCase().trim() },
    });

    await prisma.otp.create({
      data: {
        identifier: email.toLowerCase().trim(),
        otp,
        contactType: "email",
        expiresAt,
      },
    });

    const sent = await sendEmail(
      teacher.email,
      "Password reset code - Achariya",
      `<p>Hello ${teacher.userName},</p><p>Your password reset code is <strong>${otp}</strong>. It is valid for 10 minutes.</p><p>If you did not ask for this, you can ignore this email.</p>`
    );
    // The code must never reach the browser on a live site: whoever has it can take over the account.
    const dev = process.env.NODE_ENV !== "production";
    if (!sent && !dev) {
      return NextResponse.json({ message: "The reset email could not be sent. Please try again later." }, { status: 502 });
    }

    return NextResponse.json({
      message: "Reset code sent to your email.",
      ...(!sent && dev ? { devOtp: otp } : {}),
    });
  } catch (error: any) {
    console.error("Error in forgot password endpoint:", error);
    return NextResponse.json(
      { message: "Internal server error: " + error.message },
      { status: 500 }
    );
  }
}
