import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { WorkTile } from "@/components/literary/WorkTile";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";
import { CatalogueNotice } from "./CatalogueNotice";
import { cardArts } from "./covers";
import { LATEST_FILTERS, latestHref, latestWorks, type LatestFilter } from "./latest";
import { loadCatalogue } from "./queries";

type Locale = "ne" | "en";

/**
 * Recently published (/ne/latest, /en/latest; owner, P7-4): the destination of the home page's
 * "View all". Every listed work across the forms, newest first, as the approved shared tiles,
 * with a form filter (links, so it works without JavaScript). The same anonymous, cached
 * catalogue read as the home page; covers through the access-checked media lookup; a protected
 * work shows only its catalogue fields and the lock (C7). Search stays a separate page.
 */
export async function LatestView({ locale, filter }: { locale: Locale; filter: LatestFilter }) {
  const t = await getTranslations({ locale, namespace: "Latest" });
  const nav = await getTranslations({ locale, namespace: "Nav" });
  return (
    <div className="page" data-testid="latest">
      <AnalyticsBeacon kind="listing" locale={locale} />
      <header className="layout-wide form-heading">
        <Icon name="list" className="form-icon" />
        <h1>{t("title")}</h1>
        <p className="page-intro">{t("intro")}</p>
        <span aria-hidden="true" className="rule-accent" />
      </header>
      <nav className="layout-wide" aria-label={t("filter")}>
        <ul className="chips" data-testid="latest-filter">
          {LATEST_FILTERS.map((value) => (
            <li key={value}>
              <Link href={latestHref(value)} aria-current={value === filter ? "true" : undefined}>
                {value === "all" ? t("all") : nav(value)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Suspense fallback={<CatalogueNotice state="loading" />}>
        <LatestList filter={filter} />
      </Suspense>
    </div>
  );
}

async function LatestList({ filter }: { filter: LatestFilter }) {
  const catalogue = await loadCatalogue();
  const t = await getTranslations("Latest");
  if (!catalogue) return <CatalogueNotice state="unavailable" />;
  const works = latestWorks(catalogue.works, filter);
  if (works.length === 0) {
    return (
      <div className="layout-wide empty-state" data-testid="latest-empty">
        <p>{filter === "all" ? t("empty") : t("emptyForm")}</p>
        {filter === "all" ? null : (
          <Link href={latestHref("all")} className="text-link">
            {t("showAll")}
            <Icon name="right" className="site-icon" />
          </Link>
        )}
      </div>
    );
  }
  const art = await cardArts(works);
  return (
    <ol className="layout-wide tile-grid" data-testid="latest-works">
      {works.map((work) => (
        <li key={work.id}>
          <WorkTile work={work} art={art.get(work.id)} headingLevel={2} />
        </li>
      ))}
    </ol>
  );
}
