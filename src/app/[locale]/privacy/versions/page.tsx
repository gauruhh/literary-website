import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PolicyVersions } from "@/features/legal/PolicyVersions";
import { pageAlternates } from "@/lib/seo/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Legal");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("versionsOf", { name: t("privacyTitle") }),
    alternates: pageAlternates(locale, "/privacy/versions"),
    robots: { index: false, follow: true },
  };
}

export default async function Page() {
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return <PolicyVersions name="privacy" locale={locale} />;
}
