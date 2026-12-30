"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Loader2, Trash2, UserPlus } from "lucide-react";
import { Modal } from "@/components/Modal";
import type { SessionUser, ShareEntry, SharePermissionValue } from "@/lib/types";

interface ShareModalProps {
  open: boolean;
  documentId: string;
  documentTitle: string;
  onClose: () => void;
}

export function ShareModal({
  open,
  documentId,
  documentTitle,
  onClose,
}: ShareModalProps) {
  const [users, setUsers] = useState<SessionUser[]>([]);
  const [shares, setShares] = useState<ShareEntry[]>([]);
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<SharePermissionValue>("VIEWER");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, sharesRes] = await Promise.all([
        fetch("/api/users"),
        fetch(`/api/documents/${encodeURIComponent(documentId)}/share`),
      ]);

      if (!usersRes.ok || !sharesRes.ok) {
        const failed = !sharesRes.ok ? sharesRes : usersRes;
        const body = (await failed.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? "Unable to load sharing details.");
        setLoading(false);
        return;
      }

      const usersData = (await usersRes.json()) as { users: SessionUser[] };
      const sharesData = (await sharesRes.json()) as { shares: ShareEntry[] };
      setUsers(usersData.users);
      setShares(sharesData.shares);
      if (usersData.users[0] && !email) {
        setEmail(usersData.users[0].email);
      }
    } catch {
      setError("Network error while loading sharing settings.");
    } finally {
      setLoading(false);
    }
  }, [documentId, email]);

  useEffect(() => {
    if (open) {
      setFeedback(null);
      void loadData();
    }
  }, [open, loadData]);

  async function handleShare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting(true);

    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), permission }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        share?: ShareEntry;
        updated?: boolean;
      };

      if (!response.ok || !data.share) {
        setError(data.error ?? "Unable to share document.");
        setSubmitting(false);
        return;
      }

      const savedShare = data.share;
      setShares((prev) => {
        const exists = prev.some((s) => s.userId === savedShare.userId);
        if (exists) {
          return prev.map((s) => (s.userId === savedShare.userId ? savedShare : s));
        }
        return [...prev, savedShare];
      });
      setFeedback(
        data.updated
          ? `Updated ${savedShare.userName}'s access to ${savedShare.permission === "EDITOR" ? "Editor" : "Viewer"}.`
          : `Shared with ${savedShare.userName} as ${savedShare.permission === "EDITOR" ? "Editor" : "Viewer"}.`
      );
    } catch {
      setError("Network error while saving share permission.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePermissionChange(
    share: ShareEntry,
    nextPermission: SharePermissionValue
  ) {
    setError(null);
    setFeedback(null);
    setUpdatingId(share.userId);

    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(documentId)}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: share.userEmail, permission: nextPermission }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        share?: ShareEntry;
      };

      if (!response.ok || !data.share) {
        setError(data.error ?? "Unable to update permission.");
        setUpdatingId(null);
        return;
      }

      setShares((prev) =>
        prev.map((item) => (item.userId === share.userId ? data.share! : item))
      );
      setFeedback(
        `Updated ${share.userName} to ${nextPermission === "EDITOR" ? "Editor" : "Viewer"}.`
      );
    } catch {
      setError("Network error while updating permission.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleRevoke(share: ShareEntry) {
    setError(null);
    setFeedback(null);
    setUpdatingId(share.userId);

    try {
      const response = await fetch(
        `/api/documents/${encodeURIComponent(documentId)}/share?userId=${encodeURIComponent(
          share.userId
        )}`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Unable to revoke access.");
        setUpdatingId(null);
        return;
      }

      setShares((prev) => prev.filter((item) => item.userId !== share.userId));
      setFeedback(`Removed ${share.userName}'s access.`);
    } catch {
      setError("Network error while revoking access.");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <Modal
      open={open}
      title={`Share “${documentTitle}”`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Done
        </button>
      }
    >
      {error ? (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      ) : null}

      {feedback ? (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{feedback}</span>
        </div>
      ) : null}

      <form
        onSubmit={handleShare}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
      >
        <div className="field">
          <label htmlFor="share-email" className="field-label">
            Recipient email
          </label>
          <input
            id="share-email"
            type="email"
            list="draftly-users-datalist"
            className="input"
            placeholder="reviewer@draftly.demo"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <datalist id="draftly-users-datalist">
            {users.map((u) => (
              <option key={u.id} value={u.email}>
                {u.name}
              </option>
            ))}
          </datalist>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="share-permission" className="field-label">
              Permission
            </label>
            <select
              id="share-permission"
              className="select"
              value={permission}
              onChange={(event) => setPermission(event.target.value as SharePermissionValue)}
            >
              <option value="VIEWER">Viewer — can read only</option>
              <option value="EDITOR">Editor — can read and edit</option>
            </select>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting || !email.trim()}>
            {submitting ? (
              <Loader2 size={15} className="spin" />
            ) : (
              <UserPlus size={15} />
            )}
            Share
          </button>
        </div>
      </form>

      <div>
        <div
          style={{
            fontSize: 12,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "var(--color-muted)",
            marginBottom: 8,
          }}
        >
          People with access
        </div>

        {loading ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--color-muted)", fontSize: 13 }}>
            <Loader2 size={15} className="spin" />
            Loading access list...
          </div>
        ) : shares.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--color-muted)" }}>
            This document is currently private to you.
          </p>
        ) : (
          <div className="share-list">
            {shares.map((share) => (
              <div key={share.id} className="share-row">
                <div className="share-row-info">
                  <div className="share-row-name">{share.userName}</div>
                  <div className="share-row-email">{share.userEmail}</div>
                </div>
                <div className="share-row-controls">
                  <select
                    aria-label={`Permission for ${share.userName}`}
                    className="select"
                    style={{ width: "auto", padding: "5px 8px", fontSize: 12.5 }}
                    value={share.permission}
                    disabled={updatingId === share.userId}
                    onChange={(event) =>
                      void handlePermissionChange(
                        share,
                        event.target.value as SharePermissionValue
                      )
                    }
                  >
                    <option value="VIEWER">Viewer</option>
                    <option value="EDITOR">Editor</option>
                  </select>
                  <button
                    type="button"
                    className="icon-btn danger"
                    aria-label={`Remove ${share.userName}'s access`}
                    title="Revoke access"
                    disabled={updatingId === share.userId}
                    onClick={() => void handleRevoke(share)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

