import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
import { EditorLoader } from "@/features/editor/EditorLoader";
import { MangaChapter, MangaChapterHistory } from "@/features/manga/MangaChapter";
import { listFigureImages } from "@/features/media/queries";
import { trashChapter, unpublishChapter } from "@/features/publishing/actions";
import { ActionButton } from "@/features/publishing/forms";
import { PublicationStatus, PublicLinks } from "@/features/publishing/PublicationPanel";
import { getChapterForEditing } from "@/features/publishing/queries";
import { ChapterDetailsForm } from "@/features/structure/forms";
import { chapterStructure, coverOptions, listParts } from "@/features/structure/queries";
import { WorkTabs } from "@/features/studio/WorkTabs";
import { getRecoveryKey } from "@/features/works/queries";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Chapter" };

/** Pages are uploaded and processed from this page (the same limit as the media library). */
export const maxDuration = 120;

export default async function EditChapterPage({
  params,
  searchParams,
}: PageProps<"/admin/works/[id]/chapters/[sectionId]">) {
  const viewer = await requireAdminPage();
  const { id, sectionId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(sectionId).success) notFound();
  const chapter = await getChapterForEditing(id, sectionId);
  if (!chapter || chapter.inTrash || chapter.workInTrash) notFound();
  const paged = chapter.workKind === "manga" || chapter.workKind === "illustrated";
  const lang = chapter.lang === "mixed" ? undefined : chapter.lang;
  const [query, parts, covers, structure, key, images] = await Promise.all([
    searchParams,
    listParts(id),
    coverOptions(id),
    chapterStructure(sectionId),
    paged ? null : getRecoveryKey(viewer.userId),
    paged ? [] : listFigureImages(id),
  ]);
  const pageNumber = Number(typeof query.page === "string" ? query.page : "1") || 1;
  const workPublished = chapter.workStatus === "published";

  const content = paged ? (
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
      recoveryKey={key}
      images={images}
    />
  ) : (
    <p role="alert" className="studio-notice editor-notice" data-tone="problem">
      The stored chapter did not pass validation, so it was not opened and nothing has been changed.
      Report this before editing the chapter again.
    </p>
  );

  const details = (
    <>
      <section aria-labelledby="chapter-structure" className="studio-section">
        <h2 id="chapter-structure">Part and cover</h2>
        <ChapterDetailsForm
          workId={id}
          sectionId={sectionId}
          parts={parts}
          partId={structure?.partId ?? null}
          covers={covers}
          coverId={structure?.coverId ?? null}
        />
      </section>
      <section aria-labelledby="publication" data-testid="publication" className="studio-section">
        <h2 id="publication">Publication</h2>
        <p className="studio-note">
          Readers see only the published text. Saving the draft never changes it: preview the draft
          and publish it to update the public page.
        </p>
        {chapter.status !== "draft" && workPublished ? (
          <PublicLinks path={`/works/${chapter.workSlug}/${chapter.slug}`} />
        ) : null}
        <div className="studio-actions">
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
      </section>
    </>
  );

  return (
    <>
      <AdminNav current="/admin/works" userId={viewer.userId} />
      <div className="studio-page work-page">
        {query.published === "1" ? (
          <p role="status" className="studio-notice editor-notice">
            Chapter published.
            {workPublished
              ? " Readers now see this version."
              : " Readers will see it once the work is published."}
          </p>
        ) : null}
        <WorkTabs
          title={chapter.title}
          lang={lang}
          back={
            <Link href={`/admin/works/${id}#chapters`} className="studio-back">
              <Icon name="left" className="site-icon" />
              <span lang={lang}>{chapter.workTitle}</span>
            </Link>
          }
          facts={
            <>
              <PublicationStatus status={chapter.status}>
                {workPublished ? "" : " · the work itself is not published"}
              </PublicationStatus>
              <span>Chapter</span>
              <code>{chapter.slug}</code>
            </>
          }
          actions={
            <Link href={`/admin/works/${id}/chapters/${sectionId}/preview`} className="button">
              Preview and publish
            </Link>
          }
          tabs={[
            { id: "writing", label: paged ? "Pages" : "Writing", panel: content },
            { id: "details", label: "Details", panel: details },
            ...(paged
              ? [
                  {
                    id: "history",
                    label: "History",
                    panel: <MangaChapterHistory workId={id} sectionId={sectionId} />,
                  },
                ]
              : chapter.docValid
                ? [{ id: "history", label: "History" }]
                : []),
          ]}
        />
      </div>
    </>
  );
}
