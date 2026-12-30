import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "@/lib/auth";

describe("auth session tokens", () => {
  const sampleUser = {
    id: "user_123",
    name: "Abhishek",
    email: "abhishek@draftly.demo",
  };

  it("creates and verifies a valid session token", () => {
    const now = Date.now();
    const token = createSessionToken(sampleUser, now);
    const verified = verifySessionToken(token, now + 1000);
    expect(verified).toEqual(sampleUser);
  });

  it("rejects a tampered token signature", () => {
    const token = createSessionToken(sampleUser);
    const [payload] = token.split(".");
    expect(verifySessionToken(`${payload}.tampered`)).toBeNull();
  });

  it("rejects an expired session token", () => {
    const now = Date.now();
    const token = createSessionToken(sampleUser, now);
    const eightDaysLater = now + 8 * 24 * 60 * 60 * 1000;
    expect(verifySessionToken(token, eightDaysLater)).toBeNull();
  });

  it("rejects malformed tokens", () => {
    expect(verifySessionToken(null)).toBeNull();
    expect(verifySessionToken("")).toBeNull();
    expect(verifySessionToken("only-one-part")).toBeNull();
  });
});

