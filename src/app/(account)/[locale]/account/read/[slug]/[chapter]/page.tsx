import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { AccessNotice } from "@/features/access/AccessNotice";
import { ChapterView } from "@/features/reading/ChapterView";
import { getReadableChapter, isSlug } from "@/features/reading/queries";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

/*
 * A chapter of a protected work (Phase 5 C7), read per request with the reader's own session
 * (private, no-store, noindex: the account pages). Without access the chapter does not exist
 * for this reader (RLS), and they are sent to the work's key form, which brings them back here
 * once unlocked. A chapter that does not exist gives exactly the same answer.
 */
export default async function ProtectedChapterPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account/read/[slug]/[chapter]">) {
  const { locale: rawLocale, slug, chapter: chapterSlug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  if (!isSlug(slug) || !isSlug(chapterSlug) || !hasSupabaseEnv()) notFound();
  const path = `/${locale}/account/read/${slug}/${chapterSlug}`;
  if (!(await getViewer())) redirect(`/${locale}/account/sign-in?next=${encodeURIComponent(path)}`);
  const chapter = await getReadableChapter(slug, chapterSlug);
  const query = await searchParams;
  if (!chapter) {
    const welcome = query.welcome === "1" ? "&welcome=1" : "";
    redirect(`/${locale}/account/read/${slug}?chapter=${chapterSlug}${welcome}`);
  }
  const said =
    query.unlocked === "1"
      ? (await getTranslations({ locale, namespace: "Protected" }))("unlocked")
      : query.welcome === "1"
        ? (await getTranslations({ locale, namespace: "Account" }))("welcome")
        : null;
  return (
    <>
      {said ? (
        <AccessNotice kind={query.unlocked === "1" ? "unlocked" : "welcome"}>{said}</AccessNotice>
      ) : null}
      <ChapterView chapter={chapter} locale={locale} basePath="/account/read" perRequest />
    </>
  );
}
