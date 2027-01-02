import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminNav } from "@/components/admin/AdminNav";
import { Icon } from "@/components/ui/Icon";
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
import { ReorderList } from "@/features/publishing/ReorderList";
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
      <div className="studio-page">
        <header>
          <Link href="/admin/collections" className="studio-back">
            <Icon name="left" className="site-icon" />
            Collections
          </Link>
          <div className="studio-head">
            <div>
              <h1 lang={lang}>{collection.title}</h1>
              <p>
                {collection.kind === "series" ? "Series" : "Collection"} ·{" "}
                {LANG_LABELS[collection.lang]} · <code>{collection.slug}</code>
              </p>
            </div>
          </div>
        </header>

        <section aria-labelledby="publication" data-testid="publication" className="studio-section">
          <h2 id="publication">Publication</h2>
          <p>
            <span
              className="studio-status"
              data-testid="publication-status"
              data-status={collection.status}
            >
              {published ? "Published" : "Draft (not public)"}
            </span>
          </p>
          <p className="studio-note">Readers see only the published works in it, in this order.</p>
          <div className="studio-actions">
            <ActionButton
              action={setCollectionPublished}
              fields={{ collectionId: collection.id, publish: published ? "0" : "1" }}
              label={published ? "Unpublish" : "Publish"}
              variant={published ? "secondary" : "primary"}
            />
          </div>
          {published ? <PublicLinks path={`/collections/${collection.slug}`} /> : null}
        </section>

        <section aria-labelledby="entries" data-testid="entries-panel" className="studio-section">
          <h2 id="entries">Works, in order</h2>
          <ReorderList
            items={collection.entries.map((entry) => ({
              id: entry.workId,
              title: entry.title,
              lang: entry.lang === "mixed" ? undefined : entry.lang,
              href: `/admin/works/${entry.workId}`,
              details: entry.inTrash
                ? "in Trash (hidden from readers)"
                : entry.published
                  ? "published"
                  : "draft (hidden from readers)",
            }))}
            move={moveCollectionEntry}
            fields={{ collectionId: collection.id }}
            itemField="workId"
            rowAction={{
              action: removeCollectionEntry,
              label: "Remove",
              ariaLabel: "Remove “{title}” from this collection",
            }}
            label="Works in this collection, in order"
            emptyText="No works yet."
            listTestId="entries"
            rowTestId="entry"
          />
          <AddEntryForm
            action={addCollectionEntry}
            collectionId={collection.id}
            candidates={collection.candidates.map((work) => ({
              id: work.id,
              label: `${work.title} (${KIND_LABELS[work.kind]}, ${LANG_LABELS[work.lang]})`,
            }))}
          />
        </section>

        <section aria-labelledby="details" className="studio-section">
          <h2 id="details">Details</h2>
          <CollectionDetailsForm
            action={updateCollection}
            collectionId={collection.id}
            title={collection.title}
            description={collection.description ?? ""}
            lang={lang}
          />
        </section>

        <section aria-labelledby="delete" className="studio-section">
          <h2 id="delete">Delete</h2>
          {published ? (
            <p className="studio-note">Unpublish the collection to delete it.</p>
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
