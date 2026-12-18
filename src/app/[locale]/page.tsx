import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getLocale } from "next-intl/server";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { ReturningHeader } from "@/components/layout/ReturningHeader";
import { CatalogueNotice } from "@/features/catalogue/CatalogueNotice";
import { HomeCatalogue } from "@/features/home/HomeCatalogue";
import { pageAlternates } from "@/lib/seo/metadata";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

export async function generateMetadata(): Promise<Metadata> {
  return { alternates: pageAlternates((await getLocale()) === "en" ? "en" : "ne", "/") };
}

/**
 * The home page (Phase 7 P7-4, the approved home specimen): a compact introduction with the
 * temporary name, then the catalogue sections. The name, logo and signature stay placeholders
 * until the owner supplies them (D2).
 */
export default function HomePage() {
  const locale = useLocale();
  const t = useTranslations("Home");
  const footer = useTranslations("Footer");
  const meta = useTranslations("Meta");

  return (
    <div className="page">
      <AnalyticsBeacon kind="home" locale={locale === "en" ? "en" : "ne"} />
      <ReturningHeader />
      <section aria-labelledby="masthead" className="layout-full home-hero">
        <p className="card-kicker">{t("kicker")}</p>
        <h1 id="masthead" className="home-hero-title">
          {siteConfig.name[locale]}
          {siteConfig.nameIsPlaceholder && (
            <span className="sr-only"> ({meta("placeholderName")})</span>
          )}
        </h1>
        <p className="home-hero-tagline">{footer("tagline")}</p>
        <span aria-hidden="true" className="rule-accent" />
      </section>

      {/* Published works: read at request time from the cached catalogue (Phase 4 R2). */}
      <Suspense fallback={<CatalogueNotice state="loading" />}>
        <HomeCatalogue />
      </Suspense>
    </div>
  );
}
