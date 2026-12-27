import { useTranslations } from "next-intl";

/**
 * The privacy policy and the terms of use (D8). Their wording is legal text that only the owner
 * can supply, so until then each page says exactly that and nothing else.
 */
export function LegalNotice({ page }: { page: "privacy" | "terms" }) {
  const t = useTranslations("Legal");
  return (
    <section className="layout-reading legal" aria-labelledby="legal-title" data-testid="legal">
      <h1 id="legal-title">{t(`${page}Title`)}</h1>
      <p className="legal-notice">{t(`${page}Notice`)}</p>
    </section>
  );
}
