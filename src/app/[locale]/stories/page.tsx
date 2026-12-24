import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { pageAlternates } from "@/lib/seo/metadata";
import { ReturningHeader } from "@/components/layout/ReturningHeader";
import { FormPage } from "@/features/catalogue/FormPage";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Forms");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("stories.title"),
    description: t("stories.description"),
    alternates: pageAlternates(locale, "/stories"),
  };
}

export default function Page() {
  return (
    <>
      <ReturningHeader />
      <FormPage form="stories" />
    </>
  );
}
