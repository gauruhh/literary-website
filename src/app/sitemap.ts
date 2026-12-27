import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { loadCatalogue } from "@/features/catalogue/queries";

/**
 * sitemap.xml (Phase 4 R5): the home, Recently published, form and Collections & Series (D9) pages, About and Contact, and every published work and collection,
 * each in both languages with hreflang alternates. Read as `anon` through the cached catalogue,
 * so only public addresses can appear; if it cannot be read, the static pages are still listed.
 */
const FORMS = [
  "",
  "/latest",
  "/poetry",
  "/stories",
  "/writings",
  "/manga",
  "/collections",
  "/about",
  "/contact",
];

function entry(path: string, lastModified?: string): MetadataRoute.Sitemap[number] {
  const at = (locale: string) => new URL(`/${locale}${path}`, siteConfig.url).toString();
  return {
    url: at("ne"),
    ...(lastModified ? { lastModified } : {}),
    alternates: { languages: { ne: at("ne"), en: at("en") } },
  };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const catalogue = await loadCatalogue();
  return [
    ...FORMS.map((path) => entry(path)),
    ...(catalogue?.works ?? []).map((work) => entry(`/works/${work.slug}`, work.publishedOn)),
    ...(catalogue?.collections ?? []).map((collection) => entry(`/collections/${collection.slug}`)),
  ];
}
