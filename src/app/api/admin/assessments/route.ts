import { NextResponse } from "next/server";
import { requirePage } from "@/lib/access";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const { denied } = await requirePage(request, "assessments");
    if (denied) return denied;

    // Fetch all assessments along with creating teacher's profile details
    const assessments = await prisma.assessment.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        createdBy: {
          select: {
            userName: true,
            email: true,
            branch: true,
            designation: true
          }
        }
      }
    });

    return NextResponse.json({
      success: true,
      assessments
    });
  } catch (error: any) {
    console.error("Error retrieving admin assessments list:", error);
    return NextResponse.json(
      { message: "Internal server error: " + error.message },
      { status: 500 }
    );
  }
}
