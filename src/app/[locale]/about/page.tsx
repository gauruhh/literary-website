import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AboutView } from "@/features/about/AboutView";
import { pageAlternates } from "@/lib/seo/metadata";

/*
 * About (/ne/about, /en/about; P7-5 Batch C, D8): labelled placeholders until the owner provides
 * the text. Never indexed, not in the sitemap, not linked from the footer.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("About");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("title"),
    alternates: pageAlternates(locale, "/about"),
    robots: { index: false, follow: true },
  };
}

export default function Page() {
  return <AboutView />;
}
