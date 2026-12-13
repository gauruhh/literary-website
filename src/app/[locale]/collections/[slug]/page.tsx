import type { Metadata } from "next";
import { ogLocale, pageAlternates } from "@/lib/seo/metadata";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { getPublishedCollection } from "@/features/reading/queries";
import { textLang } from "@/features/reading/WorkText";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

/*
 * Public page of a collection or series (Phase 3 M4): its published works in the author's
 * order. An entry appears only when both the collection and the work are public (RLS).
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

  return (
    <article className="layout-wide" data-testid="collection">
      <AnalyticsBeacon kind="collection" locale={locale} collection={collection.id} />
      <header className="border-b border-ink pt-12 pb-8 sm:pt-16">
        <p className="smallcaps text-sm text-ink-muted">{kinds(collection.kind)}</p>
        <h1
          lang={textLang(collection.lang)}
          className="mt-3 text-[clamp(2.25rem,1.6rem+3vw,4rem)] leading-tight text-ink"
        >
          {collection.title}
        </h1>
        {collection.description ? (
          <p lang={textLang(collection.lang)} className="mt-4 max-w-prose text-lg text-ink-muted">
            {collection.description}
          </p>
        ) : null}
      </header>
      <section aria-labelledby="works" className="py-10">
        <h2 id="works" className="text-2xl">
          {t("works")}
        </h2>
        {collection.works.length === 0 ? (
          <p className="mt-4 text-ink-muted">{t("emptyCollection")}</p>
        ) : (
          <ol
            className="mt-6 grid gap-x-12 gap-y-3 md:grid-cols-2 xl:grid-cols-3"
            data-testid="collection-works"
          >
            {collection.works.map((work, index) => (
              <li key={work.slug} className="flex items-baseline gap-3">
                <span className="min-w-8 text-sm text-ink-muted">
                  {toLocaleDigits(index + 1, locale)}.
                </span>
                <Link
                  href={`/works/${work.slug}`}
                  lang={textLang(work.lang)}
                  className="inline-flex min-h-6 items-center text-lg underline"
                >
                  {work.title}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </article>
  );
}
