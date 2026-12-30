import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken } from "@/lib/auth";
import { SESSION_COOKIE_NAME } from "@/lib/env";

const prismaMock = vi.hoisted(() => ({
  document: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  documentShare: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

import { POST as createDocument } from "@/app/api/documents/route";
import {
  DELETE as deleteDocument,
  GET as getDocument,
  PATCH as patchDocument,
} from "@/app/api/documents/[id]/route";
import { POST as shareDocument } from "@/app/api/documents/[id]/share/route";
import { POST as importDocument } from "@/app/api/documents/import/route";

const OWNER = { id: "u_owner", name: "Abhishek", email: "abhishek@draftly.demo" };
const REVIEWER = { id: "u_reviewer", name: "Reviewer", email: "reviewer@draftly.demo" };
const OUTSIDER = { id: "u_outsider", name: "Outsider", email: "outsider@draftly.demo" };

function cookieFor(user: typeof OWNER): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(createSessionToken(user))}`;
}

function makeBaseDoc(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-12-30T10:00:00.000Z");
  return {
    id: "doc_1",
    title: "Project Plan",
    content: { type: "doc", content: [{ type: "paragraph" }] },
    version: 1,
    ownerId: OWNER.id,
    createdAt: now,
    updatedAt: now,
    owner: OWNER,
    shares: [],
    ...overrides,
  };
}

describe("API integration tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects unauthenticated document creation with 401", async () => {
    const req = new Request("http://localhost/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Unauthorized Doc" }),
    });
    const res = await createDocument(req);
    expect(res.status).toBe(401);
    expect(prismaMock.document.create).not.toHaveBeenCalled();
  });

  it("allows authenticated user to create a document as owner", async () => {
    prismaMock.document.create.mockResolvedValue(makeBaseDoc({ title: "New Spec" }));
    const req = new Request("http://localhost/api/documents", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        cookie: cookieFor(OWNER),
      },
      body: JSON.stringify({ title: "New Spec" }),
    });
    const res = await createDocument(req);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { document: { role: string; title: string } };
    expect(body.document.role).toBe("OWNER");
    expect(body.document.title).toBe("New Spec");
  });

  it("returns 200 for owner and shared viewer, and 404 for unauthorized user", async () => {
    prismaMock.document.findUnique.mockResolvedValue(makeBaseDoc());
    const ownerRes = await getDocument(
      new Request("http://localhost/api/documents/doc_1", {
        headers: { cookie: cookieFor(OWNER) },
      }),
      { params: Promise.resolve({ id: "doc_1" }) }
    );
    expect(ownerRes.status).toBe(200);

    prismaMock.document.findUnique.mockResolvedValue(
      makeBaseDoc({ shares: [{ permission: "VIEWER" }] })
    );
    const viewerRes = await getDocument(
      new Request("http://localhost/api/documents/doc_1", {
        headers: { cookie: cookieFor(REVIEWER) },
      }),
      { params: Promise.resolve({ id: "doc_1" }) }
    );
    expect(viewerRes.status).toBe(200);
    const viewerBody = (await viewerRes.json()) as { document: { role: string } };
    expect(viewerBody.document.role).toBe("VIEWER");

    prismaMock.document.findUnique.mockResolvedValue(makeBaseDoc({ shares: [] }));
    const outsiderRes = await getDocument(
      new Request("http://localhost/api/documents/doc_1", {
        headers: { cookie: cookieFor(OUTSIDER) },
      }),
      { params: Promise.resolve({ id: "doc_1" }) }
    );
    expect(outsiderRes.status).toBe(404);
  });

  it("blocks viewer PATCH with 403 and allows editor PATCH with 200", async () => {
    prismaMock.document.findUnique.mockResolvedValue(
      makeBaseDoc({ shares: [{ permission: "VIEWER" }] })
    );
    const viewerRes = await patchDocument(
      new Request("http://localhost/api/documents/doc_1", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieFor(REVIEWER),
        },
        body: JSON.stringify({ title: "Hacked Title" }),
      }),
      { params: Promise.resolve({ id: "doc_1" }) }
    );
    expect(viewerRes.status).toBe(403);
    expect(prismaMock.document.update).not.toHaveBeenCalled();

    prismaMock.document.findUnique
      .mockResolvedValueOnce(makeBaseDoc({ shares: [{ permission: "EDITOR" }] }))
      .mockResolvedValueOnce(
        makeBaseDoc({
          title: "Edited Title",
          version: 2,
          shares: [{ permission: "EDITOR" }],
        })
      );
    prismaMock.document.update.mockResolvedValue(
      makeBaseDoc({ title: "Edited Title", version: 2 })
    );

    const editorRes = await patchDocument(
      new Request("http://localhost/api/documents/doc_1", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieFor(REVIEWER),
        },
        body: JSON.stringify({ title: "Edited Title" }),
      }),
      { params: Promise.resolve({ id: "doc_1" }) }
    );
    expect(editorRes.status).toBe(200);
    const body = (await editorRes.json()) as { document: { title: string; version: number } };
    expect(body.document.title).toBe("Edited Title");
    expect(body.document.version).toBe(2);
  });

  it("returns 409 conflict when baseVersion is stale", async () => {
    prismaMock.document.findUnique
      .mockResolvedValueOnce(makeBaseDoc({ version: 3 }))
      .mockResolvedValueOnce(makeBaseDoc({ version: 3, title: "Latest Server Title" }));
    prismaMock.document.updateMany.mockResolvedValue({ count: 0 });

    const res = await patchDocument(
      new Request("http://localhost/api/documents/doc_1", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieFor(OWNER),
        },
        body: JSON.stringify({ title: "Stale Edit", baseVersion: 1 }),
      }),
      { params: Promise.resolve({ id: "doc_1" }) }
    );
    expect(res.status).toBe(409);
  });

  it("allows only owner to delete a document", async () => {
    prismaMock.document.findUnique.mockResolvedValue(
      makeBaseDoc({ shares: [{ permission: "EDITOR" }] })
    );
    const editorDelete = await deleteDocument(
      new Request("http://localhost/api/documents/doc_1", {
        method: "DELETE",
        headers: { cookie: cookieFor(REVIEWER) },
      }),
      { params: Promise.resolve({ id: "doc_1" }) }
    );
    expect(editorDelete.status).toBe(403);
    expect(prismaMock.document.delete).not.toHaveBeenCalled();

    prismaMock.document.findUnique.mockResolvedValue(makeBaseDoc());
    prismaMock.document.delete.mockResolvedValue(makeBaseDoc());
    const ownerDelete = await deleteDocument(
      new Request("http://localhost/api/documents/doc_1", {
        method: "DELETE",
        headers: { cookie: cookieFor(OWNER) },
      }),
      { params: Promise.resolve({ id: "doc_1" }) }
    );
    expect(ownerDelete.status).toBe(200);
  });

  it("upserts duplicate shares instead of creating duplicates", async () => {
    prismaMock.document.findUnique.mockResolvedValue(makeBaseDoc());
    prismaMock.user.findUnique.mockResolvedValue(REVIEWER);
    prismaMock.documentShare.findUnique.mockResolvedValue({ id: "share_1" });
    prismaMock.documentShare.upsert.mockResolvedValue({
      id: "share_1",
      userId: REVIEWER.id,
      permission: "EDITOR",
      createdAt: new Date("2026-12-30T10:00:00.000Z"),
      updatedAt: new Date("2026-12-30T10:05:00.000Z"),
      user: { name: REVIEWER.name, email: REVIEWER.email },
    });

    const res = await shareDocument(
      new Request("http://localhost/api/documents/doc_1/share", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieFor(OWNER),
        },
        body: JSON.stringify({ email: REVIEWER.email, permission: "EDITOR" }),
      }),
      { params: Promise.resolve({ id: "doc_1" }) }
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { updated: boolean; share: { permission: string } };
    expect(body.updated).toBe(true);
    expect(body.share.permission).toBe("EDITOR");
    expect(prismaMock.documentShare.upsert).toHaveBeenCalledTimes(1);
  });

  it("imports valid Markdown files and rejects unsupported files", async () => {
    prismaMock.document.create.mockResolvedValue(
      makeBaseDoc({ title: "roadmap notes" })
    );
    const form = new FormData();
    form.append("file", new File(["# Roadmap\n\n- Build MVP"], "roadmap_notes.md"));

    const okRes = await importDocument(
      new Request("http://localhost/api/documents/import", {
        method: "POST",
        headers: { cookie: cookieFor(OWNER) },
        body: form,
      })
    );
    expect(okRes.status).toBe(201);

    const badForm = new FormData();
    badForm.append("file", new File(["binary"], "spec.docx"));
    const badRes = await importDocument(
      new Request("http://localhost/api/documents/import", {
        method: "POST",
        headers: { cookie: cookieFor(OWNER) },
        body: badForm,
      })
    );
    expect(badRes.status).toBe(400);
  });
});

