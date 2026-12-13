import type { Metadata } from "next";

/*
 * Search and sharing metadata (Phase 4 R5). Pure helpers, unit-tested. The site stays out of
 * search engines during the preview (robots noindex, X-Robots-Tag); indexing is switched on at
 * launch (OI-13, Phase 7). Descriptions are the author's own excerpt or subtitle, never text
 * the site writes or shortens.
 */

export type Locale = "ne" | "en";

/** Canonical address of this page in its locale, and the same page in each language. */
export function pageAlternates(locale: Locale, path: string): NonNullable<Metadata["alternates"]> {
  const tail = path === "/" ? "" : path;
  return {
    canonical: `/${locale}${tail}`,
    languages: { ne: `/ne${tail}`, en: `/en${tail}`, "x-default": `/ne${tail}` },
  };
}

export const ogLocale = (locale: Locale) => (locale === "ne" ? "ne_NP" : "en_US");

/** schema.org type for each form of work. */
export function schemaType(kind: string): string {
  switch (kind) {
    case "story":
      return "ShortStory";
    case "essay":
      return "Article";
    case "manga":
    case "illustrated":
      return "ComicStory";
    case "pdf":
      return "DigitalDocument";
    default:
      return "CreativeWork";
  }
}

/** The text's language for schema.org (a mixed-language work names both). */
export const inLanguage = (lang: string): string | string[] =>
  lang === "ne" || lang === "en" ? lang : ["ne", "en"];

/** U+2028 and U+2029: line breaks to JavaScript, invisible in JSON. */
const SEPARATORS = String.fromCharCode(0x2028, 0x2029);
const UNSAFE = new RegExp(`[<>&${SEPARATORS}]`, "g");

/**
 * JSON-LD for a <script type="application/ld+json"> element. Every character that could end
 * the element or start markup is written as a JSON escape (backslash, u, four hex digits), so a
 * title can never break out of the script.
 */
export function serializeJsonLd(value: Record<string, unknown>): string {
  return JSON.stringify(value).replace(
    UNSAFE,
    (char) => `${String.fromCharCode(92)}u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/**
 * FR-19 (owner decision T3): schema.org translation links between LISTED works. An original
 * lists its translations (`workTranslation`); a translation names its original
 * (`translationOfWork`). `hreflang` is not used for these: it stays reserved for the
 * interface languages of the same page.
 */
export function translationLd(
  selfIsOriginal: boolean,
  partners: { slug: string; kind: string; lang: string; title: string; original: boolean }[],
  url: (slug: string) => string,
): Record<string, unknown> {
  const item = (partner: (typeof partners)[number]) => ({
    "@type": schemaType(partner.kind),
    name: partner.title,
    inLanguage: inLanguage(partner.lang),
    url: url(partner.slug),
  });
  if (selfIsOriginal) {
    const translations = partners.filter((partner) => !partner.original);
    return translations.length > 0 ? { workTranslation: translations.map(item) } : {};
  }
  const original = partners.find((partner) => partner.original);
  return original ? { translationOfWork: item(original) } : {};
}
