import { marked, type Token, type Tokens } from "marked";
import type { TipTapDocument, TipTapMark, TipTapNode } from "@/lib/types";
import {
  MAX_IMPORT_FILE_BYTES,
  MAX_TITLE_LENGTH,
  getFileExtension,
  isSupportedImportFile,
} from "@/lib/validation";

function mergeMarks(existing: TipTapMark[], next: TipTapMark): TipTapMark[] {
  if (existing.some((m) => m.type === next.type)) {
    return existing;
  }
  return [...existing, next];
}

function makeTextNode(text: string, marks: TipTapMark[] = []): TipTapNode {
  const node: TipTapNode = { type: "text", text };
  if (marks.length > 0) {
    node.marks = marks;
  }
  return node;
}

function parseInlineTokens(tokens: Token[] | undefined, activeMarks: TipTapMark[] = []): TipTapNode[] {
  if (!tokens || tokens.length === 0) return [];
  const nodes: TipTapNode[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case "text": {
        const textToken = token as Tokens.Text;
        if (textToken.tokens && textToken.tokens.length > 0) {
          nodes.push(...parseInlineTokens(textToken.tokens, activeMarks));
        } else if (textToken.text) {
          nodes.push(makeTextNode(textToken.text, activeMarks));
        }
        break;
      }
      case "escape": {
        const esc = token as Tokens.Escape;
        if (esc.text) {
          nodes.push(makeTextNode(esc.text, activeMarks));
        }
        break;
      }
      case "strong": {
        const strong = token as Tokens.Strong;
        nodes.push(...parseInlineTokens(strong.tokens, mergeMarks(activeMarks, { type: "bold" })));
        break;
      }
      case "em": {
        const em = token as Tokens.Em;
        nodes.push(...parseInlineTokens(em.tokens, mergeMarks(activeMarks, { type: "italic" })));
        break;
      }
      case "del": {
        const del = token as Tokens.Del;
        nodes.push(...parseInlineTokens(del.tokens, mergeMarks(activeMarks, { type: "strike" })));
        break;
      }
      case "codespan": {
        const code = token as Tokens.Codespan;
        if (code.text) {
          nodes.push(makeTextNode(code.text, mergeMarks(activeMarks, { type: "code" })));
        }
        break;
      }
      case "br": {
        nodes.push({ type: "hardBreak" });
        break;
      }
      case "link": {
        const link = token as Tokens.Link;
        const inner = parseInlineTokens(link.tokens, activeMarks);
        if (inner.length > 0) {
          nodes.push(...inner);
        } else if (link.text) {
          nodes.push(makeTextNode(link.text, activeMarks));
        }
        break;
      }
      case "image": {
        const img = token as Tokens.Image;
        if (img.text) {
          nodes.push(makeTextNode(img.text, activeMarks));
        }
        break;
      }
      case "html": {
        // Never trust or render raw HTML from imported Markdown.
        // Keep raw HTML safely as literal text nodes.
        const htmlToken = token as Tokens.HTML;
        const safeText = htmlToken.text.trim();
        if (safeText) {
          nodes.push(makeTextNode(safeText, activeMarks));
        }
        break;
      }
      default: {
        if ("text" in token && typeof token.text === "string" && token.text.length > 0) {
          nodes.push(makeTextNode(token.text, activeMarks));
        }
        break;
      }
    }
  }

  return nodes;
}

function parseListItem(item: Tokens.ListItem): TipTapNode {
  const itemContent: TipTapNode[] = [];
  const blockTokens = item.tokens ?? [];

  for (const token of blockTokens) {
    if (token.type === "text") {
      const textToken = token as Tokens.Text;
      const inline =
        textToken.tokens && textToken.tokens.length > 0
          ? parseInlineTokens(textToken.tokens)
          : textToken.text
            ? [makeTextNode(textToken.text)]
            : [];
      itemContent.push(
        inline.length > 0 ? { type: "paragraph", content: inline } : { type: "paragraph" }
      );
    } else {
      itemContent.push(...parseBlockTokens([token]));
    }
  }

  if (itemContent.length === 0) {
    itemContent.push({ type: "paragraph" });
  }

  return {
    type: "listItem",
    content: itemContent,
  };
}

