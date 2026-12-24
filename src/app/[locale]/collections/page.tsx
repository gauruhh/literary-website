import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ReturningHeader } from "@/components/layout/ReturningHeader";
import { CollectionsIndex } from "@/features/catalogue/CollectionsIndex";
import { ogLocale, pageAlternates } from "@/lib/seo/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CollectionsIndex");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("title"),
    description: t("intro"),
    alternates: pageAlternates(locale, "/collections"),
    openGraph: {
      type: "website",
      title: t("title"),
      description: t("intro"),
      locale: ogLocale(locale),
      url: `/${locale}/collections`,
    },
  };
}

export default async function Page() {
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return (
    <>
      <ReturningHeader />
      <CollectionsIndex locale={locale} />
    </>
  );
}
