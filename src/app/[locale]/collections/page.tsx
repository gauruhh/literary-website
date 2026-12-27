import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ReturningHeader } from "@/components/layout/ReturningHeader";
import { CollectionsIndex } from "@/features/catalogue/CollectionsIndex";
import { shareMetadata } from "@/features/share/queries";
import { pageAlternates } from "@/lib/seo/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CollectionsIndex");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("tab"),
    description: t("intro"),
    alternates: pageAlternates(locale, "/collections"),
    openGraph: await shareMetadata({
      locale,
      type: "website",
      title: t("title"),
      description: t("intro"),
      path: "/collections",
    }),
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
