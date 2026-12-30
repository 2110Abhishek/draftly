import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  readJsonBodyWithLimit,
} from "@/lib/api-response";
import {
  canManageAccess,
  canShareDocument,
  getDocumentAccess,
} from "@/lib/permissions";
import type { ShareEntry } from "@/lib/types";
import { shareRequestSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function serializeShare(share: {
  id: string;
  userId: string;
  permission: "VIEWER" | "EDITOR";
  createdAt: Date;
  updatedAt: Date;
  user: { name: string; email: string };
}): ShareEntry {
  return {
    id: share.id,
    userId: share.userId,
    userName: share.user.name,
    userEmail: share.user.email,
    permission: share.permission,
    createdAt: share.createdAt.toISOString(),
    updatedAt: share.updatedAt.toISOString(),
  };
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = getSessionUserFromRequest(request);
    if (!user) {
      return jsonError("Authentication required.", 401);
    }

    const { id } = await context.params;
    const access = await getDocumentAccess(id, user.id);
    if (!access) {
      return jsonError("Document not found.", 404);
    }

    if (!canManageAccess(access.role)) {
      return jsonError("Only the document owner can view sharing permissions.", 403);
    }

    const shares = await prisma.documentShare.findMany({
      where: { documentId: id },
      include: {
        user: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(
      { shares: shares.map(serializeShare) },
      { status: 200 }
    );
  } catch (error) {
    return handleUnexpectedError(error, "GET /api/documents/[id]/share");
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = getSessionUserFromRequest(request);
    if (!user) {
      return jsonError("Authentication required.", 401);
    }

    const { id } = await context.params;
    const access = await getDocumentAccess(id, user.id);
    if (!access) {
      return jsonError("Document not found.", 404);
    }

    if (!canShareDocument(access.role)) {
      return jsonError("Only the document owner can share this document.", 403);
    }

    const bodyResult = await readJsonBodyWithLimit(request, 16 * 1024);
    if (!bodyResult.ok) {
      return jsonError(bodyResult.error, bodyResult.status);
    }

    const parsed = shareRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid sharing request.",
        400,
        parsed.error.flatten()
      );
    }

    const { email, permission } = parsed.data;
    if (email === user.email.toLowerCase()) {
      return jsonError("You already own this document.", 400);
    }

    const recipient = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true },
    });

    if (!recipient) {
      return jsonError("No registered user found with that email address.", 404);
    }

    const existing = await prisma.documentShare.findUnique({
      where: {
        documentId_userId: {
          documentId: id,
          userId: recipient.id,
        },
      },
      select: { id: true },
    });

    const share = await prisma.documentShare.upsert({
      where: {
        documentId_userId: {
          documentId: id,
          userId: recipient.id,
        },
      },
      update: { permission },
      create: {
        documentId: id,
        userId: recipient.id,
        permission,
      },
      include: {
        user: { select: { name: true, email: true } },
      },
    });

    return NextResponse.json(
      { share: serializeShare(share), updated: Boolean(existing) },
      { status: existing ? 200 : 201 }
    );
  } catch (error) {
    return handleUnexpectedError(error, "POST /api/documents/[id]/share");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const user = getSessionUserFromRequest(request);
    if (!user) {
      return jsonError("Authentication required.", 401);
    }

    const { id } = await context.params;
    const access = await getDocumentAccess(id, user.id);
    if (!access) {
      return jsonError("Document not found.", 404);
    }

    if (!canManageAccess(access.role)) {
      return jsonError("Only the document owner can revoke access.", 403);
    }

    const url = new URL(request.url);
    const userId = url.searchParams.get("userId");
    if (!userId) {
      return jsonError("Missing userId query parameter.", 400);
    }

    await prisma.documentShare.deleteMany({
      where: { documentId: id, userId },
    });

    return NextResponse.json({ ok: true, userId }, { status: 200 });
  } catch (error) {
    return handleUnexpectedError(error, "DELETE /api/documents/[id]/share");
  }
}
