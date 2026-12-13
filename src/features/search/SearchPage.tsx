import { getTranslations } from "next-intl/server";
import { CollectionCard } from "@/components/literary/CollectionCard";
import { MangaCard } from "@/components/literary/MangaCard";
import { PublicationCard } from "@/components/literary/PublicationCard";
import { SectionHeading } from "@/components/literary/SectionHeading";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { Link } from "@/i18n/navigation";
import { CatalogueNotice } from "@/features/catalogue/CatalogueNotice";
import { getCatalogue } from "@/features/catalogue/queries";
import { SEARCH_LIMITS, parseQuery } from "./match";
import { getSearchIndex } from "./queries";
import { runSearch, type SearchResults } from "./results";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

type Locale = "ne" | "en";

/**
 * FR-22: the search page's content. A plain GET form (works without JavaScript; the query stays
 * in the address, so results can be bookmarked and Back works) and the results, rendered on the
 * server. The query is shown only as text, never as markup, and is not logged or stored.
 */
export async function SearchView({ locale, query }: { locale: Locale; query: string }) {
  const t = await getTranslations({ locale, namespace: "Search" });

  return (
    <div className="layout-wide" data-testid="search">
      {/* Counted as a page kind only: the query is never sent (plan section 6). */}
      <AnalyticsBeacon kind="search" locale={locale === "en" ? "en" : "ne"} />
      <header className="border-b border-ink pt-12 pb-10 sm:pt-16">
        <h1 className="text-[clamp(2.75rem,1.8rem+4vw,5rem)] leading-none text-ink">
          {t("title")}
        </h1>
        <p className="mt-4 max-w-xl text-lg text-ink-muted">{t("intro")}</p>
        <form
          role="search"
          method="get"
          action={`/${locale}/search`}
          className="mt-8 flex max-w-2xl flex-wrap items-end gap-3"
        >
          <div className="min-w-0 flex-1 basis-64">
            <label htmlFor="search-q" className="block font-medium text-ink">
              {t("label")}
            </label>
            <input
              id="search-q"
              name="q"
              type="search"
              defaultValue={query}
              maxLength={SEARCH_LIMITS.rawMax}
              autoComplete="off"
              enterKeyHint="search"
              aria-describedby="search-help"
              className="mt-1 block min-h-11 w-full rounded border border-ink-muted bg-paper px-3 py-2 text-lg text-ink focus-visible:outline-2 focus-visible:outline-offset-2"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center rounded bg-ink px-5 text-paper hover:opacity-90"
          >
            {t("submit")}
          </button>
        </form>
        <p id="search-help" className="mt-3 max-w-2xl text-sm text-ink-muted">
          {t("help")}
        </p>
      </header>

      <SearchOutcome locale={locale} query={query} />
    </div>
  );
}

async function SearchOutcome({ locale, query }: { locale: Locale; query: string }) {
  const t = await getTranslations({ locale, namespace: "Search" });
  const parsed = parseQuery(query);
  if (!query.trim()) return <Notice>{t("empty")}</Notice>;
  if (parsed.tooShort) return <Notice>{t("tooShort")}</Notice>;

  let results: SearchResults;
  try {
    const [index, catalogue] = await Promise.all([getSearchIndex(), getCatalogue()]);
    results = runSearch(index, catalogue, parsed);
  } catch {
    return <CatalogueNotice state="unavailable" />;
  }
  const count = results.worksTotal + results.collectionsTotal;

  return (
    <div className="mt-10">
      <p role="status" className="text-lg font-medium text-ink" data-testid="search-count">
        {t("results", { count, query: query.trim() })}
      </p>
      {parsed.shortened && <p className="mt-2 text-sm text-ink-muted">{t("shortened")}</p>}
      {parsed.termsDropped && (
        <p className="mt-2 text-sm text-ink-muted">
          {t("termsDropped", { max: SEARCH_LIMITS.maxTerms })}
        </p>
      )}

      {count === 0 && <BrowseLinks locale={locale} />}

      {results.worksTotal > 0 && (
        <section aria-labelledby="search-works" className="mt-12">
          <SectionHeading id="search-works">{t("works")}</SectionHeading>
          <Shown shown={results.works.length} total={results.worksTotal} locale={locale} />
          <ul className="grid gap-x-14 md:grid-cols-2 xl:grid-cols-3" data-testid="search-works">
            {results.works.map((work) => (
              <li key={work.id} className="border-t border-parchment py-10">
                {work.lang !== locale && (
                  <p className="smallcaps mb-2 text-sm text-sepia-text">
                    {t("inLanguage", { lang: work.lang })}
                  </p>
                )}
                {work.form === "manga" ? (
                  <MangaCard work={work} />
                ) : (
                  <PublicationCard work={work} variant="feature" />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {results.collectionsTotal > 0 && (
        <section aria-labelledby="search-collections" className="mt-12">
          <SectionHeading id="search-collections">{t("collections")}</SectionHeading>
          <Shown
            shown={results.collections.length}
            total={results.collectionsTotal}
            locale={locale}
          />
          <ul
            className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
            data-testid="search-collections"
          >
            {results.collections.map((collection, index) => (
              <li key={collection.id}>
                <CollectionCard collection={collection} index={index} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="mt-10 text-lg text-ink-muted">{children}</p>;
}

async function Shown({ shown, total, locale }: { shown: number; total: number; locale: Locale }) {
  if (shown >= total) return null;
  const t = await getTranslations({ locale, namespace: "Search" });
  return <p className="mb-4 text-sm text-ink-muted">{t("showing", { shown, total })}</p>;
}

async function BrowseLinks({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "Search" });
  const nav = await getTranslations({ locale, namespace: "Nav" });
  return (
    <div className="mt-6">
      <p className="text-ink-muted">{t("none")}</p>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        {NAV_ITEMS.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              className="inline-flex min-h-6 items-center text-lg underline underline-offset-4"
            >
              {nav(item.key)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
