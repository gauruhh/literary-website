import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getLocale } from "next-intl/server";
import { Suspense } from "react";
import { siteConfig } from "@/config/site";
import { CatalogueNotice } from "@/features/catalogue/CatalogueNotice";
import { HomeCatalogue } from "@/features/home/HomeCatalogue";
import { pageAlternates } from "@/lib/seo/metadata";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

export async function generateMetadata(): Promise<Metadata> {
  return { alternates: pageAlternates((await getLocale()) === "en" ? "en" : "ne", "/") };
}

export default function HomePage() {
  const locale = useLocale();
  const t = useTranslations("Home");
  const meta = useTranslations("Meta");

  return (
    <div>
      <AnalyticsBeacon kind="home" locale={locale === "en" ? "en" : "ne"} />
      {/* Masthead: full width (hero) */}
      <section aria-labelledby="masthead" className="layout-full pt-8 sm:pt-12">
        <div className="rule-double" />
        <div className="smallcaps flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2 text-sm text-ink-muted">
          <span>{t("issue", { number: 0 })}</span>
          <span className="hidden sm:inline">{t("forms")}</span>
        </div>
        <h1
          id="masthead"
          className="py-6 text-center text-[clamp(3.25rem,1.2rem+9vw,8.75rem)] leading-[0.95] tracking-[-0.02em] text-ink sm:py-10"
        >
          {siteConfig.name[locale]}
        </h1>
        {siteConfig.nameIsPlaceholder && (
          <p className="-mt-2 mb-4 text-center text-sm text-ink-muted sm:-mt-5">
            ({meta("placeholderName")})
          </p>
        )}
        <div className="border-t border-ink" />
      </section>

      {/* Published works: read at request time from the cached catalogue (Phase 4 R2). */}
      <div className="layout-wide">
        <Suspense fallback={<CatalogueNotice state="loading" />}>
          <HomeCatalogue />
        </Suspense>
      </div>
    </div>
  );
}
