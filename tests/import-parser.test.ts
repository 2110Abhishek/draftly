import { describe, expect, it } from "vitest";
import {
  deriveTitleFromFilename,
  markdownToTipTapDoc,
  parseImportedFile,
  plainTextToTipTapDoc,
} from "@/lib/import-parser";
import { MAX_IMPORT_FILE_BYTES } from "@/lib/validation";

describe("import-parser", () => {
  it("converts plain text paragraphs and line breaks into TipTap JSON", () => {
    const doc = plainTextToTipTapDoc("First line\nSecond line\n\nSecond paragraph");
    expect(doc.type).toBe("doc");
    expect(doc.content).toHaveLength(2);
    expect(doc.content?.[0]?.content?.some((n) => n.type === "hardBreak")).toBe(true);
    expect(doc.content?.[1]?.content?.[0]?.text).toBe("Second paragraph");
  });

  it("preserves Markdown headings, bold text, and lists", () => {
    const md = `# Project Plan\n\nThis is **important**.\n\n- Item A\n- Item B\n\n1. Step 1\n2. Step 2`;
    const doc = markdownToTipTapDoc(md);
    expect(doc.content?.[0]).toMatchObject({
      type: "heading",
      attrs: { level: 1 },
    });
    expect(doc.content?.[2]?.type).toBe("bulletList");
    expect(doc.content?.[3]?.type).toBe("orderedList");

    const para = doc.content?.[1];
    const hasBold = para?.content?.some((node) =>
      node.marks?.some((m) => m.type === "bold")
    );
    expect(hasBold).toBe(true);
  });

  it("treats raw HTML in Markdown strictly as literal text", () => {
    const md = `<script>alert("xss")</script>\n\nHello **world**`;
    const doc = markdownToTipTapDoc(md);
    expect(JSON.stringify(doc)).not.toContain('"type":"script"');
    expect(JSON.stringify(doc)).not.toContain('"type":"html"');
  });

  it("rejects empty, unsupported, and oversized files", () => {
    expect(parseImportedFile("notes.docx", "hello", 5)).toEqual({
      ok: false,
      status: 400,
      error: "Only .txt and .md files are supported.",
    });

    expect(parseImportedFile("empty.txt", "   \n  ", 5)).toEqual({
      ok: false,
      status: 400,
      error: "Empty files cannot be imported.",
    });

    expect(
      parseImportedFile("huge.md", "a", MAX_IMPORT_FILE_BYTES + 1)
    ).toEqual({
      ok: false,
      status: 413,
      error: "File exceeds the 2 MB maximum size limit.",
    });
  });

  it("derives readable titles from filenames", () => {
    expect(deriveTitleFromFilename("my_meeting-notes.md")).toBe("my meeting notes");
    expect(deriveTitleFromFilename(".md")).toBe("Imported document");
  });
});

