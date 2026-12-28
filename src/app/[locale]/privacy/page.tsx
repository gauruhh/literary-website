import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PolicyPage } from "@/features/legal/PolicyPage";
import { pageAlternates } from "@/lib/seo/metadata";

/** Linked from the footer; a draft, so never indexed and not in the sitemap until the owner approves and dates it. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Legal");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("privacyTitle"),
    alternates: pageAlternates(locale, "/privacy"),
    robots: { index: false, follow: true },
  };
}

export default async function Page() {
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return <PolicyPage name="privacy" locale={locale} />;
}
