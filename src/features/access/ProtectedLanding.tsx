import { getTranslations } from "next-intl/server";
import { siteConfig } from "@/config/site";
import { Link } from "@/i18n/navigation";
import {
  loadTranslationPartners,
  type WorkListing,
  type WorkMedia,
} from "@/features/reading/queries";
import { TranslationLinks } from "@/features/reading/TranslationLinks";
import { ReadingHeader } from "@/features/reading/ReadingHeader";
import { WorkCover } from "@/features/reading/WorkCover";
import { textLang } from "@/features/reading/WorkText";
import { JsonLd } from "@/lib/seo/JsonLd";
import { inLanguage, schemaType, translationLd } from "@/lib/seo/metadata";
import { AnalyticsBeacon } from "@/features/analytics/AnalyticsBeacon";

/**
 * The public page of a protected work (Phase 5 C7): only the approved catalogue information
 * (title, subtitle, catalogue cover, the owner-written description, form, language and date),
 * identical for everyone and cached. No text, chapter titles, comments or totals; reading
 * happens on the reader's own per-request page under the account pages.
 */
export async function ProtectedLanding({
  listing,
  media,
  locale,
}: {
  listing: WorkListing;
  media: WorkMedia;
  locale: "ne" | "en";
}) {
  const t = await getTranslations({ locale, namespace: "Protected" });
  const readPath = `/account/read/${listing.slug}`;
  const partners = await loadTranslationPartners(listing.id, listing.translationGroup);
  const workUrl = (slug: string) => new URL(`/${locale}/works/${slug}`, siteConfig.url).toString();
  return (
    <article className="layout-reading" data-testid="protected-landing">
      {/* A landing view counts like any public view; never a read (D3). */}
      <AnalyticsBeacon kind="work" locale={locale} work={listing.id} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": schemaType(listing.kind),
          name: listing.title,
          inLanguage: inLanguage(listing.lang),
          datePublished: listing.publishedAt,
          url: new URL(`/${locale}/works/${listing.slug}`, siteConfig.url).toString(),
          isAccessibleForFree: false,
          ...(listing.excerpt ? { description: listing.excerpt } : {}),
          ...translationLd(listing.translationGroup === listing.id, partners, workUrl),
        }}
      />
      <ReadingHeader
        locale={locale}
        kind={listing.kind}
        lang={listing.lang}
        title={listing.title}
        subtitle={listing.subtitle}
        publishedAt={listing.publishedAt}
      >
        <TranslationLinks partners={partners} locale={locale} />
      </ReadingHeader>
      <WorkCover cover={media.cover} locale={locale} />
      {listing.excerpt ? (
        <p className="py-6 text-lg" lang={textLang(listing.lang)} data-testid="work-description">
          {listing.excerpt}
        </p>
      ) : null}
      <section
        aria-labelledby="protected-notice"
        className="my-8 space-y-4 rounded border border-parchment p-5"
      >
        <p id="protected-notice">{t("notice")}</p>
        <p className="flex flex-wrap gap-x-6 gap-y-3">
          <Link
            href={readPath}
            className="inline-flex min-h-11 items-center rounded bg-ink px-5 text-paper no-underline hover:opacity-90"
            data-testid="read-with-key"
          >
            {t("readWithKey")}
          </Link>
          <Link
            href={`/account/sign-up?next=${encodeURIComponent(`/${locale}${readPath}`)}`}
            className="inline-flex min-h-11 items-center underline"
          >
            {t("register")}
          </Link>
        </p>
        <p className="text-sm text-ink-muted">{t("chaptersHidden")}</p>
      </section>
    </article>
  );
}
