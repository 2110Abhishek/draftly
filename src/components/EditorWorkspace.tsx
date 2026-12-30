"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import {
  AlertCircle,
  ArrowLeft,
  Bold,
  Check,
  CloudOff,
  Eye,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Redo2,
  RefreshCw,
  Share2,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { Modal } from "@/components/Modal";
import { ShareModal } from "@/components/ShareModal";
import type { DocumentDetail, SessionUser, TipTapDocument } from "@/lib/types";

interface EditorWorkspaceProps {
  initialDocument: DocumentDetail;
  currentUser: SessionUser;
}

type SaveState = "saved" | "dirty" | "saving" | "error";

interface SavePayload {
  title?: string;
  content?: TipTapDocument;
}

const AUTOSAVE_DEBOUNCE_MS = 800;
const MAX_RETRY_ATTEMPTS = 2;

export function EditorWorkspace({
  initialDocument,
  currentUser,
}: EditorWorkspaceProps) {
  const router = useRouter();
  const canEdit =
    initialDocument.role === "OWNER" || initialDocument.role === "EDITOR";
  const isOwner = initialDocument.role === "OWNER";

  const [title, setTitle] = useState(initialDocument.title);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<DocumentDetail | null>(null);
  const [updatedAt, setUpdatedAt] = useState(initialDocument.updatedAt);

  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [, setSelectionTick] = useState(0);

  // Refs for reliable sequenced autosave (FR-06)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const pendingPayloadRef = useRef<SavePayload | null>(null);
  const versionRef = useRef(initialDocument.version);
  const lastSavedTitleRef = useRef(initialDocument.title);
  const retryCountRef = useRef(0);
  const mountedRef = useRef(true);

  const executeSave = useCallback(
    async (keepalive = false) => {
      if (!canEdit) return;
      if (inFlightRef.current) {
        return;
      }

      const payload = pendingPayloadRef.current;
      if (!payload || (payload.title === undefined && payload.content === undefined)) {
        return;
      }

      pendingPayloadRef.current = null;
      inFlightRef.current = true;
      if (mountedRef.current) {
        setSaveState("saving");
        setSaveError(null);
      }

      try {
        const response = await fetch(
          `/api/documents/${encodeURIComponent(initialDocument.id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...payload,
              baseVersion: versionRef.current,
            }),
            keepalive,
          }
        );

        if (response.status === 401) {
          router.push("/login");
          return;
        }

        if (response.status === 409) {
          const data = (await response.json().catch(() => ({}))) as {
            error?: string;
            document?: DocumentDetail;
          };
          inFlightRef.current = false;
          if (mountedRef.current) {
            setConflict(data.document ?? null);
            setSaveState("error");
            setSaveError(
              data.error ?? "This document was changed elsewhere. Reload to get the latest version."
            );
          }
          return;
        }

        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          document?: DocumentDetail;
        };

        if (!response.ok || !data.document) {
          throw new Error(data.error ?? "Failed to save changes.");
        }

        versionRef.current = data.document.version;
        if (payload.title !== undefined) {
          lastSavedTitleRef.current = data.document.title;
        }
        retryCountRef.current = 0;

        if (mountedRef.current) {
          setUpdatedAt(data.document.updatedAt);
        }

        inFlightRef.current = false;

        // If additional edits arrived while this request was in flight, send them sequentially now.
        if (pendingPayloadRef.current) {
          void executeSave(false);
        } else if (mountedRef.current) {
          setSaveState("saved");
          setSaveError(null);
        }
      } catch (error) {
        inFlightRef.current = false;
        // Merge failed payload back ahead of any newer queued edits (newer values win per key).
        pendingPayloadRef.current = {
          ...payload,
          ...(pendingPayloadRef.current ?? {}),
        };

        if (retryCountRef.current < MAX_RETRY_ATTEMPTS && mountedRef.current) {
          retryCountRef.current += 1;
          const delayMs = 700 * retryCountRef.current;
          setSaveState("saving");
          setSaveError(null);
          if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
          }
          debounceTimerRef.current = setTimeout(() => {
            void executeSave(false);
          }, delayMs);
          return;
        }

        if (mountedRef.current) {
          setSaveState("error");
          setSaveError(
            error instanceof Error
              ? error.message
              : "Could not save changes. Please retry."
          );
        }
      }
    },
    [canEdit, initialDocument.id, router]
  );

  const scheduleSave = useCallback(
    (patch: SavePayload) => {
      if (!canEdit) return;
      pendingPayloadRef.current = {
        ...(pendingPayloadRef.current ?? {}),
        ...patch,
      };
      retryCountRef.current = 0;
      setSaveState("dirty");
      setSaveError(null);

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        void executeSave(false);
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [canEdit, executeSave]
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
      }),
      Underline,
      Placeholder.configure({
        placeholder: canEdit ? "Start writing your document..." : "",
      }),
    ],
    content: initialDocument.content,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "tiptap-content",
        "aria-label": "Document editor content",
        role: "textbox",
        "aria-multiline": "true",
        "aria-readonly": canEdit ? "false" : "true",
      },
    },
    onUpdate({ editor: updatedEditor }) {
      if (!canEdit) return;
      const json = updatedEditor.getJSON() as TipTapDocument;
      scheduleSave({ content: json });
    },
    onSelectionUpdate() {
      setSelectionTick((tick) => tick + 1);
    },
    onTransaction() {
      setSelectionTick((tick) => tick + 1);
    },
  });

  // Flush pending changes on unmount or tab close
  useEffect(() => {
    mountedRef.current = true;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (canEdit && (pendingPayloadRef.current || inFlightRef.current)) {
        event.preventDefault();
        event.returnValue = "";
      }
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (canEdit && pendingPayloadRef.current && !inFlightRef.current) {
        void executeSave(true);
      }
    };
  }, [canEdit, executeSave]);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    if (!canEdit) return;

    const trimmed = nextTitle.trim();
    if (!trimmed) {
      setTitleError("Title cannot be empty.");
      return;
    }
    if (trimmed.length > 120) {
      setTitleError("Title cannot exceed 120 characters.");
      return;
    }

    setTitleError(null);
    scheduleSave({ title: trimmed });
  }

  function handleTitleBlur() {
    if (!canEdit) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(lastSavedTitleRef.current);
      setTitleError(null);
      return;
    }
    if (debounceTimerRef.current && pendingPayloadRef.current?.title !== undefined) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
      void executeSave(false);
    }
  }

  function handleManualRetry() {
    retryCountRef.current = 0;
    void executeSave(false);
  }

  function handleReloadLatest() {
    if (!conflict) {
      window.location.reload();
      return;
    }
    versionRef.current = conflict.version;
    lastSavedTitleRef.current = conflict.title;
    setTitle(conflict.title);
    setUpdatedAt(conflict.updatedAt);
    editor?.commands.setContent(conflict.content, false);
    pendingPayloadRef.current = null;
    setConflict(null);
    setSaveState("saved");
    setSaveError(null);
  }

  async function handleBackToDashboard() {
    if (canEdit && pendingPayloadRef.current) {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      await executeSave(false);
    }
    router.push("/dashboard");
    router.refresh();
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      const response = await fetch(
        `/api/documents/${encodeURIComponent(initialDocument.id)}`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setSaveError(data.error ?? "Unable to delete document.");
        setDeleting(false);
        return;
      }
      pendingPayloadRef.current = null;
      router.push("/dashboard");
      router.refresh();
    } catch {
      setSaveError("Network error while deleting document.");
      setDeleting(false);
    }
  }

  const [formattedUpdated, setFormattedUpdated] = useState<string>("");

  useEffect(() => {
    setFormattedUpdated(
      new Date(updatedAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    );
  }, [updatedAt]);

  return (
    <div className="editor-shell">
      <header className="editor-header">
        <div className="editor-header-inner">
          <div className="editor-title-group">
            <button
              type="button"
              className="icon-btn"
              onClick={() => void handleBackToDashboard()}
              title="Back to dashboard"
              aria-label="Back to dashboard"
            >
              <ArrowLeft size={18} />
            </button>

            <input
              type="text"
              className="editor-title-input"
              aria-label="Document title"
              value={title}
              maxLength={120}
              disabled={!canEdit}
              onChange={(event) => handleTitleChange(event.target.value)}
              onBlur={handleTitleBlur}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.currentTarget.blur();
                }
              }}
            />

            <span
              className={
                initialDocument.role === "OWNER"
                  ? "badge badge-owner"
                  : initialDocument.role === "EDITOR"
                    ? "badge badge-editor"
                    : "badge badge-viewer"
              }
            >
              {initialDocument.role === "OWNER"
                ? "Owner"
                : initialDocument.role === "EDITOR"
                  ? "Editor"
                  : "View only"}
            </span>
          </div>

          <div className="editor-header-right">
            {canEdit ? (
              <div
                className={`save-status save-status-${saveState}`}
                role="status"
                aria-live="polite"
              >
                {saveState === "saved" ? (
                  <>
                    <Check size={13} />
                    Saved
                  </>
                ) : saveState === "dirty" ? (
                  <>Unsaved changes</>
                ) : saveState === "saving" ? (
                  <>
                    <Loader2 size={13} className="spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CloudOff size={13} />
                    Save failed
                  </>
                )}
              </div>
            ) : null}

            {canEdit && saveState === "error" && !conflict ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleManualRetry}
              >
                <RefreshCw size={13} />
                Retry
              </button>
            ) : null}

            {isOwner ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setShareOpen(true)}
                >
                  <Share2 size={14} />
                  Share
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  title="Delete document"
                  aria-label="Delete document"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 size={16} />
                </button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      {canEdit ? (
        <div className="editor-toolbar-bar">
          <div className="editor-toolbar" role="toolbar" aria-label="Text formatting">
            <button
              type="button"
              className={`toolbar-btn${editor?.isActive("bold") ? " is-active" : ""}`}
              onClick={() => editor?.chain().focus().toggleBold().run()}
              disabled={!editor}
              title="Bold (Ctrl+B)"
              aria-label="Bold"
              aria-pressed={editor?.isActive("bold") ?? false}
            >
              <Bold size={15} />
            </button>

            <button
              type="button"
              className={`toolbar-btn${editor?.isActive("italic") ? " is-active" : ""}`}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              disabled={!editor}
              title="Italic (Ctrl+I)"
              aria-label="Italic"
              aria-pressed={editor?.isActive("italic") ?? false}
            >
              <Italic size={15} />
            </button>

            <button
              type="button"
              className={`toolbar-btn${editor?.isActive("underline") ? " is-active" : ""}`}
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
              disabled={!editor}
              title="Underline (Ctrl+U)"
              aria-label="Underline"
              aria-pressed={editor?.isActive("underline") ?? false}
            >
              <UnderlineIcon size={15} />
            </button>

            <span className="toolbar-divider" aria-hidden="true" />

            <button
              type="button"
              className={`toolbar-btn${
                editor?.isActive("heading", { level: 1 }) ? " is-active" : ""
              }`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
              disabled={!editor}
              title="Heading 1"
              aria-label="Heading 1"
              aria-pressed={editor?.isActive("heading", { level: 1 }) ?? false}
            >
              <Heading1 size={16} />
            </button>

            <button
              type="button"
              className={`toolbar-btn${
                editor?.isActive("heading", { level: 2 }) ? " is-active" : ""
              }`}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
              disabled={!editor}
              title="Heading 2"
              aria-label="Heading 2"
              aria-pressed={editor?.isActive("heading", { level: 2 }) ?? false}
            >
              <Heading2 size={16} />
            </button>

            <span className="toolbar-divider" aria-hidden="true" />

            <button
              type="button"
              className={`toolbar-btn${editor?.isActive("bulletList") ? " is-active" : ""}`}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              disabled={!editor}
              title="Bullet list"
              aria-label="Bullet list"
              aria-pressed={editor?.isActive("bulletList") ?? false}
            >
              <List size={16} />
            </button>

            <button
              type="button"
              className={`toolbar-btn${editor?.isActive("orderedList") ? " is-active" : ""}`}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              disabled={!editor}
              title="Numbered list"
              aria-label="Numbered list"
              aria-pressed={editor?.isActive("orderedList") ?? false}
            >
              <ListOrdered size={16} />
            </button>

            <span className="toolbar-divider" aria-hidden="true" />

            <button
              type="button"
              className="toolbar-btn"
              onClick={() => editor?.chain().focus().undo().run()}
              disabled={!editor || !editor.can().undo()}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 size={15} />
            </button>

            <button
              type="button"
              className="toolbar-btn"
              onClick={() => editor?.chain().focus().redo().run()}
              disabled={!editor || !editor.can().redo()}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 size={15} />
            </button>
          </div>
        </div>
      ) : null}

      <div className="editor-notice-wrap">
        {!canEdit ? (
          <div className="alert alert-info" role="status">
            <Eye size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              You have <strong>view-only</strong> access to this document shared by{" "}
              <strong>{initialDocument.ownerName}</strong>. Contact the owner to request
              Editor permission.
            </span>
          </div>
        ) : null}

        {titleError ? (
          <div className="alert alert-warning" role="alert" style={{ marginTop: 10 }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{titleError}</span>
          </div>
        ) : null}

        {saveError ? (
          <div className="alert alert-error" role="alert" style={{ marginTop: 10 }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span style={{ flex: 1 }}>{saveError}</span>
            {conflict ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleReloadLatest}
              >
                Load latest
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleManualRetry}
              >
                Retry save
              </button>
            )}
          </div>
        ) : null}
      </div>

      <main className="editor-canvas-wrap">
        <article className="editor-paper">
          <div className="editor-doc-meta">
            <span>
              Owner:{" "}
              <strong>
                {initialDocument.ownerId === currentUser.id
                  ? "You"
                  : initialDocument.ownerName}
              </strong>
            </span>
            <span suppressHydrationWarning>
              {formattedUpdated ? `Last updated ${formattedUpdated}` : "Last updated —"}
            </span>
          </div>

          <EditorContent editor={editor} />
        </article>

        <div style={{ marginTop: 16, textAlign: "center", fontSize: 12, color: "var(--color-muted)" }}>
          <Link href="/dashboard" style={{ color: "var(--color-primary)" }}>
            Return to My Documents
          </Link>
        </div>
      </main>

      {isOwner ? (
        <>
          <ShareModal
            open={shareOpen}
            documentId={initialDocument.id}
            documentTitle={title}
            onClose={() => setShareOpen(false)}
          />

          <Modal
            open={deleteOpen}
            title="Delete document?"
            onClose={() => {
              if (!deleting) setDeleteOpen(false);
            }}
            footer={
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setDeleteOpen(false)}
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
            <p style={{ margin: 0, fontSize: 14 }}>
              Are you sure you want to permanently delete <strong>{title}</strong>?
            </p>
            <p style={{ margin: 0, fontSize: 13, color: "var(--color-muted)" }}>
              All shared collaborators will immediately lose access.
            </p>
          </Modal>
        </>
      ) : null}
    </div>
  );
}

