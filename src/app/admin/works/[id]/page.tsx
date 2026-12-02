import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { EditorLoader } from "@/features/editor/EditorLoader";
import { getRecoveryKey, getWorkForEditing } from "@/features/works/queries";
import { EDITABLE_KINDS, KIND_LABELS, LANG_LABELS } from "@/features/works/schema";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Editor" };

export default async function EditWorkPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const work = await getWorkForEditing(id);
  if (!work) notFound();

  const editable = (EDITABLE_KINDS as readonly string[]).includes(work.kind);

  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <div className="space-y-4">
        <p className="text-sm text-ink-muted">
          <Link href="/admin/works" className="underline underline-offset-4">
            Works
          </Link>{" "}
          / {KIND_LABELS[work.kind]} · {LANG_LABELS[work.lang]} · {work.status} ·{" "}
          <code>{work.slug}</code>
        </p>
        {!work.docValid ? (
          <p role="alert" className="rounded border border-danger p-3 text-danger">
            The stored draft did not pass validation, so it was not opened and nothing has been
            changed. Report this before editing the work again.
          </p>
        ) : editable ? (
          <EditorLoader
            workId={work.id}
            lang={work.lang}
            initialTitle={work.title}
            initialDoc={work.doc}
            initialVersion={work.version}
            initialSavedAt={work.updatedAt}
            userId={viewer.userId}
            recoveryKey={await getRecoveryKey(viewer.userId)}
          />
        ) : (
          <p>This form is edited with tools that arrive in a later milestone.</p>
        )}
      </div>
    </>
  );
}
