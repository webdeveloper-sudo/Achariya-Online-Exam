import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { emailTaken, normalizeEmail, requireDirector } from "@/lib/access";
import { campusFields, UNKNOWN_CAMPUS } from "@/lib/campuses";
import { cleanPages } from "@/lib/admin-pages";

const bad = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });

/** Everyone the director manages: admins, principals and teachers. */
export async function GET(request: Request) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    const [admins, staff] = await Promise.all([
      prisma.admin.findMany({ orderBy: { createdAt: "asc" }, omit: { passwordHash: true } }),
      prisma.teacher.findMany({ orderBy: { userName: "asc" }, omit: { password: true }, include: { _count: { select: { assessments: true } } } }),
    ]);
    return NextResponse.json({
      success: true,
      people: [
        ...admins.map((a) => ({
          kind: "admin", id: a.id, role: "Admin", name: a.name || "Admin", email: a.email, pages: cleanPages(a.pages),
          status: "Active", activated: true, userId: "", branch: "", campusId: null, designation: "", assessments: 0,
        })),
        ...staff.map((t) => ({
          kind: "staff", id: t.id, role: t.staffRole === "Principal" ? "Principal" : "Teacher", name: t.userName, email: t.email, pages: cleanPages(t.pages),
          status: t.status, activated: t.activated, userId: t.userId, branch: t.branch, campusId: t.campusId, designation: t.designation, assessments: t._count.assessments,
        })),
      ],
    });
  } catch (error) {
    console.error("Error listing staff:", error);
    return bad("Could not load the staff list.", 500);
  }
}

/** Add an admin, principal or teacher. */
export async function POST(request: Request) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    const body = await request.json();
    const role = body.role;
    if (role !== "Admin" && role !== "Principal" && role !== "Teacher") return bad("Choose a role: admin, principal or teacher.");

    const name = String(body.name ?? "").trim();
    const email = normalizeEmail(body.email);
    const password = String(body.password ?? "");
    const pages = cleanPages(body.pages);
    if (!name) return bad("Name is required.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return bad("Enter a valid email address.");
    if (role === "Admin" && !password) return bad("Set a password for the admin.");
    if (password && password.length < 8) return bad("The password must be at least 8 characters.");
    if (await emailTaken(email)) return bad("This email already belongs to another staff account.", 409);
    const hash = password ? await bcrypt.hash(password, 10) : null;

    if (role === "Admin") {
      const a = await prisma.admin.create({ data: { email, name, passwordHash: hash!, pages } });
      return NextResponse.json({ success: true, message: `${name} was added as an admin.`, id: a.id }, { status: 201 });
    }

    const userId = String(body.userId ?? "").trim();
    const campus = await campusFields(body.branch);
    if (!userId) return bad("Employee ID is required.");
    if (!campus) return bad(UNKNOWN_CAMPUS);
    if (await prisma.teacher.findUnique({ where: { userId } })) return bad("This employee ID is already in use.", 409);
    const joined = body.joiningDate ? new Date(body.joiningDate) : new Date();
    const t = await prisma.teacher.create({
      data: {
        userId,
        userName: name,
        email,
        ...campus,
        designation: String(body.designation ?? "").trim() || role,
        mobileNo: String(body.mobileNo ?? "").trim(),
        joiningDate: isNaN(joined.getTime()) ? new Date() : joined,
        staffRole: role,
        pages,
        // Without a password they activate the account themselves with an emailed code.
        ...(hash ? { password: hash, activated: true, activatedAt: new Date() } : {}),
      },
    });
    return NextResponse.json({ success: true, message: `${name} was added as a ${role.toLowerCase()}.`, id: t.id }, { status: 201 });
  } catch (error) {
    console.error("Error adding staff:", error);
    return bad("Could not add this person.", 500);
  }
}
