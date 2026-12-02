import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/AdminNav";
import {
  purgeChapter,
  purgeWork,
  restoreChapter,
  restoreWork,
} from "@/features/publishing/actions";
import { ActionButton, TypedConfirmForm } from "@/features/publishing/forms";
import { listTrash, purgeImpact } from "@/features/publishing/queries";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Trash" };

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/*
 * Trash (Phase 3 M4, owner decision 3): works and chapters moved here are unpublished and kept
 * until the author restores them or deletes them permanently. Nothing is ever deleted
 * automatically; permanent deletion asks for the web address and a confirmation, and removes
 * only the item itself (its chapters, revisions, comments and collection entries), never other
 * works or shared media.
 */
export default async function TrashPage() {
  const viewer = await requireAdminPage();
  const entries = await listTrash();
  const impacts = new Map(
    await Promise.all(
      entries
        .filter((entry) => entry.type === "work")
        .map(async (entry) => [entry.id, await purgeImpact(entry.id)] as const),
    ),
  );

  return (
    <>
      <AdminNav current="/admin/trash" userId={viewer.userId} />
      <div className="space-y-6">
        <h1 className="font-display text-3xl">Trash</h1>
        <p className="text-ink-muted">
          Items here are not public. Restoring brings an item back as a draft; nothing is deleted
          unless you delete it here.
        </p>
        {entries.length === 0 ? (
          <p className="text-ink-muted">Trash is empty.</p>
        ) : (
          <ul className="divide-y divide-parchment" data-testid="trash">
            {entries.map((entry) => {
              const lang = entry.lang === "mixed" ? undefined : entry.lang;
              const impact = entry.type === "work" ? impacts.get(entry.id) : undefined;
              return (
                <li
                  key={`${entry.type}-${entry.id}`}
                  className="space-y-3 py-4"
                  data-testid="trash-entry"
                >
                  <p>
                    <span className="smallcaps text-sm text-ink-muted">
                      {entry.type === "work" ? "Work" : "Chapter"}
                    </span>{" "}
                    <span lang={lang} className="text-lg">
                      {entry.title}
                    </span>
                    {entry.type === "chapter" ? (
                      <span className="text-ink-muted">
                        {" "}
                        of <span lang={lang}>{entry.workTitle}</span>
                      </span>
                    ) : null}{" "}
                    <span className="text-sm text-ink-muted">
                      · <code>{entry.slug}</code> · moved to Trash{" "}
                      {dateTime.format(new Date(entry.deletedAt))} (UTC)
                    </span>
                  </p>
                  {entry.type === "work" ? (
                    <>
                      <ActionButton
                        action={restoreWork}
                        fields={{ workId: entry.id }}
                        label="Restore as draft"
                      />
                      <TypedConfirmForm
                        action={purgeWork}
                        fields={{ workId: entry.id }}
                        slug={entry.slug}
                        label="Delete permanently"
                        warning={`Delete this work permanently, with ${plural(impact?.chapters ?? 0, "chapter", "chapters")}, ${plural(impact?.revisions ?? 0, "saved version", "saved versions")}, ${plural(impact?.comments ?? 0, "comment", "comments")} and its entries in ${plural(impact?.collections ?? 0, "collection", "collections")}? Other works and shared media are not affected.`}
                      />
                      {impact ? (
                        <p className="text-sm text-ink-muted">
                          Deleting also removes its {plural(impact.chapters, "chapter", "chapters")}
                          , {plural(impact.revisions, "saved version", "saved versions")},{" "}
                          {plural(impact.comments, "comment", "comments")} and{" "}
                          {plural(impact.collections, "collection entry", "collection entries")}.
                          Export the work first if you want a copy.
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <>
                      {entry.workInTrash ? (
                        <p className="text-sm text-ink-muted">
                          Its work is also in Trash: restore the work first.
                        </p>
                      ) : (
                        <ActionButton
                          action={restoreChapter}
                          fields={{ workId: entry.workId, sectionId: entry.id }}
                          label="Restore as draft"
                        />
                      )}
                      <TypedConfirmForm
                        action={purgeChapter}
                        fields={{ workId: entry.workId, sectionId: entry.id }}
                        slug={entry.slug}
                        label="Delete permanently"
                        warning="Delete this chapter permanently, with its saved versions? The rest of the work is not affected."
                      />
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
