import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getSessionUserFromRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleUnexpectedError, jsonError } from "@/lib/api-response";
import { parseImportedFile } from "@/lib/import-parser";
import { serializeDocumentDetail } from "@/lib/serializers";
import { MAX_IMPORT_FILE_BYTES, validateTipTapDocument } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const user = getSessionUserFromRequest(request);
    if (!user) {
      return jsonError("Authentication required.", 401);
    }

    const contentLength = request.headers.get("content-length");
    if (contentLength) {
      const length = Number(contentLength);
      if (!Number.isNaN(length) && length > MAX_IMPORT_FILE_BYTES + 256 * 1024) {
        return jsonError("File exceeds the 2 MB maximum size limit.", 413);
      }
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonError("Expected multipart form data with a file field.", 400);
    }

    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return jsonError("Please select a .txt or .md file to import.", 400);
    }

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      return jsonError("File exceeds the 2 MB maximum size limit.", 413);
    }

    const text = await file.text();
    const parsed = parseImportedFile(file.name, text, file.size);
    if (!parsed.ok) {
      return jsonError(parsed.error, parsed.status);
    }

    const validatedDoc = validateTipTapDocument(parsed.content);
    if (!validatedDoc.ok) {
      return jsonError(
        `Imported content could not be validated: ${validatedDoc.reason}`,
        400
      );
    }

    const created = await prisma.document.create({
      data: {
        title: parsed.title,
        content: validatedDoc.data as unknown as Prisma.InputJsonValue,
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
    return handleUnexpectedError(error, "POST /api/documents/import");
  }
}
