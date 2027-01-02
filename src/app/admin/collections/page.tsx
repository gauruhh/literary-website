import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { createCollection } from "@/features/publishing/actions";
import { NewCollectionForm } from "@/features/publishing/forms";
import { listCollections } from "@/features/publishing/queries";
import { LANG_LABELS } from "@/features/works/schema";
import { requireAdminPage } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Collections" };

export default async function CollectionsPage({ searchParams }: PageProps<"/admin/collections">) {
  const viewer = await requireAdminPage();
  const collections = await listCollections();
  const deleted = (await searchParams).deleted === "1";

  return (
    <>
      <AdminNav current="/admin/collections" userId={viewer.userId} />
      <div className="studio-page">
        <header className="studio-head">
          <div>
            <h1>Collections and series</h1>
            <p>
              Works in the order you choose. Removing a work from one, or deleting the collection,
              never changes the work.
            </p>
          </div>
        </header>
        {deleted ? (
          <p role="status" className="studio-notice">
            The collection was deleted. Its works are unchanged.
          </p>
        ) : null}
        {collections.length === 0 ? (
          <p className="studio-note">No collections yet.</p>
        ) : (
          <ul className="studio-list" data-testid="collections">
            {collections.map((collection) => (
              <li key={collection.id}>
                <Link
                  href={`/admin/collections/${collection.id}`}
                  lang={collection.lang === "mixed" ? undefined : collection.lang}
                  className="studio-row-title"
                >
                  {collection.title}
                </Link>
                <span className="studio-status" data-status={collection.status}>
                  {collection.status === "published" ? "Published" : "Draft (not public)"}
                </span>
                <span className="studio-note">
                  {collection.kind === "series" ? "Series" : "Collection"} ·{" "}
                  {LANG_LABELS[collection.lang]} · {collection.entries}{" "}
                  {collection.entries === 1 ? "work" : "works"}
                </span>
              </li>
            ))}
          </ul>
        )}
        <section aria-labelledby="new-collection" className="studio-section">
          <h2 id="new-collection">New collection or series</h2>
          <NewCollectionForm action={createCollection} />
        </section>
      </div>
    </>
  );
}
