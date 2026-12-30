import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getSessionUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  handleUnexpectedError,
  jsonError,
  readJsonBodyWithLimit,
} from "@/lib/api-response";
import { serializeDocumentDetail } from "@/lib/serializers";
import type { DocumentSummary } from "@/lib/types";
import {
  EMPTY_TIPTAP_DOC,
  MAX_TIPTAP_JSON_BYTES,
  createDocumentSchema,
} from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const user = getSessionUserFromRequest(request);
    if (!user) {
      return jsonError("Authentication required.", 401);
    }

    const [ownedRows, sharedRows] = await Promise.all([
      prisma.document.findMany({
        where: { ownerId: user.id },
        select: {
          id: true,
          title: true,
          ownerId: true,
          createdAt: true,
          updatedAt: true,
          owner: { select: { name: true, email: true } },
          _count: { select: { shares: true } },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.documentShare.findMany({
        where: { userId: user.id },
        select: {
          permission: true,
          document: {
            select: {
              id: true,
              title: true,
              ownerId: true,
              createdAt: true,
              updatedAt: true,
              owner: { select: { name: true, email: true } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    const owned: DocumentSummary[] = ownedRows.map((doc) => ({
      id: doc.id,
      title: doc.title,
      ownerId: doc.ownerId,
      ownerName: doc.owner.name,
      ownerEmail: doc.owner.email,
      role: "OWNER",
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
      shareCount: doc._count.shares,
    }));

    const shared: DocumentSummary[] = sharedRows.map((share) => ({
      id: share.document.id,
      title: share.document.title,
      ownerId: share.document.ownerId,
      ownerName: share.document.owner.name,
      ownerEmail: share.document.owner.email,
      role: share.permission,
      createdAt: share.document.createdAt.toISOString(),
      updatedAt: share.document.updatedAt.toISOString(),
    }));

    return NextResponse.json({ owned, shared }, { status: 200 });
  } catch (error) {
    return handleUnexpectedError(error, "GET /api/documents");
  }
}

export async function POST(request: Request) {
  try {
    const user = getSessionUserFromRequest(request);
    if (!user) {
      return jsonError("Authentication required.", 401);
    }

    const bodyResult = await readJsonBodyWithLimit(request, MAX_TIPTAP_JSON_BYTES + 16 * 1024);
    if (!bodyResult.ok) {
      return jsonError(bodyResult.error, bodyResult.status);
    }

    const parsed = createDocumentSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid document payload.",
        400,
        parsed.error.flatten()
      );
    }

    const title = parsed.data.title ?? "Untitled document";
    const content = (parsed.data.content ?? EMPTY_TIPTAP_DOC) as unknown as Prisma.InputJsonValue;

    const created = await prisma.document.create({
      data: {
        title,
        content,
        ownerId: user.id,
      },
      include: {
        owner: { select: { id: true, name: true, email: true } },
      },
    });

    return NextResponse.json(
      { document: serializeDocumentDetail(created, "OWNER") },
      { status: 201 }
    );
  } catch (error) {
    return handleUnexpectedError(error, "POST /api/documents");
  }
}
