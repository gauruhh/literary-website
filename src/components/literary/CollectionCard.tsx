import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { CollectionSummary } from "@/lib/content/types";
import { PlaceholderBadge } from "./PlaceholderBadge";

/**
 * A library catalogue card: kind and call number, title, the number of works inside.
 * Ruled lines and the punched hole are decorative.
 */
export function CollectionCard({
  collection,
  index,
  headingLevel = 3,
}: {
  collection: CollectionSummary;
  index: number;
  headingLevel?: 2 | 3;
}) {
  const t = useTranslations("Collection");
  const nav = useTranslations("Nav");
  const format = useFormatter();
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const callNumber = format.number(index + 1, { minimumIntegerDigits: 2 });

  return (
    <article
      data-testid="collection-card"
      className="relative flex min-h-48 flex-col border border-parchment bg-surface px-5 pt-4 pb-8 [background-image:repeating-linear-gradient(to_bottom,transparent_0,transparent_calc(1.75rem-1px),color-mix(in_srgb,var(--parchment)_70%,transparent)_calc(1.75rem-1px),color-mix(in_srgb,var(--parchment)_70%,transparent)_1.75rem)] [background-position:0_3.25rem]"
    >
      <div className="flex items-baseline justify-between border-b-2 border-sepia pb-2">
        <p className="smallcaps text-sm text-sepia-text">
          {t(collection.kind)} · {nav(collection.form)}
        </p>
        <p className="text-sm text-ink-muted tabular-nums">{callNumber}</p>
      </div>
      <Heading lang={collection.lang} className="mt-4 text-2xl text-ink">
        {collection.href ? (
          <Link href={collection.href} className="no-underline hover:underline">
            {collection.title}
          </Link>
        ) : (
          collection.title
        )}
      </Heading>
      <p className="mt-auto flex items-center gap-2 pt-4 text-sm text-ink-muted">
        <span>{t("works", { count: collection.workCount })}</span>
        {collection.isPlaceholder && <PlaceholderBadge />}
      </p>
      <span
        aria-hidden="true"
        className="absolute bottom-2.5 left-1/2 size-3 -translate-x-1/2 rounded-full border border-parchment bg-paper"
      />
    </article>
  );
}
