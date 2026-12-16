import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import type { ReadingLang, TranslationPartner } from "@/features/reading/queries";
import { textLang } from "@/features/reading/WorkText";

/**
 * FR-19: links between a work and its listed translations (owner decisions T1 to T4). Plain
 * server-rendered links, no client code; each title carries its own language. A translation
 * names its original ("Translated from …"); every other partner is "Also in …". Drafts,
 * unpublished works and works in Trash are never listed (the catalogue does not return them).
 * P7-5: inside the title opening, marked with the globe and set apart from the site's own
 * language switch: these lead to another work (the author's translation), not to the same
 * page in another interface language.
 */
export async function TranslationLinks({
  partners,
  locale,
  basePath = "/works",
}: {
  partners: TranslationPartner[];
  locale: "ne" | "en";
  basePath?: "/works";
}) {
  if (partners.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "Reading" });
  const langName = (lang: ReadingLang) =>
    lang === "en" ? t("langEn") : lang === "ne" ? t("langNe") : t("langMixed");
  return (
    <nav
      aria-label={t("translations")}
      data-testid="translation-links"
      className="translation-links"
    >
      <Icon name="globe" className="site-icon" />
      <ul>
        {partners.map((partner) => (
          <li key={partner.id}>
            <span className="translation-prefix">
              {partner.original
                ? t("translatedFrom", { lang: langName(partner.lang) })
                : t("alsoIn", { lang: langName(partner.lang) })}
            </span>{" "}
            <Link href={`${basePath}/${partner.slug}`} className="translation-title">
              <span lang={textLang(partner.lang)}>{partner.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