function parseBlockTokens(tokens: Token[]): TipTapNode[] {
  const nodes: TipTapNode[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case "space":
        break;
      case "heading": {
        const heading = token as Tokens.Heading;
        const level = Math.min(Math.max(heading.depth, 1), 6);
        const content = parseInlineTokens(heading.tokens);
        nodes.push({
          type: "heading",
          attrs: { level },
          content: content.length > 0 ? content : undefined,
        });
        break;
      }
      case "paragraph": {
        const para = token as Tokens.Paragraph;
        const content = parseInlineTokens(para.tokens);
        nodes.push(
          content.length > 0 ? { type: "paragraph", content } : { type: "paragraph" }
        );
        break;
      }
      case "list": {
        const list = token as Tokens.List;
        const listItems = list.items.map(parseListItem);
        if (listItems.length > 0) {
          nodes.push({
            type: list.ordered ? "orderedList" : "bulletList",
            attrs:
              list.ordered && typeof list.start === "number" && list.start !== 1
                ? { start: list.start }
                : undefined,
            content: listItems,
          });
        }
        break;
      }
      case "blockquote": {
        const quote = token as Tokens.Blockquote;
        const inner = parseBlockTokens(quote.tokens);
        nodes.push({
          type: "blockquote",
          content: inner.length > 0 ? inner : [{ type: "paragraph" }],
        });
        break;
      }
      case "code": {
        const code = token as Tokens.Code;
        nodes.push({
          type: "codeBlock",
          content: code.text ? [makeTextNode(code.text)] : undefined,
        });
        break;
      }
      case "hr": {
        nodes.push({ type: "horizontalRule" });
        break;
      }
      case "html": {
        // Treat raw HTML blocks strictly as plain text paragraphs so XSS payloads never execute.
        const html = token as Tokens.HTML;
        const raw = html.raw.trim();
        if (raw) {
          nodes.push({
            type: "paragraph",
            content: [makeTextNode(raw)],
          });
        }
        break;
      }
      case "text": {
        const text = token as Tokens.Text;
        const content =
          text.tokens && text.tokens.length > 0
            ? parseInlineTokens(text.tokens)
            : text.text
              ? [makeTextNode(text.text)]
              : [];
        if (content.length > 0) {
          nodes.push({ type: "paragraph", content });
        }
        break;
      }
      case "table": {
        // Convert markdown table rows safely into readable paragraphs.
        const table = token as Tokens.Table;
        const headerLine = table.header.map((h) => h.text).join(" | ");
        if (headerLine.trim()) {
          nodes.push({
            type: "paragraph",
            content: [makeTextNode(headerLine, [{ type: "bold" }])],
          });
        }
        for (const row of table.rows) {
          const line = row.map((c) => c.text).join(" | ");
          if (line.trim()) {
            nodes.push({
              type: "paragraph",
              content: [makeTextNode(line)],
            });
          }
        }
        break;
      }
      default:
        break;
    }
  }

  return nodes;
}

export function plainTextToTipTapDoc(rawText: string): TipTapDocument {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const blocks = normalized.split(/\n{2,}/);
  const content: TipTapNode[] = [];

  for (const block of blocks) {
    const trimmedBlock = block.replace(/^\n+|\n+$/g, "");
    if (!trimmedBlock) continue;

    const lines = trimmedBlock.split("\n");
    const inline: TipTapNode[] = [];
    lines.forEach((line, idx) => {
      if (idx > 0) {
        inline.push({ type: "hardBreak" });
      }
      if (line.length > 0) {
        inline.push(makeTextNode(line));
      }
    });

    content.push(
      inline.length > 0 ? { type: "paragraph", content: inline } : { type: "paragraph" }
    );
  }

  if (content.length === 0) {
    content.push({ type: "paragraph" });
  }

  return { type: "doc", content };
}

export function markdownToTipTapDoc(rawMarkdown: string): TipTapDocument {
  const normalized = rawMarkdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const tokens = marked.lexer(normalized, { gfm: true, breaks: false });
  const content = parseBlockTokens(tokens);

  if (content.length === 0) {
    content.push({ type: "paragraph" });
  }

  return { type: "doc", content };
}

export function deriveTitleFromFilename(filename: string): string {
  const base = filename.trim().replace(/\.[^.]+$/, "");
  const cleaned = base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return "Imported document";
  }
  return cleaned.slice(0, MAX_TITLE_LENGTH).trim();
}

export type ParseImportResult =
  | { ok: true; title: string; content: TipTapDocument }
  | { ok: false; status: 400 | 413; error: string };

export function parseImportedFile(
  filename: string,
  content: string,
  byteSize: number
): ParseImportResult {
  if (!filename || !isSupportedImportFile(filename)) {
    return {
      ok: false,
      status: 400,
      error: "Only .txt and .md files are supported.",
    };
  }

  if (byteSize > MAX_IMPORT_FILE_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "File exceeds the 2 MB maximum size limit.",
    };
  }

  if (byteSize === 0 || content.trim().length === 0) {
    return {
      ok: false,
      status: 400,
      error: "Empty files cannot be imported.",
    };
  }

  const ext = getFileExtension(filename);
  const doc =
    ext === ".md" ? markdownToTipTapDoc(content) : plainTextToTipTapDoc(content);

  return {
    ok: true,
    title: deriveTitleFromFilename(filename),
    content: doc,
  };
}

