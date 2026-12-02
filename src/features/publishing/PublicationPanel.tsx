import Link from "next/link";
import { adminStyles } from "@/components/admin/styles";
import { createChapter, moveChapter, trashChapter, trashWork, unpublishWork } from "./actions";
import { ActionButton, NewChapterForm } from "./forms";
import type { ChapterRow, PublicationStatus, WorkPublication } from "./queries";

/* Publication and chapter controls on the editor page (Phase 3 M4). Server Components. */

export const STATUS_LABELS: Record<PublicationStatus, string> = {
  draft: "Draft (not public)",
  published: "Published",
  changed: "Published · the draft has changes that are not published yet",
};

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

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

export function PublicationPanel({
  work,
  notice,
}: {
  work: WorkPublication;
  notice?: string | undefined;
}) {
  return (
    <section
      aria-labelledby="publication"
      data-testid="publication"
      className="space-y-3 rounded border border-parchment p-4"
    >
      <h2 id="publication" className="font-semibold">
        Publication
      </h2>
      {notice ? (
        <p role="status" className="text-sm font-medium">
          {notice}
        </p>
      ) : null}
      <p className="text-sm" data-testid="publication-status" data-status={work.status}>
        {STATUS_LABELS[work.status]}
        {work.publishedAt
          ? ` · first published ${dateTime.format(new Date(work.publishedAt))} (UTC)`
          : ""}
      </p>
      <p className="text-sm text-ink-muted">
        Readers see only the published text. Saving the draft never changes it: preview the draft
        and publish it to update the public page.
      </p>
      <div className="flex flex-wrap items-start gap-2">
        <Link href={`/admin/works/${work.id}/preview`} className={adminStyles.primary}>
          Preview and publish
        </Link>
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
        <ActionButton
          action={trashWork}
          fields={{ workId: work.id }}
          label="Move to Trash"
          variant="danger"
          confirm="Move this work to Trash? It is unpublished at once and can be restored from Trash."
        />
      </div>
      {work.status !== "draft" ? <PublicLinks path={`/works/${work.slug}`} /> : null}
    </section>
  );
}

export function ChaptersPanel({
  workId,
  workPublished,
  chapters,
}: {
  workId: string;
  workPublished: boolean;
  chapters: ChapterRow[];
}) {
  return (
    <section
      aria-labelledby="chapters"
      data-testid="chapters-panel"
      className="space-y-4 rounded border border-parchment p-4"
    >
      <h2 id="chapters" className="font-semibold">
        Chapters
      </h2>
      <p className="text-sm text-ink-muted">
        The text above is the work&apos;s introduction (it may stay empty). Each chapter is
        published on its own; readers see a chapter only when both it and the work are published.
        {workPublished ? "" : " This work is not published, so no chapter is public yet."}
      </p>
      {chapters.length === 0 ? (
        <p className="text-sm text-ink-muted">No chapters yet.</p>
      ) : (
        <ol className="divide-y divide-parchment text-sm" data-testid="chapter-list">
          {chapters.map((chapter, index) => (
            <li
              key={chapter.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
              data-testid="chapter-row"
            >
              <span>
                <span className="text-ink-muted">{index + 1}. </span>
                <Link
                  href={`/admin/works/${workId}/chapters/${chapter.id}`}
                  className="text-base underline underline-offset-4"
                >
                  {chapter.title}
                </Link>{" "}
                <span className="text-ink-muted">
                  · {STATUS_LABELS[chapter.status]} · <code>{chapter.slug}</code>
                </span>
              </span>
              <span className="flex flex-wrap items-start gap-1">
                <ActionButton
                  action={moveChapter}
                  fields={{ workId, sectionId: chapter.id, direction: -1 }}
                  label="↑"
                  ariaLabel={`Move “${chapter.title}” up`}
                  variant="small"
                />
                <ActionButton
                  action={moveChapter}
                  fields={{ workId, sectionId: chapter.id, direction: 1 }}
                  label="↓"
                  ariaLabel={`Move “${chapter.title}” down`}
                  variant="small"
                />
                <ActionButton
                  action={trashChapter}
                  fields={{ workId, sectionId: chapter.id }}
                  label="Trash"
                  ariaLabel={`Move “${chapter.title}” to Trash`}
                  variant="small"
                  confirm="Move this chapter to Trash? It is unpublished at once and can be restored from Trash."
                />
              </span>
            </li>
          ))}
        </ol>
      )}
      <NewChapterForm action={createChapter} workId={workId} />
    </section>
  );
}
