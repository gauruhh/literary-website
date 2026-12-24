import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { BrowseForms } from "@/components/literary/BrowseForms";
import { Emph } from "@/components/literary/Emph";
import { PublicationMeta } from "@/components/literary/PublicationMeta";
import { CardArtwork, type CardArt } from "@/components/literary/CardArtwork";
import { FORM_ICON, Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { CollectionSummary, PublicationSummary } from "@/lib/content/types";
import { CatalogueNotice } from "@/features/catalogue/CatalogueNotice";
import { cardArts } from "@/features/catalogue/covers";
import { getCatalogue } from "@/features/catalogue/queries";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";
import {
  filterCatalogue,
  RECENT_SHOWN,
  SHOW_VALUES,
  searchHref,
  seeAllHref,
  type SearchFilters,
} from "./filters";
import { SEARCH_LIMITS, parseQuery } from "./match";
import { KeepFilterInView } from "./KeepFilterInView";
import { getSearchIndex } from "./queries";
import { runSearch, type SearchResults } from "./results";

type Locale = "ne" | "en";

/**
 * FR-22 search, redesigned in Phase 7 P7-4 from the approved search specimens, with the D10
 * filters; refined in P7-5 E3 (owner's option S2: no decorative rule, Browse by form only when
 * nothing matches; one rounded box; one filter row, both languages always searched). A plain
 * GET form (works without JavaScript; the query stays in the address, so
 * results can be bookmarked and Back works); the filters are links that keep the query. The
 * query is shown only as text, never as markup, and is not logged or stored. Results are
 * ordered by relevance (Q12) and show only catalogue fields (S1–S9: never a protected work's
 * text, in results, excerpts, counts or caches).
 */
export async function SearchView({
  locale,
  query,
  filters,
}: {
  locale: Locale;
  query: string;
  filters: SearchFilters;
}) {
  const t = await getTranslations({ locale, namespace: "Search" });
  const nav = await getTranslations({ locale, namespace: "Nav" });
  const showLabel = (value: (typeof SHOW_VALUES)[number]) =>
    value === "all" ? t("all") : value === "collections" ? t("collectionsFilter") : nav(value);

  return (
    <div className="page" data-testid="search">
      {/* Counted as a page kind only: the query is never sent (plan section 6). */}
      <AnalyticsBeacon kind="search" locale={locale} />
      <section className="layout-reading search-head" aria-labelledby="search-title">
        <h1 id="search-title" className="search-title">
          <Emph text={t("findTitle")} />
        </h1>
        <p className="page-intro">{t("findIntro")}</p>
        {/* Keyed by the query, so the box shows exactly the searched words after each search. */}
        <form
          key={query}
          role="search"
          method="get"
          action={`/${locale}/search`}
          className="search-form"
        >
          <div className="search-field">
            <Icon name="search" className="site-icon search-field-icon" />
            <label htmlFor="search-q" className="sr-only">
              {t("label")}
            </label>
            <input
              id="search-q"
              name="q"
              type="search"
              defaultValue={query}
              placeholder={t("placeholder")}
              maxLength={SEARCH_LIMITS.rawMax}
              autoComplete="off"
              enterKeyHint="search"
              aria-describedby="search-help"
            />
            {/* After a search, clearing opens the page without it (no script needed); before
                one, it empties the box. Shown only while there is text (CSS). */}
            {query ? (
              <Link
                href={searchHref("", filters)}
                className="search-clear"
                data-testid="search-clear"
              >
                <Icon name="close" className="site-icon" />
                <span className="sr-only">{t("clear")}</span>
              </Link>
            ) : (
              <button type="reset" className="search-clear" data-testid="search-clear">
                <Icon name="close" className="site-icon" />
                <span className="sr-only">{t("clear")}</span>
              </button>
            )}
            <button type="submit" className="search-go" data-testid="search-submit">
              <Icon name="right" className="site-icon" />
              <span className="sr-only">{t("submit")}</span>
            </button>
          </div>
          {/* The current filter goes with a new query; the default is left out of the address. */}
          {filters.show !== "all" ? <input type="hidden" name="show" value={filters.show} /> : null}
        </form>
        {/* Phones: one row that scrolls sideways (P7-5 Batch B). */}
        <ul
          className="chips filter-row"
          aria-label={t("show")}
          data-testid="search-show"
          data-filter-row
        >
          {SHOW_VALUES.map((value) => (
            <li key={value}>
              <Link
                href={searchHref(query, { show: value })}
                aria-current={value === filters.show ? "true" : undefined}
              >
                {showLabel(value)}
              </Link>
            </li>
          ))}
        </ul>
        <KeepFilterInView current={filters.show} />
        <details className="search-tips">
          <summary>
            <Icon name="info" className="site-icon" />
            {t("tips")}
          </summary>
          <p id="search-help">{t("help")}</p>
        </details>
      </section>

      <SearchOutcome locale={locale} query={query} filters={filters} />
    </div>
  );
}

async function SearchOutcome({
  locale,
  query,
  filters,
}: {
  locale: Locale;
  query: string;
  filters: SearchFilters;
}) {
  const t = await getTranslations({ locale, namespace: "Search" });
  const parsed = parseQuery(query);
  const summary =
    filters.show !== "all" ? (
      <p className="card-meta search-summary" data-testid="search-filter-summary">
        {t("filtered", { show: filters.show, lang: "all" })}
      </p>
    ) : null;

  if (query.trim() && parsed.tooShort) {
    return (
      <div className="layout-reading">
        <p className="empty-state">{t("tooShort")}</p>
      </div>
    );
  }

  let catalogue: Awaited<ReturnType<typeof getCatalogue>>;
  let results: SearchResults | null = null;
  try {
    const [full, index] = await Promise.all([
      getCatalogue(),
      query.trim() ? getSearchIndex() : Promise.resolve(null),
    ]);
    catalogue = full;
    if (index) results = runSearch(index, full, parsed, filters);
  } catch {
    return <CatalogueNotice state="unavailable" />;
  }

  // No query yet: the newest works (or every collection) within the filter. "See all" only
  // when there are more than six (All: Recently published; a form: its catalogue).
  if (!results) {
    const within = filterCatalogue(catalogue, filters);
    const recentWorks = within.works.slice(0, RECENT_SHOWN);
    const recentCollections = filters.show === "collections" ? within.collections : [];
    const seeAll = seeAllHref(filters.show, within.works.length);
    const r = await getTranslations({ locale, namespace: "Reading" });
    const home = await getTranslations({ locale, namespace: "Home" });
    const arts = await cardArts(recentWorks);
    return (
      <div className="layout-reading search-outcome" data-testid="search-start">
        {summary}
        {recentWorks.length > 0 || recentCollections.length > 0 ? (
          <section aria-labelledby="search-recent">
            <div className="section-head section-head-small">
              <h2 id="search-recent">{t("recent")}</h2>
            </div>
            <ul className="result-list" data-testid="search-recent">
              {recentWorks.map((work) => (
                <WorkResult key={work.id} work={work} locale={locale} art={arts.get(work.id)} />
              ))}
              {recentCollections.map((collection) => (
                <CollectionResult key={collection.id} collection={collection} />
              ))}
            </ul>
            {seeAll ? (
              <Link href={seeAll} className="search-see-all" data-testid="search-see-all">
                {filters.show === "all"
                  ? home("viewAll")
                  : r(`allForm.${filters.show as "poetry" | "stories" | "writings" | "manga"}`)}
                <Icon name="right" className="site-icon" />
              </Link>
            ) : null}
          </section>
        ) : (
          <p className="empty-state">{t("nothingYet")}</p>
        )}
      </div>
    );
  }

  const count = results.worksTotal + results.collectionsTotal;
  const arts = await cardArts(results.works);
  return (
    <div className="layout-reading search-outcome">
      <div>
        <p role="status" className="search-count" data-testid="search-count">
          {t("results", { count, query: query.trim() })}
        </p>
        {summary}
        {parsed.shortened && <p className="card-meta">{t("shortened")}</p>}
        {parsed.termsDropped && (
          <p className="card-meta">{t("termsDropped", { max: SEARCH_LIMITS.maxTerms })}</p>
        )}
      </div>

      {count === 0 ? (
        <div className="search-none" data-testid="search-none">
          <p className="search-none-title">{t("noneTitle")}</p>
          <p className="card-meta">{t("noneHint")}</p>
          <BrowseForms compact />
        </div>
      ) : null}

      {results.worksTotal > 0 ? (
        <ResultGroup
          id="search-works-title"
          title={t("works")}
          shown={results.works.length}
          total={results.worksTotal}
          locale={locale}
        >
          <ul className="result-list" data-testid="search-works">
            {results.works.map((work) => (
              <WorkResult key={work.id} work={work} locale={locale} art={arts.get(work.id)} />
            ))}
          </ul>
        </ResultGroup>
      ) : null}

      {results.collectionsTotal > 0 ? (
        <ResultGroup
          id="search-collections-title"
          title={t("collections")}
          shown={results.collections.length}
          total={results.collectionsTotal}
          locale={locale}
        >
          <ul className="result-list" data-testid="search-collections">
            {results.collections.map((collection) => (
              <CollectionResult key={collection.id} collection={collection} />
            ))}
          </ul>
        </ResultGroup>
      ) : null}
    </div>
  );
}

async function ResultGroup({
  id,
  title,
  shown,
  total,
  locale,
  children,
}: {
  id: string;
  title: string;
  shown: number;
  total: number;
  locale: Locale;
  children: ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "Search" });
  return (
    <section aria-labelledby={id}>
      <div className="section-head section-head-small">
        <h2 id={id}>{title}</h2>
      </div>
      {shown < total ? <p className="card-meta">{t("showing", { shown, total })}</p> : null}
      {children}
    </section>
  );
}

