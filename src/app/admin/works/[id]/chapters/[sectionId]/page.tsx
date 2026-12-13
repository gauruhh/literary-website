import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { adminStyles } from "@/components/admin/styles";
import { EditorLoader } from "@/features/editor/EditorLoader";
import { listFigureImages } from "@/features/media/queries";
import { MangaChapter } from "@/features/manga/MangaChapter";
import { ChapterDetailsForm } from "@/features/structure/forms";
import { chapterStructure, coverOptions, listParts } from "@/features/structure/queries";
import { trashChapter, unpublishChapter } from "@/features/publishing/actions";
import { ActionButton } from "@/features/publishing/forms";
import { PublicLinks, STATUS_LABELS } from "@/features/publishing/PublicationPanel";
import { getChapterForEditing } from "@/features/publishing/queries";
import { getRecoveryKey } from "@/features/works/queries";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Chapter" };

export default async function EditChapterPage({
  params,
  searchParams,
}: PageProps<"/admin/works/[id]/chapters/[sectionId]">) {
  const viewer = await requireAdminPage();
  const { id, sectionId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(sectionId).success) notFound();
  const chapter = await getChapterForEditing(id, sectionId);
  if (!chapter || chapter.inTrash || chapter.workInTrash) notFound();
  const query = await searchParams;
  const published = query.published === "1";
  const paged = chapter.workKind === "manga" || chapter.workKind === "illustrated";
  const pageNumber = Number(typeof query.page === "string" ? query.page : "1") || 1;
  const lang = chapter.lang === "mixed" ? undefined : chapter.lang;
  const [parts, covers, structure] = await Promise.all([
    listParts(id),
    coverOptions(id),
    chapterStructure(sectionId),
  ]);

  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <div className="space-y-6">
        <p className="text-sm text-ink-muted">
          <Link href="/admin/works" className="underline underline-offset-4">
            Works
          </Link>{" "}
          /{" "}
          <Link href={`/admin/works/${id}`} lang={lang} className="underline underline-offset-4">
            {chapter.workTitle}
          </Link>{" "}
          / chapter <code>{chapter.slug}</code>
        </p>
        <section
          aria-labelledby="publication"
          data-testid="publication"
          className="space-y-3 rounded border border-parchment p-4"
        >
          <h2 id="publication" className="font-semibold">
            Chapter publication
          </h2>
          {published ? (
            <p role="status" className="text-sm font-medium">
              Chapter published.
              {chapter.workStatus !== "published"
                ? " Readers will see it once the work is published."
                : " Readers now see this version."}
            </p>
          ) : null}
          <p className="text-sm" data-testid="publication-status" data-status={chapter.status}>
            {STATUS_LABELS[chapter.status]}
            {chapter.workStatus !== "published" ? " · the work itself is not published" : ""}
          </p>
          <div className="flex flex-wrap items-start gap-2">
            <Link
              href={`/admin/works/${id}/chapters/${sectionId}/preview`}
              className={adminStyles.primary}
            >
              Preview and publish
            </Link>
            {chapter.status !== "draft" ? (
              <ActionButton
                action={unpublishChapter}
                fields={{ workId: id, sectionId }}
                label="Unpublish chapter"
                confirm="Unpublish this chapter? Readers will no longer see it. The text is kept."
              />
            ) : null}
            <ActionButton
              action={trashChapter}
              fields={{ workId: id, sectionId }}
              label="Move to Trash"
              variant="danger"
              confirm="Move this chapter to Trash? It is unpublished at once and can be restored from Trash."
            />
          </div>
          {chapter.status !== "draft" && chapter.workStatus === "published" ? (
            <PublicLinks path={`/works/${chapter.workSlug}/${chapter.slug}`} />
          ) : null}
        </section>
        <section
          aria-labelledby="chapter-structure"
          className="space-y-2 rounded border border-parchment p-4"
        >
          <h2 id="chapter-structure" className="font-semibold">
            Part and cover
          </h2>
          <ChapterDetailsForm
            workId={id}
            sectionId={sectionId}
            parts={parts}
            partId={structure?.partId ?? null}
            covers={covers}
            coverId={structure?.coverId ?? null}
          />
        </section>
        {paged ? (
          <MangaChapter workId={id} sectionId={sectionId} page={pageNumber} />
        ) : chapter.docValid ? (
          <EditorLoader
            workId={id}
            sectionId={sectionId}
            lang={chapter.lang}
            initialTitle={chapter.title}
            initialDoc={chapter.doc}
            initialVersion={chapter.version}
            initialSavedAt={chapter.updatedAt}
            userId={viewer.userId}
            recoveryKey={await getRecoveryKey(viewer.userId)}
            images={await listFigureImages(id)}
          />
        ) : (
          <p role="alert" className="rounded border border-danger p-3 text-danger">
            The stored chapter did not pass validation, so it was not opened and nothing has been
            changed. Report this before editing the chapter again.
          </p>
        )}
      </div>
    </>
  );
}
