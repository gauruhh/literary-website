import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Leave } from "@/components/system/Leave";
import { AccessNotice } from "@/features/access/AccessNotice";
import { LockedWork } from "@/features/access/LockedWork";
import { catalogueEntry } from "@/features/access/reader-queries";
import { ChapterView } from "@/features/reading/ChapterView";
import { getReadableChapter, getReadableWork, isSlug } from "@/features/reading/queries";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

/*
 * A chapter of a protected work (Phase 5 C7), read per request with the reader's own session
 * (private, no-store, noindex: the account pages). Without access the chapter does not exist
 * for this reader (RLS): the key form is shown here, at the chapter's own address, and opens the
 * chapter once the key is accepted. A chapter that does not exist gives exactly the same answer.
 */
type Props = PageProps<"/[locale]/account/read/[slug]/[chapter]">;

/** The work's public catalogue title; never the title of a protected chapter. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const listing = isSlug(slug) && hasSupabaseEnv() ? await catalogueEntry(slug) : null;
  return listing?.title ? { title: listing.title } : {};
}

export default async function ProtectedChapterPage({ params, searchParams }: Props) {
  const { locale: rawLocale, slug, chapter: chapterSlug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  if (!isSlug(slug) || !isSlug(chapterSlug) || !hasSupabaseEnv()) notFound();
  const path = `/${locale}/account/read/${slug}/${chapterSlug}`;
  if (!(await getViewer()))
    return <Leave to={`/${locale}/account/sign-in?next=${encodeURIComponent(path)}`} />;
  const query = await searchParams;
  const t = await getTranslations({ locale, namespace: "Protected" });
  const account = await getTranslations({ locale, namespace: "Account" });
  const welcome =
    query.welcome === "1" ? <AccessNotice kind="welcome">{account("welcome")}</AccessNotice> : null;
  const chapter = await getReadableChapter(slug, chapterSlug);
  if (!chapter) {
    const listing = await catalogueEntry(slug);
    if (!listing || !listing.title || !listing.published_at) notFound();
    // Public now, or open to this reader but without such a chapter: the work itself.
    if (listing.access_level === "public") return <Leave to={`/${locale}/works/${slug}`} />;
    if (await getReadableWork(slug)) return <Leave to={`/${locale}/account/read/${slug}`} />;
    return (
      <LockedWork
        locale={locale}
        slug={slug}
        chapter={chapterSlug}
        listing={listing}
        notice={welcome}
      />
    );
  }
  return (
    <>
      {query.unlocked === "1" ? (
        <AccessNotice kind="unlocked">{t("unlocked")}</AccessNotice>
      ) : (
        welcome
      )}
      <ChapterView chapter={chapter} locale={locale} basePath="/account/read" perRequest />
    </>
  );
}
