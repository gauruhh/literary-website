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
      <div className="space-y-8">
        <h1 className="font-display text-3xl">Collections and series</h1>
        {deleted ? (
          <p role="status" className="font-medium">
            The collection was deleted. Its works are unchanged.
          </p>
        ) : null}
        <p className="text-ink-muted">
          A series or collection lists works in the order you choose (for example a poetry series).
          Removing a work from one, or deleting the collection, never changes the work.
        </p>
        {collections.length === 0 ? (
          <p className="text-ink-muted">No collections yet.</p>
        ) : (
          <table className="w-full text-left text-sm" data-testid="collections">
            <thead className="text-ink-muted">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Title
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Kind
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Language
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Status
                </th>
                <th scope="col" className="py-2 font-medium">
                  Works
                </th>
              </tr>
            </thead>
            <tbody>
              {collections.map((collection) => (
                <tr key={collection.id} className="border-t border-parchment">
                  <td className="py-2 pr-4">
                    <Link
                      href={`/admin/collections/${collection.id}`}
                      lang={collection.lang === "mixed" ? undefined : collection.lang}
                      className="text-base underline underline-offset-4"
                    >
                      {collection.title}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">
                    {collection.kind === "series" ? "Series" : "Collection"}
                  </td>
                  <td className="py-2 pr-4">{LANG_LABELS[collection.lang]}</td>
                  <td className="py-2 pr-4">
                    {collection.status === "published" ? "Published" : "Draft (not public)"}
                  </td>
                  <td className="py-2">{collection.entries}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <section aria-labelledby="new-collection" className="space-y-3">
          <h2 id="new-collection" className="text-xl font-semibold">
            New collection or series
          </h2>
          <NewCollectionForm action={createCollection} />
        </section>
      </div>
    </>
  );
}
