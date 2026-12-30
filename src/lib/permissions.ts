import { prisma } from "@/lib/prisma";
import type { AccessRole, SharePermissionValue } from "@/lib/types";

export function isValidSharePermission(value: unknown): value is SharePermissionValue {
  return value === "VIEWER" || value === "EDITOR";
}

export function resolveAccessRole(
  userId: string,
  ownerId: string,
  sharePermission?: string | null
): AccessRole | null {
  if (userId === ownerId) {
    return "OWNER";
  }

  if (isValidSharePermission(sharePermission)) {
    return sharePermission;
  }

  return null;
}

export function canViewDocument(role: AccessRole | null): boolean {
  return role === "OWNER" || role === "EDITOR" || role === "VIEWER";
}

export function canEditDocument(role: AccessRole | null): boolean {
  return role === "OWNER" || role === "EDITOR";
}

export function canRenameDocument(role: AccessRole | null): boolean {
  return role === "OWNER" || role === "EDITOR";
}

export function canShareDocument(role: AccessRole | null): boolean {
  return role === "OWNER";
}

export function canDeleteDocument(role: AccessRole | null): boolean {
  return role === "OWNER";
}

export function canManageAccess(role: AccessRole | null): boolean {
  return role === "OWNER";
}

export interface DocumentAccessResult {
  document: {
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
  };
  role: AccessRole;
}

/**
 * Fetches a document and computes the requesting user's access role.
 * Returns null if the document does not exist OR if the user has no access,
 * preventing unauthorized users from probing document existence.
 */
export async function getDocumentAccess(
  documentId: string,
  userId: string
): Promise<DocumentAccessResult | null> {
  if (!documentId || !userId) {
    return null;
  }

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      owner: {
        select: { id: true, name: true, email: true },
      },
      shares: {
        where: { userId },
        select: { permission: true },
        take: 1,
      },
    },
  });

  if (!document) {
    return null;
  }

  const sharePermission = document.shares[0]?.permission ?? null;
  const role = resolveAccessRole(userId, document.ownerId, sharePermission);
  if (!role) {
    return null;
  }

  return {
    document: {
      id: document.id,
      title: document.title,
      content: document.content,
      version: document.version,
      ownerId: document.ownerId,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
      owner: document.owner,
    },
    role,
  };
}

