"use client";

import { useRef, useState, type DragEvent } from "react";
import { AlertCircle, FileText, Loader2, Upload, X } from "lucide-react";
import { Modal } from "@/components/Modal";

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_EXTS = [".txt", ".md"];

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (documentId: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ImportModal({ open, onClose, onImported }: ImportModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  function resetAndClose() {
    if (uploading) return;
    setSelectedFile(null);
    setError(null);
    setDragging(false);
    onClose();
  }

  function validateAndPick(file: File | undefined) {
    setError(null);
    if (!file) return;

    const lower = file.name.toLowerCase();
    const isValidExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
    if (!isValidExt) {
      setSelectedFile(null);
      setError("Unsupported file type. Please choose a .txt or .md file.");
      return;
    }

    if (file.size === 0) {
      setSelectedFile(null);
      setError("This file is empty. Please choose a file with content.");
      return;
    }

    if (file.size > MAX_BYTES) {
      setSelectedFile(null);
      setError("File exceeds the 2 MB maximum size limit.");
      return;
    }

    setSelectedFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    validateAndPick(event.dataTransfer.files?.[0]);
  }

  async function handleImport() {
    if (!selectedFile) {
      setError("Please select a .txt or .md file first.");
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const response = await fetch("/api/documents/import", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        document?: { id: string };
      };

      if (!response.ok || !data.document?.id) {
        setError(data.error ?? "Failed to import document.");
        setUploading(false);
        return;
      }

      setUploading(false);
      setSelectedFile(null);
      onImported(data.document.id);
    } catch {
      setError("Network error while importing file. Please try again.");
      setUploading(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Import document"
      onClose={resetAndClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={resetAndClose}
            disabled={uploading}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleImport}
            disabled={!selectedFile || uploading}
          >
            {uploading ? (
              <>
                <Loader2 size={15} className="spin" />
                Importing...
              </>
            ) : (
              <>
                <Upload size={15} />
                Import file
              </>
            )}
          </button>
        </>
      }
    >
      <p style={{ margin: 0, fontSize: 13.5, color: "var(--color-muted)" }}>
        Upload a plain text (<code>.txt</code>) or Markdown (<code>.md</code>) file up to
        2 MB. Headings, lists, and formatting are converted safely into an editable Draftly
        document.
      </p>

      {error ? (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept=".txt,.md,text/plain,text/markdown"
        style={{ display: "none" }}
        onChange={(event) => {
          validateAndPick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {!selectedFile ? (
        <div
          role="button"
          tabIndex={0}
          className={`dropzone${dragging ? " is-dragging" : ""}`}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <div className="empty-state-icon">
            <Upload size={20} />
          </div>
          <span style={{ fontWeight: 600, fontSize: 14 }}>
            Click to browse or drag a file here
          </span>
          <span style={{ fontSize: 12, color: "var(--color-muted)" }}>
            Supports .txt and .md · Max 2 MB
          </span>
        </div>
      ) : (
        <div className="file-selected-card">
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <FileText size={20} color="var(--color-primary)" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 600,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {selectedFile.name}
              </div>
              <div style={{ fontSize: 12, color: "var(--color-muted)" }}>
                {formatBytes(selectedFile.size)}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Remove selected file"
            onClick={() => setSelectedFile(null)}
            disabled={uploading}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </Modal>
  );
}

