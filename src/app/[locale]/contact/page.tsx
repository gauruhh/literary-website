import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ContactView } from "@/features/contact/ContactView";
import { readContactEnv } from "@/lib/env";
import { pageAlternates } from "@/lib/seo/metadata";

/** Contact (/ne/contact, /en/contact), linked from the footer. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Contact");
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  return {
    title: t("title"),
    description: t("intro"),
    alternates: pageAlternates(locale, "/contact"),
  };
}

export default async function Page() {
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  // Only yes or no: the settings themselves never leave the server.
  return <ContactView locale={locale} available={readContactEnv() !== null} />;
}
