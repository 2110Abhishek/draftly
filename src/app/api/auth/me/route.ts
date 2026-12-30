import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { jsonError } from "@/lib/api-response";

export async function GET(request: Request) {
  const user = getSessionUserFromRequest(request);
  if (!user) {
    return jsonError("Authentication required.", 401);
  }
  return NextResponse.json({ user }, { status: 200 });
}
