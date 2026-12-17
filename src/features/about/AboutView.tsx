import { useTranslations } from "next-intl";
import { SectionHead } from "@/components/literary/SectionHead";
import { Icon } from "@/components/ui/Icon";

/**
 * About (P7-5 Batch C, D8): clearly labelled placeholders only, until the owner writes the
 * text. No biography and no invented details. The page is noindex, out of the sitemap and not
 * linked from the footer; static, with no client JavaScript.
 */
export function AboutView() {
  const t = useTranslations("About");
  const sections = [
    { id: "about-author", heading: t("authorHeading"), placeholder: t("authorPlaceholder") },
    { id: "about-site", heading: t("siteHeading"), placeholder: t("sitePlaceholder") },
  ];
  return (
    <div className="page" data-testid="about">
      <header className="layout-reading form-heading">
        <Icon name="info" className="form-icon" />
        <h1>{t("title")}</h1>
        <p className="page-intro" data-testid="about-notice">
          {t("notice")}
        </p>
        <span aria-hidden="true" className="rule-accent" />
      </header>
      {sections.map((section) => (
        <section key={section.id} aria-labelledby={section.id} className="layout-reading">
          <SectionHead id={section.id}>{section.heading}</SectionHead>
          <p className="about-placeholder" data-testid="about-placeholder">
            {section.placeholder}
          </p>
        </section>
      ))}
    </div>
  );
}
