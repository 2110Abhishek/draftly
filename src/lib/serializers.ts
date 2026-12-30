import type { AccessRole, DocumentDetail } from "@/lib/types";
import { sanitizeTipTapDocForClient } from "@/lib/validation";

interface DocumentRecord {
  id: string;
  title: string;
  content: unknown;
  version: number;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
  owner: {
    id: string;
    name: string;
    email: string;
  };
}

export function serializeDocumentDetail(
  doc: DocumentRecord,
  role: AccessRole
): DocumentDetail {
  return {
    id: doc.id,
    title: doc.title,
    content: sanitizeTipTapDocForClient(doc.content),
    version: doc.version,
    ownerId: doc.ownerId,
    ownerName: doc.owner.name,
    ownerEmail: doc.owner.email,
    role,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

