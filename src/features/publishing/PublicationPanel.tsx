import Link from "next/link";
import type { ReactNode } from "react";
import { adminStyles } from "@/components/admin/styles";
import { studioDateTime } from "@/lib/studio-dates";
import { createChapter, moveChapter, trashChapter, trashWork, unpublishWork } from "./actions";
import { ExportWithMedia } from "./ExportWithMedia";
import { ActionButton, NewChapterForm } from "./forms";
import { ReorderList } from "./ReorderList";
import type { ChapterRow, PublicationStatus, WorkPublication } from "./queries";

/* Publication and chapter controls on the editor page (Phase 3 M4). Server Components. */

export const STATUS_LABELS: Record<PublicationStatus, string> = {
  draft: "Draft (not public)",
  published: "Published",
  changed: "Published, changes waiting",
};

/** Public addresses of a published work, in both interface languages. */
export function PublicLinks({ path }: { path: string }) {
  return (
    <span className="flex flex-wrap gap-3">
      <Link href={`/ne${path}`} className={adminStyles.link}>
        Public page (Nepali interface)
      </Link>
      <Link href={`/en${path}`} className={adminStyles.link}>
        Public page (English interface)
      </Link>
    </span>
  );
}

/** The status words under a work's or chapter's heading. */
export function PublicationStatus({
  status,
  children,
}: {
  status: PublicationStatus;
  children?: ReactNode;
}) {
  return (
    <span className="studio-status" data-status={status} data-testid="publication-status">
      {STATUS_LABELS[status]}
      {children}
    </span>
  );
}

/** Everything about a work's publication except writing and publishing it (Details tab). */
export function PublicationPanel({ work }: { work: WorkPublication }) {
  return (
    <section aria-labelledby="publication" data-testid="publication" className="studio-section">
      <h2 id="publication">Publication</h2>
      <p className="studio-note">
        Readers see only the published text. Saving the draft never changes it: preview the draft
        and publish it to update the public page.
      </p>
      {work.publishedAt ? (
        <p className="studio-note">First published {studioDateTime(work.publishedAt)}.</p>
      ) : null}
      {work.status !== "draft" ? <PublicLinks path={`/works/${work.slug}`} /> : null}
      <div className="studio-actions">
        {work.status !== "draft" ? (
          <ActionButton
            action={unpublishWork}
            fields={{ workId: work.id }}
            label="Unpublish"
            confirm="Unpublish this work? Readers will no longer see it (its chapters too). The text is kept."
          />
        ) : null}
        <a href={`/admin/works/${work.id}/export`} className={adminStyles.secondary} download>
          Export (ZIP)
        </a>
        <ExportWithMedia workId={work.id} />
        <ActionButton
          action={trashWork}
          fields={{ workId: work.id }}
          label="Move to Trash"
          variant="danger"
          confirm="Move this work to Trash? It is unpublished at once and can be restored from Trash."
        />
      </div>
    </section>
  );
}

export function ChaptersPanel({
  workId,
  workPublished,
  introduction,
  chapters,
}: {
  workId: string;
  workPublished: boolean;
  /** The work has a text of its own before its chapters (not manga or illustrated works). */
  introduction: boolean;
  chapters: ChapterRow[];
}) {
  return (
    <section
      aria-labelledby="chapters-heading"
      data-testid="chapters-panel"
      className="studio-section"
    >
      <h2 id="chapters-heading">Chapters</h2>
      <p className="studio-note">
        {introduction ? "The Writing tab holds the work's introduction; it may stay empty. " : ""}
        Each chapter is published on its own; readers see a chapter only when both it and the work
        are published.
        {workPublished ? "" : " This work is not published, so no chapter is public yet."}
      </p>
      <ReorderList
        items={chapters.map((chapter) => ({
          id: chapter.id,
          title: chapter.title,
          href: `/admin/works/${workId}/chapters/${chapter.id}`,
          details: (
            <>
              {STATUS_LABELS[chapter.status]} · <code>{chapter.slug}</code>
              {chapter.part ? <> · part “{chapter.part}”</> : null}
            </>
          ),
        }))}
        move={moveChapter}
        fields={{ workId }}
        itemField="sectionId"
        rowAction={{
          action: trashChapter,
          label: "Trash",
          ariaLabel: "Move “{title}” to Trash",
          confirm: {
            text: "Move this chapter to Trash? It is unpublished at once and can be restored from Trash.",
            label: "Move to Trash",
          },
        }}
        label="Chapters, in reading order"
        emptyText="No chapters yet."
        listTestId="chapter-list"
        rowTestId="chapter-row"
      />
      <NewChapterForm action={createChapter} workId={workId} />
    </section>
  );
}
