export const SESSION_COOKIE_NAME = "draftly_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) {
    return secret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET environment variable must be set and at least 32 characters long in production."
    );
  }

  // Deterministic development-only fallback so local/test runs work without leaking a production secret.
  return "draftly-local-dev-only-session-secret-do-not-use-in-prod-32chars";
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

