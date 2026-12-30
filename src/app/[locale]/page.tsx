import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { CatalogueNotice } from "@/features/catalogue/CatalogueNotice";
import { shareMetadata } from "@/features/share/queries";
import { HomeCatalogue } from "@/features/home/HomeCatalogue";
import { JsonLd } from "@/lib/seo/JsonLd";
import { pageAlternates } from "@/lib/seo/metadata";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

export async function generateMetadata(): Promise<Metadata> {
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  const t = await getTranslations("Meta");
  // The browser tab shows the short name (the layout's default title). The longer wording for
  // search and sharing is in the sharing title and the site's structured data below: a page has
  // one HTML title, and which of them a search engine shows is its own choice.
  return {
    alternates: pageAlternates(locale, "/"),
    openGraph: await shareMetadata({
      locale,
      type: "website",
      title: t("searchTitle"),
      description: t("description"),
      path: "/",
    }),
  };
}

/**
 * The home page (Phase 7 P7-4, the approved home specimen): a compact introduction with the
 * name and, directly beneath it, the tagline, then the catalogue sections.
 */
export default function HomePage() {
  const locale = useLocale();
  const t = useTranslations("Home");
  const footer = useTranslations("Footer");
  const meta = useTranslations("Meta");
  const account = useTranslations("Account");

  return (
    <div className="page">
      <AnalyticsBeacon kind="home" locale={locale === "en" ? "en" : "ne"} />
      <section aria-labelledby="masthead" className="layout-full home-hero">
        {/* After an account was deleted the reader arrives here, at this address of the page; for
            everyone else it is not shown at all (policies.css). No script and no cookie. */}
        <p id="account-deleted" tabIndex={-1} className="access-notice account-deleted">
          {account("accountDeleted")}
        </p>
        <p id="account-deleted-late" tabIndex={-1} className="access-notice account-deleted">
          {account("accountDeletedLate")}
        </p>
        <p className="card-kicker">{t("kicker")}</p>
        <h1 id="masthead" className="home-hero-title">
          <span lang="en">{siteConfig.name}</span>
        </h1>
        <p className="home-hero-tagline">{footer("tagline")}</p>
        <span aria-hidden="true" className="rule-accent" />
      </section>

      {/* Published works: read at request time from the cached catalogue (Phase 4 R2). */}
      <Suspense fallback={<CatalogueNotice state="loading" />}>
        <HomeCatalogue />
      </Suspense>
      {/* Last: before the introduction it would count as the first block and push it down. */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: siteConfig.name,
          headline: meta("searchTitle"),
          description: meta("description"),
          url: new URL(`/${locale}`, siteConfig.url).toString(),
          inLanguage: ["ne", "en"],
          author: { "@type": "Person", name: siteConfig.author },
        }}
      />
    </div>
  );
}
