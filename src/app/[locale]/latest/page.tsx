import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReturningHeader } from "@/components/layout/ReturningHeader";
import { LatestView } from "@/features/catalogue/LatestPage";
import { parseLatestFilter } from "@/features/catalogue/latest";
import { shareMetadata } from "@/features/share/queries";
import { pageAlternates } from "@/lib/seo/metadata";

/*
 * Recently published (/ne/latest, /en/latest; owner, P7-4 final acceptance). Rendered per
 * request from the cached catalogue (`instant = false`, like search: the filter is in the
 * address, so the list is in the HTML and the page works without JavaScript). The canonical
 * address is the unfiltered page, which is in the sitemap; filtered views are not indexed.
 */
export const instant = false;

type Props = PageProps<"/[locale]/latest">;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const filter = parseLatestFilter((await searchParams).show);
  const t = await getTranslations({ locale, namespace: "Latest" });
  return {
    title: t("title"),
    description: t("intro"),
    alternates: pageAlternates(locale, "/latest"),
    ...(filter === "all" ? {} : { robots: { index: false, follow: true } }),
    openGraph: await shareMetadata({
      locale,
      type: "website",
      title: t("title"),
      description: t("intro"),
      path: "/latest",
    }),
  };
}

export default async function LatestRoute({ params, searchParams }: Props) {
  const { locale: rawLocale } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  return (
    <>
      <ReturningHeader />
      <LatestView locale={locale} filter={parseLatestFilter((await searchParams).show)} />
    </>
  );
}
