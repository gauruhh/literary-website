import type { Metadata } from "next";
import { shareMetadata } from "@/features/share/queries";
import { pageAlternates } from "@/lib/seo/metadata";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { ReturningHeader } from "@/components/layout/ReturningHeader";
import { IndexRow } from "@/components/literary/IndexRow";
import { CollectionCard } from "@/components/literary/CollectionCard";
import { SectionHead } from "@/components/literary/SectionHead";
import { COVER_TONE, TypeCover } from "@/components/literary/TypeCover";
import { Link } from "@/i18n/navigation";
import {
  collectionEntries,
  collectionLook,
  collectionMinutes,
  otherCollections,
  startReadingHref,
} from "@/features/catalogue/collection-page";
import { getCatalogue } from "@/features/catalogue/queries";
import { getPublishedCollection, getWorkMinutes } from "@/features/reading/queries";
import { textLang } from "@/features/reading/WorkText";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

/*
 * Public page of a collection or series (Phase 3 M4; opening from P7-5 Batch B): a typographic
 * cover in the collection's tone, the author's description when there is one, the
 * number of works, Start reading, and the works in the author's order. An entry appears only
 * when both the collection and the work are published (RLS); a protected work shows only its
 * catalogue fields and the lock (C7). Server-rendered: no script beyond the analytics beacon.
 * P7-5 F: the whole reading time when every entry's is known, then up to two other collections
 * (a sideways shelf on phones) and the way to all of them.
 *
 * The author's own collection cover is not shown: visitors cannot look up a cover's served
 * copies without a new database function (the media table's original_id is not readable by
 * visitors, migration 7), and Author Studio cannot set one yet. Options are with the owner
 * (P7-5 Batch B report).
 */
export const instant = false;

type Props = PageProps<"/[locale]/collections/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const collection = await getPublishedCollection(slug);
  if (!collection) return {};
  const description = collection.description?.trim() || undefined;
  return {
    title: collection.title,
    description,
    alternates: pageAlternates(locale, `/collections/${collection.slug}`),
    openGraph: await shareMetadata({
      locale,
      type: "website",
      title: collection.title,
      description,
      path: `/collections/${collection.slug}`,
    }),
  };
}

export default async function CollectionPage({ params }: Props) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const collection = await getPublishedCollection(slug);
  if (!collection) notFound();
  const t = await getTranslations({ locale, namespace: "Reading" });
  const kinds = await getTranslations({ locale, namespace: "Collection" });

  // The catalogue's allow-listed fields for each entry (a protected work: title, date, lock).
  const catalogue = await getCatalogue().catch(() => null);
  const entries = collectionEntries(collection.entries, catalogue);
  const start = startReadingHref(entries);
  const { tone } = collectionLook(collection.id, catalogue);
  const lang = textLang(collection.lang);
  const workT = await getTranslations({ locale, namespace: "Work" });
  const chaptered = new Map(
    await Promise.all(
      entries
        .filter(({ work }) => work.chapterCount && !work.isProtected && work.form !== "manga")
        .map(
          async ({ work }) =>
            [work.slug, await getWorkMinutes(work.slug).catch(() => null)] as const,
        ),
    ),
  );
  const kindOf = new Map(
    collection.entries.flatMap((entry) => (entry.work ? [[entry.id, entry.work.kind]] : [])),
  );
  const minutes = collectionMinutes(entries, kindOf, chaptered);
  const others = otherCollections(catalogue?.collections ?? [], collection.id);

  return (
    <article className="layout-wide" data-testid="collection">
      <AnalyticsBeacon kind="collection" locale={locale} collection={collection.id} />
      <ReturningHeader />
      <header className="collection-landing">
        <div className="collection-cover" data-testid="collection-cover">
          <TypeCover tone={COVER_TONE[tone]} />
        </div>
        <div className="collection-info">
          <p className="card-kicker">{kinds(collection.kind)}</p>
          <h1 lang={lang} className="collection-title">
            {collection.title}
          </h1>
          {collection.description?.trim() ? (
            <p lang={lang} className="collection-desc" data-testid="collection-description">
              {collection.description}
            </p>
          ) : null}
          {entries.length > 0 ? (
            <div className="collection-facts">
              <p className="card-meta">{kinds("works", { count: entries.length })}</p>
              {minutes ? (
                <p className="collection-time" data-testid="collection-time">
                  {workT("minutes", { minutes })}
                </p>
              ) : null}
            </div>
          ) : null}
          {start ? (
            <Link href={start} className="button" data-testid="start-reading">
              {t("startReading")}
              <Icon name="arrow" className="site-icon" />
            </Link>
          ) : null}
        </div>
      </header>
      <section aria-labelledby="works" className="collection-works">
        <SectionHead id="works">{t("works")}</SectionHead>
        {entries.length === 0 ? (
          <p className="empty-state" data-testid="collection-empty">
            {t("emptyCollection")}
          </p>
        ) : (
          <ol data-testid="collection-works">
            {entries.map((entry, index) => (
              <IndexRow
                key={entry.work.id}
                work={entry.work}
                n={index + 1}
                locale={locale}
                formOnly={!entry.detailed}
              />
            ))}
          </ol>
        )}
      </section>
      <section className="collection-more" aria-labelledby={others.length ? "more" : undefined}>
        {others.length > 0 ? (
          <>
            <SectionHead id="more">{t("moreCollections")}</SectionHead>
            <ul className="collection-shelf" data-testid="more-collections">
              {others.map((other) => (
                <li key={other.id}>
                  <CollectionCard collection={other} />
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p>
          <Link href="/collections" className="text-link" data-testid="explore-collections">
            <Icon name="list" className="site-icon" />
            {t("exploreCollections")}
          </Link>
        </p>
      </section>
    </article>
  );
}
