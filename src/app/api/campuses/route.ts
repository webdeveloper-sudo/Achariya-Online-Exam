import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Active campuses for every select in the portal. Public: the exam join form needs it too. */
export async function GET() {
  try {
    const campuses = await prisma.campus.findMany({ where: { status: "Active" }, orderBy: { name: "asc" }, select: { id: true, name: true, city: true } });
    return NextResponse.json({ success: true, campuses });
  } catch (error) {
    console.error("Error listing campuses:", error);
    return NextResponse.json({ success: false, message: "Could not load the campuses." }, { status: 500 });
  }
}
