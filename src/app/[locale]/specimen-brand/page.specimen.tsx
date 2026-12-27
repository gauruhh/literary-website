import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { NotFoundScreen } from "@/components/system/NotFoundScreen";
import { AboutView } from "@/features/about/AboutView";
import { CatalogueNotice } from "@/features/catalogue/CatalogueNotice";
import { ContactView } from "@/features/contact/ContactView";
import type { SocialAddresses } from "@/config/site";

/*
 * TEST PREVIEW of the owner's branding (2026-12-28): what cannot be seen on the real pages yet,
 * because the author's addresses elsewhere are not known, or because the state is hard to reach
 * (loading, an error, being offline). Like every `.specimen.tsx` file it exists only in builds
 * made with DESIGN_SPECIMENS=1 (next.config.ts); a normal build has no such page.
 */
export const metadata: Metadata = {
  title: "TEST PREVIEW",
  robots: { index: false, follow: false },
};

/** Made-up addresses on a domain reserved for examples; none of them is the author's. */
const TEST_ADDRESSES: SocialAddresses = {
  facebook: "https://example.org/test-facebook",
  x: "https://example.org/test-x",
  whatsapp: "https://example.org/test-whatsapp-channel",
  instagram: "https://example.org/test-instagram",
};

function BothThemes({ name, children }: { name: string; children: () => ReactNode }) {
  return (
    <section aria-label={name} className="brand-specimen" data-specimen={name}>
      <h2>{name}</h2>
      <div className="brand-specimen-pair">
        {(["light", "dark"] as const).map((theme) => (
          <div key={theme} data-theme={theme} className="brand-specimen-pane">
            {children()}
          </div>
        ))}
      </div>
    </section>
  );
}

export default async function BrandSpecimen() {
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  const t = await getTranslations("Error");
  const failure = (offline: boolean) => (
    <div className="layout-reading system-screen brand-screen">
      <h3 className="loading-words">{offline ? t("offlineTitle") : t("title")}</h3>
      <p className="system-text">{offline ? t("offlineBody") : t("body")}</p>
      <p className="system-actions">
        <button type="button" className="button">
          {offline ? t("offlineRetry") : t("retry")}
        </button>
        <a href={`/${locale}`} className="text-link">
          {t("home")}
        </a>
      </p>
    </div>
  );
  return (
    <div className="brand-specimens">
      <style>{`
        .brand-specimens{padding:1.5rem var(--gutter);display:grid;gap:2.5rem}
        .brand-specimen>h2{font-family:var(--font-sans);font-size:1rem;margin-block-end:.75rem}
        .brand-specimen-pair{display:grid;gap:1rem}
        @media(min-width:80rem){.brand-specimen-pair{grid-template-columns:1fr 1fr}.brand-specimen[data-specimen="Footer"] .brand-specimen-pair{grid-template-columns:1fr}}
        .brand-specimen-pane{border:1px solid var(--rule);background:var(--paper);color:var(--ink);min-inline-size:0}
        .brand-specimen-pane .site-footer{margin-block-start:0}
        .brand-specimen-pane .catalogue-loading{min-block-size:0}
      `}</style>
      <p className="access-notice" role="note">
        TEST PREVIEW. The four icons lead to made-up test addresses on example.org. They are not the
        author&apos;s pages. This page is not part of the real site.
      </p>
      <BothThemes name="Footer">{() => <SiteFooter social={TEST_ADDRESSES} />}</BothThemes>
      <BothThemes name="About">{() => <AboutView social={TEST_ADDRESSES} />}</BothThemes>
      <BothThemes name="Loading">{() => <CatalogueNotice state="loading" />}</BothThemes>
      <BothThemes name="Missing page">{() => <NotFoundScreen />}</BothThemes>
      <BothThemes name="Error">{() => failure(false)}</BothThemes>
      <BothThemes name="Offline">{() => failure(true)}</BothThemes>
      <BothThemes name="Contact, once sending is set up">
        {() => <ContactView locale={locale} available />}
      </BothThemes>
    </div>
  );
}
