import { z } from "zod";
import type { TipTapDocument, TipTapNode } from "@/lib/types";

export const MAX_TITLE_LENGTH = 120;
export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_TIPTAP_JSON_BYTES = 1024 * 1024; // 1 MB
export const MAX_TIPTAP_DEPTH = 12;
export const MAX_TIPTAP_NODES = 10_000;
export const ALLOWED_IMPORT_EXTENSIONS = [".txt", ".md"] as const;

export const EMPTY_TIPTAP_DOC: TipTapDocument = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required.").max(256, "Password is too long."),
});

export const titleSchema = z
  .string()
  .trim()
  .min(1, "Document title cannot be empty.")
  .max(MAX_TITLE_LENGTH, `Document title cannot exceed ${MAX_TITLE_LENGTH} characters.`);

export const sharePermissionSchema = z.enum(["VIEWER", "EDITOR"], {
  errorMap: () => ({ message: "Permission must be VIEWER or EDITOR." }),
});

export const shareRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
  permission: sharePermissionSchema,
});

const ALLOWED_NODE_TYPES = new Set([
  "doc",
  "paragraph",
  "text",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "blockquote",
  "codeBlock",
  "hardBreak",
  "horizontalRule",
]);

const ALLOWED_MARK_TYPES = new Set([
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
]);

const ALLOWED_TEXT_ALIGNS = new Set(["left", "center", "right", "justify"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateNode(
  node: unknown,
  depth: number,
  counter: { count: number }
): { ok: true } | { ok: false; reason: string } {
  if (depth > MAX_TIPTAP_DEPTH) {
    return { ok: false, reason: "Document nesting depth exceeds limit." };
  }

  counter.count += 1;
  if (counter.count > MAX_TIPTAP_NODES) {
    return { ok: false, reason: "Document contains too many nodes." };
  }

  if (!isPlainObject(node)) {
    return { ok: false, reason: "Document node must be an object." };
  }

  if (typeof node.type !== "string" || !ALLOWED_NODE_TYPES.has(node.type)) {
    return { ok: false, reason: `Unsupported document node type: ${String(node.type)}` };
  }

  if (node.type === "doc" && depth !== 0) {
    return { ok: false, reason: "Nested doc nodes are not allowed." };
  }

  if (node.type === "text") {
    if (typeof node.text !== "string") {
      return { ok: false, reason: "Text node must include a string text field." };
    }
    if ("content" in node && node.content !== undefined) {
      return { ok: false, reason: "Text node cannot contain child nodes." };
    }
  } else if ("text" in node && node.text !== undefined) {
    return { ok: false, reason: `Node type ${node.type} cannot contain text directly.` };
  }

  if (node.attrs !== undefined) {
    if (!isPlainObject(node.attrs)) {
      return { ok: false, reason: "Node attrs must be an object." };
    }
    if (node.type === "heading" && node.attrs.level !== undefined) {
      const level = node.attrs.level;
      if (typeof level !== "number" || !Number.isInteger(level) || level < 1 || level > 6) {
        return { ok: false, reason: "Heading level must be an integer between 1 and 6." };
      }
    }
    if (node.type === "orderedList" && node.attrs.start !== undefined) {
      const start = node.attrs.start;
      if (typeof start !== "number" || !Number.isInteger(start) || start < 0) {
        return { ok: false, reason: "Ordered list start must be a non-negative integer." };
      }
    }
    if (node.attrs.textAlign !== undefined) {
      if (typeof node.attrs.textAlign !== "string" || !ALLOWED_TEXT_ALIGNS.has(node.attrs.textAlign)) {
        return { ok: false, reason: "Invalid textAlign value." };
      }
    }
  }

  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks)) {
      return { ok: false, reason: "Node marks must be an array." };
    }
    for (const mark of node.marks) {
      if (!isPlainObject(mark) || typeof mark.type !== "string" || !ALLOWED_MARK_TYPES.has(mark.type)) {
        return { ok: false, reason: "Unsupported formatting mark." };
      }
    }
  }

  if (node.content !== undefined) {
    if (!Array.isArray(node.content)) {
      return { ok: false, reason: "Node content must be an array." };
    }
    for (const child of node.content) {
      const res = validateNode(child, depth + 1, counter);
      if (!res.ok) return res;
    }
  }

  return { ok: true };
}

export function validateTipTapDocument(
  value: unknown
): { ok: true; data: TipTapDocument } | { ok: false; reason: string } {
  if (!isPlainObject(value) || value.type !== "doc") {
    return { ok: false, reason: "Document content must be a valid TipTap JSON doc object." };
  }

  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return { ok: false, reason: "Document content could not be serialized." };
  }

  if (Buffer.byteLength(serialized, "utf8") > MAX_TIPTAP_JSON_BYTES) {
    return { ok: false, reason: "Document content exceeds the 1 MB size limit." };
  }

  const counter = { count: 0 };
  const result = validateNode(value, 0, counter);
  if (!result.ok) {
    return result;
  }

  return { ok: true, data: value as unknown as TipTapDocument };
}

export const tiptapDocSchema = z.custom<TipTapDocument>(
  (val) => validateTipTapDocument(val).ok,
  (val) => {
    const res = validateTipTapDocument(val);
    return { message: res.ok ? "Invalid document content." : res.reason };
  }
);

export const createDocumentSchema = z.object({
  title: titleSchema.optional(),
  content: tiptapDocSchema.optional(),
});

export const updateDocumentSchema = z
  .object({
    title: titleSchema.optional(),
    content: tiptapDocSchema.optional(),
    baseVersion: z.number().int().positive().optional(),
  })
  .refine((data) => data.title !== undefined || data.content !== undefined, {
    message: "Provide at least a title or content to update.",
  });

export function getFileExtension(filename: string): string {
  const trimmed = filename.trim().toLowerCase();
  const dotIdx = trimmed.lastIndexOf(".");
  if (dotIdx === -1) return "";
  return trimmed.slice(dotIdx);
}

export function isSupportedImportFile(filename: string): boolean {
  const ext = getFileExtension(filename);
  return (ALLOWED_IMPORT_EXTENSIONS as readonly string[]).includes(ext);
}

export function sanitizeTipTapDocForClient(content: unknown): TipTapDocument {
  const validated = validateTipTapDocument(content);
  if (validated.ok) {
    return validated.data;
  }
  return EMPTY_TIPTAP_DOC;
}

export function extractPreviewText(content: unknown, maxLength = 140): string {
  const chunks: string[] = [];

  function walk(node: unknown) {
    if (chunks.join(" ").length >= maxLength) return;
    if (!isPlainObject(node)) return;
    const typed = node as unknown as TipTapNode;
    if (typeof typed.text === "string" && typed.text.trim()) {
      chunks.push(typed.text.trim());
    }
    if (Array.isArray(typed.content)) {
      for (const child of typed.content) {
        walk(child);
      }
    }
  }

  walk(content);
  const text = chunks.join(" ").replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

