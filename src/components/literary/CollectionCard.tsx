import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { CollectionSummary } from "@/lib/content/types";
import { PlaceholderBadge } from "./PlaceholderBadge";
import { COVER_TONE, TypeCover } from "./TypeCover";

/**
 * A collection or series (the approved specimens): a small book cover in the collection's
 * tone, the form and kind, the title, the number of works and an arrow. The whole card is the
 * link.
 */
export function CollectionCard({
  collection,
  headingLevel = 3,
}: {
  collection: CollectionSummary;
  /** Position in the list (kept for callers; the card no longer shows a call number). */
  index?: number;
  headingLevel?: 2 | 3;
}) {
  const t = useTranslations("Collection");
  const nav = useTranslations("Nav");
  const Heading = headingLevel === 2 ? "h2" : "h3";

  return (
    <article className="card collection-card" data-testid="collection-card">
      <TypeCover
        title={collection.title}
        lang={collection.lang}
        tone={COVER_TONE[collection.tone]}
        small
      />
      <div className="min-w-0">
        <p className="card-kicker">
          {nav(collection.form)} · {t(collection.kind)}
        </p>
        <Heading lang={collection.lang} className="card-title">
          {collection.href ? (
            <Link href={collection.href} className="card-link">
              {collection.title}
            </Link>
          ) : (
            collection.title
          )}
        </Heading>
        <p className="card-meta">
          <span>{t("works", { count: collection.workCount })}</span>
          {collection.isPlaceholder && <PlaceholderBadge />}
        </p>
      </div>
      <Icon name="arrow" className="card-arrow" />
    </article>
  );
}
