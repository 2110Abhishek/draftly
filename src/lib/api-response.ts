import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import type { ApiErrorBody } from "@/lib/types";

export function jsonError(
  error: string,
  status: number,
  details?: unknown
): NextResponse<ApiErrorBody> {
  const body: ApiErrorBody = details !== undefined ? { error, details } : { error };
  return NextResponse.json(body, { status });
}

export function handleUnexpectedError(error: unknown, context: string): NextResponse<ApiErrorBody> {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return jsonError("A record with these details already exists.", 409);
    }
    if (error.code === "P2025") {
      return jsonError("Resource not found.", 404);
    }
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    console.error(`[${context}] Database initialization error:`, error.message);
    return jsonError(
      "Database connection is currently unavailable. Please check your configuration.",
      503
    );
  }

  console.error(`[${context}] Unexpected error:`, error);
  return jsonError("An unexpected error occurred.", 500);
}

export async function readJsonBodyWithLimit(
  request: Request,
  maxBytes = 2 * 1024 * 1024
): Promise<{ ok: true; data: unknown } | { ok: false; status: 400 | 413; error: string }> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const parsedLength = Number(contentLength);
    if (!Number.isNaN(parsedLength) && parsedLength > maxBytes) {
      return { ok: false, status: 413, error: "Request payload exceeds the allowed size limit." };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, status: 400, error: "Unable to read request body." };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return { ok: false, status: 413, error: "Request payload exceeds the allowed size limit." };
  }

  if (!rawText.trim()) {
    return { ok: true, data: {} };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON payload." };
  }
}

