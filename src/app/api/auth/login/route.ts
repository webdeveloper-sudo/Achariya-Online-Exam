import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { findAccounts, sessionFor } from "@/lib/access";

/**
 * One sign-in for all staff (director, admin, principal, teacher, recruiter).
 * The role comes from the account the email belongs to, never from the URL.
 */
export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return NextResponse.json({ message: "Email and password are required." }, { status: 400 });
    }

    const account = (await findAccounts(email))[0];
    if (!account) return NextResponse.json({ message: "Invalid email or password." }, { status: 401 });

    if (account.blocked === "not_activated" || !account.hash) {
      return NextResponse.json({ message: "This account is not activated yet. Activate it first.", code: "ACCOUNT_NOT_ACTIVATED" }, { status: 403 });
    }
    if (!(await bcrypt.compare(password, account.hash))) {
      return NextResponse.json({ message: "Invalid email or password." }, { status: 401 });
    }
    if (account.blocked === "inactive") {
      return NextResponse.json({ message: "This account is switched off. Please contact the director.", code: "ACCOUNT_INACTIVE" }, { status: 403 });
    }

    return NextResponse.json({ success: true, message: "Login successful", ...sessionFor(account.user) });
  } catch (error) {
    console.error("Error in staff login:", error);
    return NextResponse.json({ message: "Could not sign you in. Please try again." }, { status: 500 });
  }
}
