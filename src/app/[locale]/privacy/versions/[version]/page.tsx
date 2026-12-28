import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { PolicyPage } from "@/features/legal/PolicyPage";
import { policyState } from "@/features/legal/versions";
import { toLocaleDigits } from "@/lib/i18n/digits";

/** One published version, word for word as it was published. */
export const instant = false;

type Props = PageProps<"/[locale]/privacy/versions/[version]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: raw, version } = await params;
  const locale = raw === "en" ? "en" : "ne";
  const t = await getTranslations({ locale, namespace: "Legal" });
  return {
    title: `${t("privacyTitle")} · ${t("version", { number: toLocaleDigits(version, locale) })}`,
    robots: { index: false, follow: true },
  };
}

export default async function Page({ params }: Props) {
  const { locale, version: number } = await params;
  const version = (await policyState("privacy")).all.find((one) => one.version === number);
  if (!version) notFound();
  return <PolicyPage name="privacy" locale={locale === "en" ? "en" : "ne"} version={version} />;
}
