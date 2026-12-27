import { useTranslations } from "next-intl";
import { Logo } from "@/components/layout/Logo";
import { SocialLinks } from "@/components/layout/SocialLinks";
import { siteConfig, type SocialAddresses } from "@/config/site";

/**
 * About (the owner's branding package, 2026-12-28): the signature, the name and the author's own
 * sentence; nothing invented. The author's pages elsewhere close the page, and the footer leaves
 * its own row out here (chrome.css), so they appear once. Static, with no client JavaScript.
 */
export function AboutView({ social }: { social?: SocialAddresses }) {
  const t = useTranslations("About");
  return (
    <section className="layout-reading about" aria-labelledby="about-name" data-testid="about">
      <Logo name="signature" className="about-signature" />
      <h1 id="about-name" className="about-name" lang="en">
        {siteConfig.author}
      </h1>
      <p className="about-words">{t("words")}</p>
      <SocialLinks {...(social ? { addresses: social } : {})} />
    </section>
  );
}
