import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReturningHeader } from "@/components/layout/ReturningHeader";
import { z } from "zod";
import { parseFilters } from "@/features/search/filters";
import { SearchView } from "@/features/search/SearchPage";
import { pageAlternates } from "@/lib/seo/metadata";

/*
 * FR-22 basic search (/ne/search, /en/search), with the D10 filters (P7-4). Rendered per
 * request from the cached search index (`instant = false`: a blocking route, so the results
 * are in the HTML in order and the page works without JavaScript). An old `lang` parameter is
 * ignored (P7-5 E3). Never indexed; its links
 * are followed. The canonical address is the page without a query or filters, and search
 * pages are not in the sitemap.
 */
export const instant = false;

type Props = PageProps<"/[locale]/search">;

/** `?q=`: one string (the first, if repeated); anything else reads as no query. */
const querySchema = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) => (Array.isArray(value) ? (value[0] ?? "") : (value ?? "")));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const t = await getTranslations({ locale, namespace: "Search" });
  return {
    title: t("title"),
    robots: { index: false, follow: true },
    alternates: pageAlternates(locale, "/search"),
  };
}

export default async function SearchRoute({ params, searchParams }: Props) {
  const { locale: rawLocale } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  const search = await searchParams;
  const parsed = querySchema.safeParse(search.q);
  return (
    <>
      <ReturningHeader />
      <SearchView
        locale={locale}
        query={parsed.success ? parsed.data : ""}
        filters={parseFilters({ show: search.show })}
      />
    </>
  );
}
