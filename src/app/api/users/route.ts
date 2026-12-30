import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleUnexpectedError, jsonError } from "@/lib/api-response";

export async function GET(request: Request) {
  try {
    const user = getSessionUserFromRequest(request);
    if (!user) {
      return jsonError("Authentication required.", 401);
    }

    const users = await prisma.user.findMany({
      where: {
        id: { not: user.id },
      },
      select: {
        id: true,
        name: true,
        email: true,
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({ users }, { status: 200 });
  } catch (error) {
    return handleUnexpectedError(error, "GET /api/users");
  }
}
