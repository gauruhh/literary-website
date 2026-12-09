import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { CollectionNeighbours } from "./queries";
import { textLang } from "./WorkText";

/** Previous and next work in each collection that lists this work (Phase 4 R3). */
export async function CollectionNav({
  collections,
  locale,
}: {
  collections: readonly CollectionNeighbours[];
  locale: "ne" | "en";
}) {
  if (collections.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "Reading" });
  return (
    <div className="border-t border-parchment">
      {collections.map((collection) => (
        <nav
          key={collection.slug}
          aria-label={t("collectionNav", { title: collection.title })}
          className="py-8"
          data-testid="collection-nav"
        >
          <p className="mb-4">
            <Link
              href={`/collections/${collection.slug}`}
              className="inline-flex min-h-6 items-center underline"
            >
              {t("backToCollection", { title: collection.title })}
            </Link>
          </p>
          <div className="flex flex-wrap justify-between gap-4">
            {collection.previous ? (
              <Link
                href={`/works/${collection.previous.slug}`}
                className="inline-flex min-h-6 flex-col underline"
              >
                <span className="smallcaps text-sm text-ink-muted">{t("previousWork")}</span>
                <span lang={textLang(collection.previous.lang)}>{collection.previous.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {collection.next ? (
              <Link
                href={`/works/${collection.next.slug}`}
                className="inline-flex min-h-6 flex-col text-end underline"
              >
                <span className="smallcaps text-sm text-ink-muted">{t("nextWork")}</span>
                <span lang={textLang(collection.next.lang)}>{collection.next.title}</span>
              </Link>
            ) : null}
          </div>
        </nav>
      ))}
    </div>
  );
}
