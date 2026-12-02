import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import {
  addCollectionEntry,
  deleteCollection,
  moveCollectionEntry,
  removeCollectionEntry,
  setCollectionPublished,
  updateCollection,
} from "@/features/publishing/actions";
import {
  ActionButton,
  AddEntryForm,
  CollectionDetailsForm,
  TypedConfirmForm,
} from "@/features/publishing/forms";
import { PublicLinks } from "@/features/publishing/PublicationPanel";
import { getCollection } from "@/features/publishing/queries";
import { KIND_LABELS, LANG_LABELS } from "@/features/works/schema";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Collection" };

export default async function CollectionPage({ params }: PageProps<"/admin/collections/[id]">) {
  const viewer = await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const collection = await getCollection(id);
  if (!collection) notFound();
  const lang = collection.lang === "mixed" ? undefined : collection.lang;
  const published = collection.status === "published";

  return (
    <>
      <AdminNav current="/admin/collections" userId={viewer.userId} />
      <div className="space-y-8">
        <p className="text-sm text-ink-muted">
          <Link href="/admin/collections" className="underline underline-offset-4">
            Collections
          </Link>{" "}
          / {collection.kind === "series" ? "Series" : "Collection"} ·{" "}
          {LANG_LABELS[collection.lang]} · <code>{collection.slug}</code>
        </p>
        <h1 lang={lang} className="font-display text-3xl">
          {collection.title}
        </h1>

        <section
          aria-labelledby="publication"
          data-testid="publication"
          className="space-y-3 rounded border border-parchment p-4"
        >
          <h2 id="publication" className="font-semibold">
            Publication
          </h2>
          <p className="text-sm" data-testid="publication-status" data-status={collection.status}>
            {published ? "Published" : "Draft (not public)"}
          </p>
          <p className="text-sm text-ink-muted">
            Readers see only the published works in it, in this order.
          </p>
          <div className="flex flex-wrap items-start gap-2">
            <ActionButton
              action={setCollectionPublished}
              fields={{ collectionId: collection.id, publish: published ? "0" : "1" }}
              label={published ? "Unpublish" : "Publish"}
              variant={published ? "secondary" : "primary"}
            />
          </div>
          {published ? <PublicLinks path={`/collections/${collection.slug}`} /> : null}
        </section>

        <section aria-labelledby="entries" className="space-y-4">
          <h2 id="entries" className="text-xl font-semibold">
            Works, in order
          </h2>
          {collection.entries.length === 0 ? (
            <p className="text-ink-muted">No works yet.</p>
          ) : (
            <ol className="divide-y divide-parchment text-sm" data-testid="entries">
              {collection.entries.map((entry, index) => (
                <li
                  key={entry.workId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                  data-testid="entry"
                >
                  <span>
                    <span className="text-ink-muted">{index + 1}. </span>
                    <Link
                      href={`/admin/works/${entry.workId}`}
                      lang={entry.lang === "mixed" ? undefined : entry.lang}
                      className="text-base underline underline-offset-4"
                    >
                      {entry.title}
                    </Link>
                    <span className="text-ink-muted">
                      {" · "}
                      {entry.inTrash
                        ? "in Trash (hidden from readers)"
                        : entry.published
                          ? "published"
                          : "draft (hidden from readers)"}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-start gap-1">
                    <ActionButton
                      action={moveCollectionEntry}
                      fields={{ collectionId: collection.id, workId: entry.workId, direction: -1 }}
                      label="↑"
                      ariaLabel={`Move “${entry.title}” up`}
                      variant="small"
                    />
                    <ActionButton
                      action={moveCollectionEntry}
                      fields={{ collectionId: collection.id, workId: entry.workId, direction: 1 }}
                      label="↓"
                      ariaLabel={`Move “${entry.title}” down`}
                      variant="small"
                    />
                    <ActionButton
                      action={removeCollectionEntry}
                      fields={{ collectionId: collection.id, workId: entry.workId }}
                      label="Remove"
                      ariaLabel={`Remove “${entry.title}” from this collection`}
                      variant="small"
                    />
                  </span>
                </li>
              ))}
            </ol>
          )}
          <AddEntryForm
            action={addCollectionEntry}
            collectionId={collection.id}
            candidates={collection.candidates.map((work) => ({
              id: work.id,
              label: `${work.title} (${KIND_LABELS[work.kind]}, ${LANG_LABELS[work.lang]})`,
            }))}
          />
        </section>

        <section aria-labelledby="details" className="space-y-3">
          <h2 id="details" className="text-xl font-semibold">
            Details
          </h2>
          <CollectionDetailsForm
            action={updateCollection}
            collectionId={collection.id}
            title={collection.title}
            description={collection.description ?? ""}
            lang={lang}
          />
        </section>

        <section aria-labelledby="delete" className="space-y-3">
          <h2 id="delete" className="text-xl font-semibold">
            Delete
          </h2>
          {published ? (
            <p className="text-sm text-ink-muted">Unpublish the collection to delete it.</p>
          ) : (
            <TypedConfirmForm
              action={deleteCollection}
              fields={{ collectionId: collection.id }}
              slug={collection.slug}
              label="Delete collection"
              warning="Delete this collection? Its works are not changed or deleted."
            />
          )}
        </section>
      </div>
    </>
  );
}
