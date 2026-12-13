import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { publishWork } from "@/features/publishing/actions";
import { DraftPreview } from "@/features/publishing/DraftPreview";
import { getWorkPublication } from "@/features/publishing/queries";
import { listFigureImages } from "@/features/media/queries";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Preview" };

export default async function PreviewWorkPage({ params }: PageProps<"/admin/works/[id]/preview">) {
  const viewer = await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const work = await getWorkPublication(id);
  if (!work || work.inTrash || !work.draftDoc) notFound();

  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <DraftPreview
        backHref={`/admin/works/${work.id}`}
        backLabel="Back to the editor"
        kind={work.kind}
        lang={work.lang}
        title={work.draftTitle}
        doc={work.draftDoc}
        version={work.draftVersion}
        savedAt={work.draftSavedAt}
        warning={
          work.status === "published"
            ? "This version is already published."
            : work.status === "changed"
              ? "Publishing replaces the text readers see now."
              : undefined
        }
        action={publishWork}
        fields={{ workId: work.id }}
        images={await listFigureImages(work.id)}
      />
    </>
  );
}
