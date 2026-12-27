import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { LegalNotice } from "@/features/legal/LegalNotice";
import { pageAlternates } from "@/lib/seo/metadata";

/** Linked from the footer; never indexed and not in the sitemap until its text exists (D8). */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Legal");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("privacyTitle"),
    alternates: pageAlternates(locale, "/privacy"),
    robots: { index: false, follow: true },
  };
}

export default function Page() {
  return <LegalNotice page="privacy" />;
}
