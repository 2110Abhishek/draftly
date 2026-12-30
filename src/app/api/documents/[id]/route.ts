import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getSessionUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  readJsonBodyWithLimit,
} from "@/lib/api-response";
import {
  canDeleteDocument,
  canEditDocument,
  getDocumentAccess,
} from "@/lib/permissions";
import { serializeDocumentDetail } from "@/lib/serializers";
import { MAX_TIPTAP_JSON_BYTES, updateDocumentSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string }>;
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

    return NextResponse.json(
      { document: serializeDocumentDetail(access.document, access.role) },
      { status: 200 }
    );
  } catch (error) {
    return handleUnexpectedError(error, "GET /api/documents/[id]");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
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

    if (!canEditDocument(access.role)) {
      return jsonError("You have view-only access to this document.", 403);
    }

    const bodyResult = await readJsonBodyWithLimit(request, MAX_TIPTAP_JSON_BYTES + 16 * 1024);
    if (!bodyResult.ok) {
      return jsonError(bodyResult.error, bodyResult.status);
    }

    const parsed = updateDocumentSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid update payload.",
        400,
        parsed.error.flatten()
      );
    }

    const { title, content, baseVersion } = parsed.data;

    const data: Prisma.DocumentUpdateManyMutationInput = {
      version: { increment: 1 },
      updatedAt: new Date(),
    };
    if (title !== undefined) {
      data.title = title;
    }
    if (content !== undefined) {
      data.content = content as unknown as Prisma.InputJsonValue;
    }

    if (baseVersion !== undefined) {
      const result = await prisma.document.updateMany({
        where: { id, version: baseVersion },
        data,
      });

      if (result.count === 0) {
        const latest = await getDocumentAccess(id, user.id);
        if (!latest) {
          return jsonError("Document not found.", 404);
        }
        return NextResponse.json(
          {
            error: "This document was updated elsewhere. Refresh to load the latest version.",
            document: serializeDocumentDetail(latest.document, latest.role),
          },
          { status: 409 }
        );
      }
    } else {
      await prisma.document.update({
        where: { id },
        data: {
          ...(title !== undefined ? { title } : {}),
          ...(content !== undefined
            ? { content: content as unknown as Prisma.InputJsonValue }
            : {}),
          version: { increment: 1 },
        },
      });
    }

    const updated = await prisma.document.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true } },
      },
    });

    if (!updated) {
      return jsonError("Document not found.", 404);
    }

    return NextResponse.json(
      { document: serializeDocumentDetail(updated, access.role) },
      { status: 200 }
    );
  } catch (error) {
    return handleUnexpectedError(error, "PATCH /api/documents/[id]");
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

    if (!canDeleteDocument(access.role)) {
      return jsonError("Only the document owner can delete this document.", 403);
    }

    await prisma.document.delete({ where: { id } });

    return NextResponse.json({ ok: true, id }, { status: 200 });
  } catch (error) {
    return handleUnexpectedError(error, "DELETE /api/documents/[id]");
  }
}
