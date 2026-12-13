import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { publishChapter } from "@/features/publishing/actions";
import { DraftPreview } from "@/features/publishing/DraftPreview";
import { MangaPreview } from "@/features/manga/MangaPreview";
import { getChapterForEditing } from "@/features/publishing/queries";
import { listFigureImages } from "@/features/media/queries";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Chapter preview" };

export default async function PreviewChapterPage({
  params,
}: PageProps<"/admin/works/[id]/chapters/[sectionId]/preview">) {
  const viewer = await requireAdminPage();
  const { id, sectionId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(sectionId).success) notFound();
  const chapter = await getChapterForEditing(id, sectionId);
  if (!chapter || chapter.inTrash || chapter.workInTrash) notFound();
  const warning =
    chapter.workStatus !== "published"
      ? "The work itself is not published: readers will see this chapter only after the work is published."
      : chapter.status === "changed"
        ? "Publishing replaces the chapter readers see now."
        : chapter.status === "published"
          ? "This version is already published."
          : undefined;

  if (chapter.workKind === "manga" || chapter.workKind === "illustrated") {
    return (
      <>
        <AdminNav current="/admin/works" userId={viewer.userId} />
        <MangaPreview
          workId={id}
          sectionId={sectionId}
          workTitle={chapter.workTitle}
          title={chapter.title}
          readingDirection={chapter.readingDirection}
          warning={warning}
        />
      </>
    );
  }
  if (!chapter.docValid) notFound();

  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <DraftPreview
        backHref={`/admin/works/${id}/chapters/${sectionId}`}
        backLabel="Back to the chapter"
        kind={chapter.workKind}
        lang={chapter.lang}
        title={chapter.title}
        above={
          <p lang={chapter.lang === "mixed" ? undefined : chapter.lang}>{chapter.workTitle}</p>
        }
        doc={chapter.doc}
        version={chapter.version}
        savedAt={chapter.updatedAt}
        warning={
          chapter.workStatus !== "published"
            ? "The work itself is not published: readers will see this chapter only after the work is published."
            : chapter.status === "changed"
              ? "Publishing replaces the chapter text readers see now."
              : chapter.status === "published"
                ? "This version is already published."
                : undefined
        }
        action={publishChapter}
        fields={{ workId: id, sectionId }}
        images={await listFigureImages(id)}
      />
    </>
  );
}
