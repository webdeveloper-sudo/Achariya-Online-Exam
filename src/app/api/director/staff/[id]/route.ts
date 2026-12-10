import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { emailTaken, normalizeEmail, requireDirector } from "@/lib/access";
import { campusFields, UNKNOWN_CAMPUS } from "@/lib/campuses";
import { cleanPages } from "@/lib/admin-pages";

type Ctx = { params: Promise<{ id: string }> };
const bad = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/**
 * Change someone's details, role, page access, status or password.
 * Only the fields that are sent are changed.
 */
export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    const { id } = await ctx.params;
    const body = await request.json();

    const name = body.name === undefined ? undefined : String(body.name).trim();
    const email = body.email === undefined ? undefined : normalizeEmail(body.email);
    const pages = body.pages === undefined ? undefined : cleanPages(body.pages);
    const password = String(body.password ?? "");
    if (name === "") return bad("Name is required.");
    if (email !== undefined && !/^\S+@\S+\.\S+$/.test(email)) return bad("Enter a valid email address.");
    if (password && password.length < 8) return bad("The password must be at least 8 characters.");
    if (email && (await emailTaken(email, id))) return bad("This email already belongs to another staff account.", 409);
    const hash = password ? await bcrypt.hash(password, 10) : null;

    if (body.kind === "admin") {
      if (!(await prisma.admin.findUnique({ where: { id } }))) return bad("Admin not found.", 404);
      await prisma.admin.update({ where: { id }, data: { name, email, pages, ...(hash ? { passwordHash: hash } : {}) } });
    } else {
      if (!(await prisma.teacher.findUnique({ where: { id } }))) return bad("Staff member not found.", 404);
      if (body.role !== undefined && body.role !== "Teacher" && body.role !== "Principal") return bad("The role must be teacher or principal.");
      if (body.status !== undefined && !["Active", "Inactive", "On Leave"].includes(body.status)) return bad("Unknown status.");
      const campus = body.branch === undefined ? {} : await campusFields(body.branch);
      if (!campus) return bad(UNKNOWN_CAMPUS);
      await prisma.teacher.update({
        where: { id },
        data: {
          userName: name,
          email,
          pages,
          staffRole: body.role,
          status: body.status,
          ...campus,
          ...(hash ? { password: hash, activated: true, activatedAt: new Date() } : {}),
        },
      });
    }
    return NextResponse.json({ success: true, message: "Changes saved." });
  } catch (error) {
    console.error("Error updating staff:", error);
    return bad("Could not save the changes.", 500);
  }
}

/** Delete an admin (?kind=admin) or a teacher / principal. */
export async function DELETE(request: Request, ctx: Ctx) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    const { id } = await ctx.params;

    if (new URL(request.url).searchParams.get("kind") === "admin") {
      const { count } = await prisma.admin.deleteMany({ where: { id } });
      return count ? NextResponse.json({ success: true, message: "Admin deleted." }) : bad("Admin not found.", 404);
    }

    if (!(await prisma.teacher.findUnique({ where: { id } }))) return bad("Staff member not found.", 404);
    // Deleting would take the students' results with it, so keep the account and switch it off instead.
    const sessions = await prisma.liveSession.count({ where: { assessment: { createdById: id } } });
    if (sessions) return bad(`This person has run ${sessions} live session${sessions === 1 ? "" : "s"}. Set their status to Inactive instead, so the results are kept.`, 409);
    await prisma.teacher.delete({ where: { id } });
    return NextResponse.json({ success: true, message: "Account deleted." });
  } catch (error) {
    console.error("Error deleting staff:", error);
    return bad("Could not delete this account.", 500);
  }
}
