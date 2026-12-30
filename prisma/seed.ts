import bcrypt from "bcryptjs";
import { PrismaClient, SharePermission } from "@prisma/client";

const prisma = new PrismaClient();

const DEMO_PASSWORD = "Draftly@123";

const WELCOME_DOC_CONTENT = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Welcome to Draftly" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Draftly is a lightweight collaborative document workspace built for " },
        { type: "text", marks: [{ type: "bold" }], text: "fast editing" },
        { type: "text", text: ", " },
        { type: "text", marks: [{ type: "italic" }], text: "reliable autosaving" },
        { type: "text", text: ", and " },
        { type: "text", marks: [{ type: "underline" }], text: "server-enforced sharing" },
        { type: "text", text: "." },
      ],
    },
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "What you can try" }],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Create and rename documents directly from the workspace." }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Import existing .txt or .md files into rich-text documents." }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Share documents as Viewer (read-only) or Editor (read & write)." }],
            },
          ],
        },
      ],
    },
  ],
};

const PLANNING_DOC_CONTENT = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Q1 Product Planning Notes" }],
    },
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "Private owner notes — not shared with anyone by default.",
        },
      ],
    },
    {
      type: "orderedList",
      content: [
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Finalize autosave retry and request sequencing." }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Verify server-side Viewer vs Editor enforcement." }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Prepare deployment and walkthrough demo." }],
            },
          ],
        },
      ],
    },
  ],
};

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const abhishek = await prisma.user.upsert({
    where: { email: "abhishek@draftly.demo" },
    update: { name: "Abhishek", password: passwordHash },
    create: {
      name: "Abhishek",
      email: "abhishek@draftly.demo",
      password: passwordHash,
    },
  });

  const reviewer = await prisma.user.upsert({
    where: { email: "reviewer@draftly.demo" },
    update: { name: "Reviewer", password: passwordHash },
    create: {
      name: "Reviewer",
      email: "reviewer@draftly.demo",
      password: passwordHash,
    },
  });

  const existingDocs = await prisma.document.count({
    where: { ownerId: abhishek.id },
  });

  if (existingDocs === 0) {
    const welcomeDoc = await prisma.document.create({
      data: {
        title: "Welcome to Draftly",
        content: WELCOME_DOC_CONTENT,
        ownerId: abhishek.id,
      },
    });

    await prisma.documentShare.create({
      data: {
        documentId: welcomeDoc.id,
        userId: reviewer.id,
        permission: SharePermission.VIEWER,
      },
    });

    await prisma.document.create({
      data: {
        title: "Q1 Product Planning Notes",
        content: PLANNING_DOC_CONTENT,
        ownerId: abhishek.id,
      },
    });
  }

  console.log("Seed completed:");
  console.log(`  - ${abhishek.email} (${abhishek.name})`);
  console.log(`  - ${reviewer.email} (${reviewer.name})`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

