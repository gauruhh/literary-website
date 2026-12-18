import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { pageAlternates } from "@/lib/seo/metadata";
import { ReturningHeader } from "@/components/layout/ReturningHeader";
import { FormPage } from "@/features/catalogue/FormPage";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Forms");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("writings.title"),
    description: t("writings.description"),
    alternates: pageAlternates(locale, "/writings"),
  };
}

export default function Page() {
  return (
    <>
      <ReturningHeader />
      <FormPage form="writings" />
    </>
  );
}
