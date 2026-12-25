"use client";

import { useActionState } from "react";
import { question } from "@/components/admin/question";
import { useConfirmedSubmit } from "@/components/ui/use-confirmed-submit";
import { adminStyles } from "@/components/admin/styles";
import { REVISION_REASON_LABELS } from "@/features/works/schema";
import { useHydrated } from "@/lib/react/use-hydrated";
import { restoreMangaRevision } from "./page-actions";
import type { MangaRevision } from "./queries";

const when = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});

/** Earlier versions of a manga chapter's pages, each restorable into the draft. */
export function MangaHistory({
  workId,
  sectionId,
  version,
  revisions,
}: {
  workId: string;
  sectionId: string;
  version: number;
  revisions: MangaRevision[];
}) {
  const [state, action, pending] = useActionState(restoreMangaRevision, {});
  const { onSubmit, confirmDialog } = useConfirmedSubmit(() =>
    question(
      "Restore this version into the draft? The current pages are kept in the history first.",
      "Restore this version",
    ),
  );
  const hydrated = useHydrated();
  if (revisions.length === 0) {
    return <p className="text-sm text-ink-muted">No earlier versions yet.</p>;
  }
  return (
    <div className="space-y-2">
      {confirmDialog}
      <ol className="divide-y divide-parchment" data-testid="manga-history">
        {revisions.map((revision) => {
          const label = `${REVISION_REASON_LABELS[revision.reason] ?? revision.reason}, ${when.format(new Date(revision.createdAt))} UTC`;
          return (
            <li
              key={revision.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              data-revision={revision.id}
            >
              <span>
                {label} · {revision.pages} page{revision.pages === 1 ? "" : "s"}
              </span>
              <form action={action} onSubmit={onSubmit}>
                <input type="hidden" name="workId" value={workId} />
                <input type="hidden" name="sectionId" value={sectionId} />
                <input type="hidden" name="revisionId" value={revision.id} />
                <input type="hidden" name="version" value={version} />
                <button
                  type="submit"
                  className={adminStyles.small}
                  disabled={!hydrated || pending}
                  aria-label={`Restore: ${label}`}
                >
                  Restore
                </button>
              </form>
            </li>
          );
        })}
      </ol>
      {state.error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {state.error}
        </p>
      ) : (
        <p role="status" className="text-sm text-ink-muted">
          {state.done ?? ""}
        </p>
      )}
    </div>
  );
}
