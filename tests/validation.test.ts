import { describe, expect, it } from "vitest";
import {
  loginSchema,
  shareRequestSchema,
  titleSchema,
  validateTipTapDocument,
} from "@/lib/validation";

describe("validation", () => {
  it("accepts valid email and rejects invalid email", () => {
    expect(
      loginSchema.safeParse({ email: "abhishek@draftly.demo", password: "pw" }).success
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "not-an-email", password: "pw" }).success
    ).toBe(false);
  });

  it("enforces title length between 1 and 120 characters", () => {
    expect(titleSchema.safeParse("Project Planning").success).toBe(true);
    expect(titleSchema.safeParse("").success).toBe(false);
    expect(titleSchema.safeParse("   ").success).toBe(false);
    expect(titleSchema.safeParse("a".repeat(121)).success).toBe(false);
    expect(titleSchema.safeParse("a".repeat(120)).success).toBe(true);
  });

  it("validates sharing permission enum strictly", () => {
    expect(
      shareRequestSchema.safeParse({
        email: "reviewer@draftly.demo",
        permission: "VIEWER",
      }).success
    ).toBe(true);
    expect(
      shareRequestSchema.safeParse({
        email: "reviewer@draftly.demo",
        permission: "EDITOR",
      }).success
    ).toBe(true);
    expect(
      shareRequestSchema.safeParse({
        email: "reviewer@draftly.demo",
        permission: "ADMIN",
      }).success
    ).toBe(false);
  });

  it("validates safe TipTap JSON documents and rejects unsafe nodes", () => {
    const validDoc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Hello" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Bold", marks: [{ type: "bold" }] },
          ],
        },
      ],
    };
    expect(validateTipTapDocument(validDoc).ok).toBe(true);

    const badNodeDoc = {
      type: "doc",
      content: [{ type: "script", content: [{ type: "text", text: "alert(1)" }] }],
    };
    expect(validateTipTapDocument(badNodeDoc).ok).toBe(false);

    const nestedDoc = {
      type: "doc",
      content: [{ type: "doc", content: [] }],
    };
    expect(validateTipTapDocument(nestedDoc).ok).toBe(false);

    const badMark = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "x", marks: [{ type: "onclick" }] }],
        },
      ],
    };
    expect(validateTipTapDocument(badMark).ok).toBe(false);
  });
});

