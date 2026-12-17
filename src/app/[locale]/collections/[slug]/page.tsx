import type { Metadata } from "next";
import { ogLocale, pageAlternates } from "@/lib/seo/metadata";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { CardArtwork } from "@/components/literary/CardArtwork";
import { IndexRow } from "@/components/literary/IndexRow";
import { SectionHead } from "@/components/literary/SectionHead";
import { COVER_TONE, TypeCover } from "@/components/literary/TypeCover";
import { Link } from "@/i18n/navigation";
import {
  collectionEntries,
  collectionLook,
  startReadingHref,
} from "@/features/catalogue/collection-page";
import { cardArtFrom } from "@/features/catalogue/covers";
import { getCatalogue } from "@/features/catalogue/queries";
import { getCollectionCover, getPublishedCollection } from "@/features/reading/queries";
import { textLang } from "@/features/reading/WorkText";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

/*
 * Public page of a collection or series (Phase 3 M4; opening from P7-5 Batch B): the cover
 * (the author's, else a typographic one), the author's description when there is one, the
 * number of works, Start reading, and the works in the author's order. An entry appears only
 * when both the collection and the work are published (RLS); a protected work shows only its
 * catalogue fields and the lock (C7). Server-rendered: no script beyond the analytics beacon.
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
    openGraph: {
      type: "website",
      title: collection.title,
      description,
      locale: ogLocale(locale),
      url: `/${locale}/collections/${collection.slug}`,
    },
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
  const cover = collection.coverId
    ? cardArtFrom(await getCollectionCover(collection.id, collection.coverId).catch(() => []))
    : undefined;
  const lang = textLang(collection.lang);

  return (
    <article className="layout-wide" data-testid="collection">
      <AnalyticsBeacon kind="collection" locale={locale} collection={collection.id} />
      <header className="collection-landing">
        <div className="collection-cover" data-testid="collection-cover">
          {cover ? (
            <CardArtwork art={cover} sizes="(min-width: 48rem) 16rem, 50vw" />
          ) : (
            <TypeCover tone={COVER_TONE[tone]} />
          )}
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
            <p className="card-meta">{kinds("works", { count: entries.length })}</p>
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
    </article>
  );
}
