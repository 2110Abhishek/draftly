import Link from "next/link";
import { redirect } from "next/navigation";
import { FileX2 } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { getDocumentAccess } from "@/lib/permissions";
import { serializeDocumentDetail } from "@/lib/serializers";
import { EditorWorkspace } from "@/components/EditorWorkspace";

export const dynamic = "force-dynamic";

interface DocumentPageProps {
  params: Promise<{ id: string }>;
}

export default async function DocumentPage({ params }: DocumentPageProps) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const access = await getDocumentAccess(id, user.id);

  if (!access) {
    return (
      <main className="auth-page">
        <section className="auth-card" style={{ textAlign: "center", alignItems: "center" }}>
          <div className="empty-state-icon" style={{ margin: "0 auto 14px" }}>
            <FileX2 size={22} />
          </div>
          <h1 className="auth-title" style={{ fontSize: 22 }}>
            Document not found
          </h1>
          <p className="auth-subtitle" style={{ margin: "8px 0 22px" }}>
            This document does not exist or you do not have permission to view it.
          </p>
          <Link href="/dashboard" className="btn btn-primary">
            Back to Dashboard
          </Link>
        </section>
      </main>
    );
  }

  return (
    <EditorWorkspace
      initialDocument={serializeDocumentDetail(access.document, access.role)}
      currentUser={user}
    />
  );
}

