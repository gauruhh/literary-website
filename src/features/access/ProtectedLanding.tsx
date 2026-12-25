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
import { withReturn } from "@/features/reader-auth/schema";

/** The approved specimens' closed book with a lock (decorative). */
function LockedArt() {
  return (
    <svg className="access-box-art" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d="M12 14h30v38H12zM42 14l6 4v38l-6-4M18 22h18M18 28h14" />
      <path className="access-box-lock" d="M36 38h16v13H36zM39 38v-4a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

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
  const beside = media.cover.length > 0;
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
      <div className={beside ? "work-landing" : undefined}>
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
        <WorkCover cover={media.cover} locale={locale} landing />
        <div className="work-landing-body">
          {listing.excerpt ? (
            <p
              className="work-description"
              lang={textLang(listing.lang)}
              data-testid="work-description"
            >
              {listing.excerpt}
            </p>
          ) : null}
        </div>
      </div>
      <section aria-labelledby="protected-notice" className="access-box">
        <LockedArt />
        <h2 id="protected-notice" className="access-box-title">
          {t("landingTitle")}
        </h2>
        <p className="access-box-text">{t("landingText")}</p>
        <Link href={readPath} className="button" data-testid="read-with-key">
          {t("readWithKey")}
        </Link>
        <p className="access-box-text">
          {t("newHere")}{" "}
          <Link
            href={withReturn("/account/sign-up", `/${locale}${readPath}`)}
            className="underline"
          >
            {t("register")}
          </Link>
        </p>
        <p className="key-help">{t("chaptersHidden")}</p>
      </section>
    </article>
  );
}
