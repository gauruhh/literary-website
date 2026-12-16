import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { CollectionSummary } from "@/lib/content/types";
import { PlaceholderBadge } from "./PlaceholderBadge";
import { COVER_TONE } from "./TypeCover";

/**
 * A collection or series as a full-width card in its cover colour (the approved home
 * reference, R2): the title inside, the number of works below and a book outline. The colours
 * are artwork colours, the same in both themes. With `description`, the owner's published
 * description follows as a two-line excerpt (D9, Q10); the text itself is never shortened.
 */
export function CollectionBar({
  collection,
  description = false,
  headingLevel = 3,
}: {
  collection: CollectionSummary;
  description?: boolean;
  headingLevel?: 2 | 3;
}) {
  const t = useTranslations("Collection");
  const nav = useTranslations("Nav");
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const tone = COVER_TONE[collection.tone];
  return (
    <article
      className={`card collection-bar ${tone === 1 ? "" : `collection-bar-${tone}`}`}
      data-testid="collection-card"
    >
      <Heading lang={collection.lang} className="card-title">
        {collection.href ? (
          <Link href={collection.href} className="card-link">
            {collection.title}
          </Link>
        ) : (
          collection.title
        )}
        <span className="sr-only">
          {" "}
          ({nav(collection.form)}, {t(collection.kind)})
        </span>
      </Heading>
      {description && collection.description ? (
        <p lang={collection.lang} className="collection-bar-desc clamp-2">
          {collection.description}
        </p>
      ) : null}
      <p>
        <span aria-hidden="true">{t(collection.kind)} · </span>
        {t("works", { count: collection.workCount })}
        {collection.isPlaceholder && <PlaceholderBadge className="ms-2" />}
      </p>
      <span aria-hidden="true" className="collection-bar-book" />
    </article>
  );
}
