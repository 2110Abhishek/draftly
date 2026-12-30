export type SharePermissionValue = "VIEWER" | "EDITOR";

export type AccessRole = "OWNER" | SharePermissionValue;

export interface TipTapMark {
  type: "bold" | "italic" | "underline" | "strike" | "code";
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

export interface TipTapDocument {
  type: "doc";
  content?: TipTapNode[];
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  role: AccessRole;
  updatedAt: string;
  createdAt: string;
  shareCount?: number;
}

export interface DocumentDetail {
  id: string;
  title: string;
  content: TipTapDocument;
  version: number;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  role: AccessRole;
  createdAt: string;
  updatedAt: string;
}

export interface ShareEntry {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  permission: SharePermissionValue;
  createdAt: string;
  updatedAt: string;
}

export interface ApiErrorBody {
  error: string;
  details?: unknown;
}

