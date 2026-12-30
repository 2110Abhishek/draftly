import { describe, expect, it } from "vitest";
import {
  canDeleteDocument,
  canEditDocument,
  canManageAccess,
  canRenameDocument,
  canShareDocument,
  canViewDocument,
  isValidSharePermission,
  resolveAccessRole,
} from "@/lib/permissions";

describe("permissions", () => {
  it("resolves OWNER when userId matches ownerId", () => {
    expect(resolveAccessRole("user-1", "user-1", null)).toBe("OWNER");
    expect(resolveAccessRole("user-1", "user-1", "VIEWER")).toBe("OWNER");
  });

  it("resolves valid share permissions for non-owners", () => {
    expect(resolveAccessRole("user-2", "user-1", "VIEWER")).toBe("VIEWER");
    expect(resolveAccessRole("user-2", "user-1", "EDITOR")).toBe("EDITOR");
  });

  it("rejects unknown or missing permissions", () => {
    expect(resolveAccessRole("user-2", "user-1", "ADMIN")).toBeNull();
    expect(resolveAccessRole("user-2", "user-1", null)).toBeNull();
    expect(isValidSharePermission("ADMIN")).toBe(false);
    expect(isValidSharePermission("VIEWER")).toBe(true);
    expect(isValidSharePermission("EDITOR")).toBe(true);
  });

  it("grants full permissions to OWNER", () => {
    expect(canViewDocument("OWNER")).toBe(true);
    expect(canEditDocument("OWNER")).toBe(true);
    expect(canRenameDocument("OWNER")).toBe(true);
    expect(canShareDocument("OWNER")).toBe(true);
    expect(canDeleteDocument("OWNER")).toBe(true);
    expect(canManageAccess("OWNER")).toBe(true);
  });

  it("allows EDITOR to view, edit, and rename, but not share or delete", () => {
    expect(canViewDocument("EDITOR")).toBe(true);
    expect(canEditDocument("EDITOR")).toBe(true);
    expect(canRenameDocument("EDITOR")).toBe(true);
    expect(canShareDocument("EDITOR")).toBe(false);
    expect(canDeleteDocument("EDITOR")).toBe(false);
    expect(canManageAccess("EDITOR")).toBe(false);
  });

  it("restricts VIEWER to read-only access", () => {
    expect(canViewDocument("VIEWER")).toBe(true);
    expect(canEditDocument("VIEWER")).toBe(false);
    expect(canRenameDocument("VIEWER")).toBe(false);
    expect(canShareDocument("VIEWER")).toBe(false);
    expect(canDeleteDocument("VIEWER")).toBe(false);
    expect(canManageAccess("VIEWER")).toBe(false);
  });
});

