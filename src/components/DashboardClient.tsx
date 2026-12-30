"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Clock,
  FilePlus2,
  FileText,
  FolderOpen,
  Loader2,
  LogOut,
  Pencil,
  Search,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { ImportModal } from "@/components/ImportModal";
import { Modal } from "@/components/Modal";
import type { DocumentSummary, SessionUser } from "@/lib/types";

interface DashboardClientProps {
  user: SessionUser;
}

type SortOption = "updated-desc" | "updated-asc" | "title-asc";

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const now = Date.now();
  const diffSec = Math.floor((now - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
  });
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function roleLabel(role: DocumentSummary["role"]): string {
  if (role === "OWNER") return "Owner";
  if (role === "EDITOR") return "Editor";
  return "Viewer";
}

function roleBadgeClass(role: DocumentSummary["role"]): string {
  if (role === "OWNER") return "badge badge-owner";
  if (role === "EDITOR") return "badge badge-editor";
  return "badge badge-viewer";
}

export function DashboardClient({ user }: DashboardClientProps) {
  const router = useRouter();
  const [owned, setOwned] = useState<DocumentSummary[]>([]);
  const [shared, setShared] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("updated-desc");

  const [renameTarget, setRenameTarget] = useState<DocumentSummary | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DocumentSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/documents", { cache: "no-store" });
      if (response.status === 401) {
        router.push("/login");
        router.refresh();
        return;
      }

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        owned?: DocumentSummary[];
        shared?: DocumentSummary[];
      };

      if (!response.ok) {
        setError(data.error ?? "Failed to load documents.");
        setLoading(false);
        return;
      }

      setOwned(data.owned ?? []);
      setShared(data.shared ?? []);
    } catch {
      setError("Network error while loading your workspace.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  const filterAndSort = useCallback(
    (items: DocumentSummary[]) => {
      const query = search.trim().toLowerCase();
      const filtered = query
        ? items.filter(
            (doc) =>
              doc.title.toLowerCase().includes(query) ||
              doc.ownerName.toLowerCase().includes(query)
          )
        : items;

      return [...filtered].sort((a, b) => {
        if (sortBy === "title-asc") {
          return a.title.localeCompare(b.title);
        }
        const diff =
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        return sortBy === "updated-desc" ? diff : -diff;
      });
    },
    [search, sortBy]
  );

  const visibleOwned = useMemo(() => filterAndSort(owned), [filterAndSort, owned]);
  const visibleShared = useMemo(() => filterAndSort(shared), [filterAndSort, shared]);

  async function handleCreate() {
    setCreating(true);
    setError(null);
    try {
      const response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled document" }),
      });

      if (response.status === 401) {
        router.push("/login");
        return;
      }

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        document?: { id: string };
      };

      if (!response.ok || !data.document?.id) {
        setError(data.error ?? "Unable to create document.");
        setCreating(false);
        return;
      }

      router.push(`/documents/${data.document.id}`);
    } catch {
      setError("Network error while creating document.");
      setCreating(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  function openRename(doc: DocumentSummary) {
    setRenameTarget(doc);
    setRenameValue(doc.title);
    setRenameError(null);
  }

  async function submitRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!renameTarget) return;

    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError("Document title cannot be empty.");
      return;
    }
    if (trimmed.length > 120) {
      setRenameError("Document title cannot exceed 120 characters.");
      return;
    }

    setRenaming(true);
    setRenameError(null);
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(renameTarget.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        document?: { title: string; updatedAt: string };
      };

      if (!response.ok || !data.document) {
        setRenameError(data.error ?? "Unable to rename document.");
        setRenaming(false);
        return;
      }

      setOwned((prev) =>
        prev.map((item) =>
          item.id === renameTarget.id
            ? { ...item, title: data.document!.title, updatedAt: data.document!.updatedAt }
            : item
        )
      );
      setRenameTarget(null);
    } catch {
      setRenameError("Network error while renaming document.");
    } finally {
      setRenaming(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Unable to delete document.");
        setDeleting(false);
        return;
      }

      setOwned((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch {
      setError("Network error while deleting document.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Logo href="/dashboard" />

          <div className="user-menu">
            <div className="user-pill" title={`${user.name} (${user.email})`}>
              <span className="avatar" aria-hidden="true">
                {getInitials(user.name)}
              </span>
              <div>
                <span className="user-name">{user.name}</span>
                <span className="user-email-muted">{user.email}</span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? <Loader2 size={15} className="spin" /> : <LogOut size={15} />}
              <span>Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="dashboard-main">
        <section className="dashboard-hero">
          <div>
            <h1 className="dashboard-heading">Welcome back, {user.name}</h1>
            <p className="dashboard-subheading">
              Your ideas deserve a workspace. Create, import, and share documents seamlessly.
            </p>
          </div>

          <div className="dashboard-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setImportOpen(true)}
            >
              <Upload size={16} />
              Import
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCreate}
              disabled={creating}
            >
              {creating ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Creating...
                </>
              ) : (
                <>
                  <FilePlus2 size={16} />
                  New Document
                </>
              )}
            </button>
          </div>
        </section>

        <div className="toolbar-row">
          <div className="search-wrap">
            <Search size={16} className="search-icon" aria-hidden="true" />
            <input
              type="search"
              className="input search-input"
              placeholder="Search documents or owners..."
              aria-label="Search documents"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            className="select sort-select"
            aria-label="Sort documents"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortOption)}
          >
            <option value="updated-desc">Recently updated</option>
            <option value="updated-asc">Oldest updated</option>
            <option value="title-asc">Title (A–Z)</option>
          </select>
        </div>

        {error ? (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 24 }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span style={{ flex: 1 }}>{error}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void fetchDocuments()}
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* My Documents */}
        <section className="section-block" aria-labelledby="my-docs-heading">
          <div className="section-header">
            <h2 id="my-docs-heading" className="section-title">
              My Documents
            </h2>
            <span className="section-count">{owned.length}</span>
          </div>

          {loading ? (
            <div className="doc-grid" aria-label="Loading documents">
              <div className="skeleton-card" />
              <div className="skeleton-card" />
              <div className="skeleton-card" />
            </div>
          ) : visibleOwned.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <FolderOpen size={20} />
              </div>
              <h3 className="empty-state-title">
                {search.trim() ? "No matching documents" : "No documents yet"}
              </h3>
              <p className="empty-state-text">
                {search.trim()
                  ? "Try clearing your search filter to see all of your documents."
                  : "Create a blank document or import an existing .txt or .md file to get started."}
              </p>
              {!search.trim() ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleCreate}
                  disabled={creating}
                >
                  <FilePlus2 size={15} />
                  Create your first document
                </button>
              ) : null}
            </div>
          ) : (
            <div className="doc-grid">
              {visibleOwned.map((doc) => (
                <article key={doc.id} className="doc-card">
                  <div className="doc-card-top">
                    <Link
                      href={`/documents/${doc.id}`}
                      className="doc-card-icon"
                      aria-label={`Open ${doc.title}`}
                    >
                      <FileText size={18} />
                    </Link>

                    <div className="doc-card-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        title="Rename document"
                        aria-label={`Rename ${doc.title}`}
                        onClick={() => openRename(doc)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        title="Delete document"
                        aria-label={`Delete ${doc.title}`}
                        onClick={() => setDeleteTarget(doc)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <Link href={`/documents/${doc.id}`} className="doc-card-body">
                    <h3 className="doc-card-title">{doc.title}</h3>
                    <div className="doc-card-meta">
                      <span>Owned by you</span>
                      {doc.shareCount ? (
                        <>
                          <span>·</span>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <Users size={12} />
                            Shared ({doc.shareCount})
                          </span>
                        </>
                      ) : null}
                    </div>
                  </Link>

                  <div className="doc-card-footer">
                    <span className={roleBadgeClass(doc.role)}>{roleLabel(doc.role)}</span>
                    <span className="doc-card-meta" style={{ gap: 4 }}>
                      <Clock size={12} />
                      {formatRelativeDate(doc.updatedAt)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Shared With Me */}
        <section className="section-block" aria-labelledby="shared-docs-heading">
          <div className="section-header">
            <h2 id="shared-docs-heading" className="section-title">
              Shared With Me
            </h2>
            <span className="section-count">{shared.length}</span>
          </div>

          {loading ? (
            <div className="doc-grid" aria-label="Loading shared documents">
              <div className="skeleton-card" />
              <div className="skeleton-card" />
            </div>
          ) : visibleShared.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <Users size={20} />
              </div>
              <h3 className="empty-state-title">
                {search.trim() ? "No matching shared documents" : "Nothing shared with you yet"}
              </h3>
              <p className="empty-state-text">
                {search.trim()
                  ? "No shared documents match your current search."
                  : "When someone shares a Draftly document with your email, it will appear here with your assigned access level."}
              </p>
            </div>
          ) : (
            <div className="doc-grid">
              {visibleShared.map((doc) => (
                <article key={doc.id} className="doc-card">
                  <div className="doc-card-top">
                    <Link
                      href={`/documents/${doc.id}`}
                      className="doc-card-icon"
                      aria-label={`Open ${doc.title}`}
                    >
                      <FileText size={18} />
                    </Link>
                  </div>

                  <Link href={`/documents/${doc.id}`} className="doc-card-body">
                    <h3 className="doc-card-title">{doc.title}</h3>
                    <div className="doc-card-meta">
                      <span>Shared by {doc.ownerName}</span>
                    </div>
                  </Link>

                  <div className="doc-card-footer">
                    <span className={roleBadgeClass(doc.role)}>{roleLabel(doc.role)}</span>
                    <span className="doc-card-meta" style={{ gap: 4 }}>
                      <Clock size={12} />
                      {formatRelativeDate(doc.updatedAt)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(documentId) => {
          setImportOpen(false);
          router.push(`/documents/${documentId}`);
        }}
      />

      {/* Rename Modal */}
      <Modal
        open={Boolean(renameTarget)}
        title="Rename document"
        onClose={() => {
          if (!renaming) setRenameTarget(null);
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setRenameTarget(null)}
              disabled={renaming}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="rename-doc-form"
              className="btn btn-primary"
              disabled={renaming}
            >
              {renaming ? (
                <>
                  <Loader2 size={15} className="spin" />
                  Saving...
                </>
              ) : (
                "Save title"
              )}
            </button>
          </>
        }
      >
        <form id="rename-doc-form" onSubmit={submitRename} className="field">
          {renameError ? (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{renameError}</span>
            </div>
          ) : null}
          <label htmlFor="rename-input" className="field-label">
            Document title
          </label>
          <input
            id="rename-input"
            type="text"
            className="input"
            maxLength={120}
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
            autoFocus
            required
          />
          <span style={{ fontSize: 12, color: "var(--color-muted)" }}>
            {renameValue.trim().length} / 120 characters
          </span>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title="Delete document?"
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={confirmDelete}
              disabled={deleting}
            >
              {deleting ? (
                <>
                  <Loader2 size={15} className="spin" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 size={15} />
                  Delete permanently
                </>
              )}
            </button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 14, color: "var(--color-text)" }}>
          Are you sure you want to permanently delete{" "}
          <strong>{deleteTarget?.title}</strong>?
        </p>
        <p style={{ margin: 0, fontSize: 13, color: "var(--color-muted)" }}>
          This action cannot be undone, and anyone this document is shared with will
          immediately lose access.
        </p>
      </Modal>
    </div>
  );
}

