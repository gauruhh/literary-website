import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { ContactView } from "@/features/contact/ContactView";
import { contactReader } from "@/features/contact/reader";
import { readContactEnv } from "@/lib/env";

/** Contact (/ne/contact, /en/contact), linked from the footer; the form is for signed-in readers. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Contact");
  return { title: t("title"), description: t("intro") };
}

export default async function ContactPage({ params }: PageProps<"/[locale]/contact">) {
  const locale = (await params).locale === "en" ? "en" : "ne";
  const reader = await contactReader();
  if (reader?.age) return <Leave to={`/${locale}/account/terms`} />;
  // Only yes or no: the settings themselves never leave the server.
  return <ContactView locale={locale} reader={reader} available={readContactEnv() !== null} />;
}
