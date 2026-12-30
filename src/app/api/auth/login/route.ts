import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { attachSessionCookie } from "@/lib/auth";
import { handleUnexpectedError, jsonError, readJsonBodyWithLimit } from "@/lib/api-response";
import {
  checkLoginRateLimit,
  clearLoginAttempts,
  getClientIdentifier,
  recordFailedLogin,
} from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const clientKey = getClientIdentifier(request);
    const rate = checkLoginRateLimit(clientKey);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many failed login attempts. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const bodyResult = await readJsonBodyWithLimit(request, 16 * 1024);
    if (!bodyResult.ok) {
      return jsonError(bodyResult.error, bodyResult.status);
    }

    const parsed = loginSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return jsonError(
        parsed.error.issues[0]?.message ?? "Invalid login credentials.",
        400,
        parsed.error.flatten()
      );
    }

    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, password: true },
    });

    if (!user) {
      recordFailedLogin(clientKey);
      return jsonError("Invalid email or password.", 401);
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      recordFailedLogin(clientKey);
      return jsonError("Invalid email or password.", 401);
    }

    clearLoginAttempts(clientKey);

    const sessionUser = { id: user.id, name: user.name, email: user.email };
    const response = NextResponse.json({ user: sessionUser }, { status: 200 });
    attachSessionCookie(response, sessionUser);
    return response;
  } catch (error) {
    return handleUnexpectedError(error, "POST /api/auth/login");
  }
}
