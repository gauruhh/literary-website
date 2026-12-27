import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AboutView } from "@/features/about/AboutView";
import { pageAlternates } from "@/lib/seo/metadata";

/** About (/ne/about, /en/about), linked from the footer. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("About");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("title"),
    alternates: pageAlternates(locale, "/about"),
  };
}

export default function Page() {
  return <AboutView />;
}