/** A work as a result row: its cover (never for a protected work, C7) or form icon, form (and
 *  its language if not the page's), title, its opening or the owner's description in two
 *  lines, metadata (C7 fields only), arrow. */
async function WorkResult({
  work,
  locale,
  art,
}: {
  work: PublicationSummary;
  locale: Locale;
  art?: CardArt | undefined;
}) {
  const t = await getTranslations({ locale, namespace: "Search" });
  const w = await getTranslations({ locale, namespace: "Work" });
  const opening = work.opening.join(" ");
  return (
    <li className="card result-row">
      {art && !work.isProtected ? (
        <span aria-hidden="true" className="result-icon result-cover">
          <CardArtwork art={art} sizes="2.75rem" />
        </span>
      ) : (
        <span aria-hidden="true" className="result-icon">
          <Icon name={FORM_ICON[work.form]} className="site-icon" />
        </span>
      )}
      <div className="min-w-0">
        <p className="card-kicker">
          {w(`form.${work.form}`)}
          {work.lang !== locale ? <span> · {t("inLanguage", { lang: work.lang })}</span> : null}
        </p>
        <h3 lang={work.lang} className="card-title">
          {work.href ? (
            <Link href={work.href} className="card-link">
              {work.title}
            </Link>
          ) : (
            work.title
          )}
        </h3>
        {opening ? (
          <p lang={work.lang} className="result-desc clamp-2">
            {opening}
          </p>
        ) : null}
        <PublicationMeta work={work} />
      </div>
      <Icon name="arrow" className="card-arrow" />
    </li>
  );
}

async function CollectionResult({ collection }: { collection: CollectionSummary }) {
  const c = await getTranslations("Collection");
  const nav = await getTranslations("Nav");
  return (
    <li className="card result-row">
      <span aria-hidden="true" className="result-icon">
        <Icon name="shelf" className="site-icon" />
      </span>
      <div className="min-w-0">
        <p className="card-kicker">
          {nav(collection.form)} · {c(collection.kind)}
        </p>
        <h3 lang={collection.lang} className="card-title">
          {collection.href ? (
            <Link href={collection.href} className="card-link">
              {collection.title}
            </Link>
          ) : (
            collection.title
          )}
        </h3>
        {collection.description ? (
          <p lang={collection.lang} className="result-desc clamp-2">
            {collection.description}
          </p>
        ) : null}
        <p className="card-meta">{c("works", { count: collection.workCount })}</p>
      </div>
      <Icon name="arrow" className="card-arrow" />
    </li>
  );
}
