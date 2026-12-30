# Q1 Product Launch Brief

Draftly helps small teams create, format, and share documents with **reliable autosave** and *server-enforced permissions*.

## Launch Milestones

- Finalize Neon PostgreSQL schema and demo seeding
- Verify rich-text formatting persists after refresh
- Test Viewer vs Editor access restrictions
- Deploy production build to Vercel

## Verification Order

1. Import this Markdown file into Draftly
2. Confirm headings, bold text, italic text, and lists render cleanly
3. Share with `reviewer@draftly.demo` as Viewer, then switch to Editor
4. Verify raw HTML below stays plain text and never runs:

<script>alert("xss-test")</script>

