import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FormPage } from "@/features/catalogue/FormPage";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Forms");
  return { title: t("writings.title"), description: t("writings.description") };
}

export default function Page() {
  return <FormPage form="writings" />;
}
