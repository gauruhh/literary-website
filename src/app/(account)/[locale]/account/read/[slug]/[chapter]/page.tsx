import { notFound, redirect } from "next/navigation";
import { ChapterView } from "@/features/reading/ChapterView";
import { getReadableChapter, isSlug } from "@/features/reading/queries";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

/*
 * A chapter of a protected work (Phase 5 C7), read per request with the reader's own session
 * (private, no-store, noindex: the account pages). Without access the chapter does not exist
 * for this reader (RLS), and they are sent to the work's key form.
 */
export default async function ProtectedChapterPage({
  params,
}: PageProps<"/[locale]/account/read/[slug]/[chapter]">) {
  const { locale: rawLocale, slug, chapter: chapterSlug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  if (!isSlug(slug) || !isSlug(chapterSlug) || !hasSupabaseEnv()) notFound();
  const path = `/${locale}/account/read/${slug}/${chapterSlug}`;
  if (!(await getViewer())) redirect(`/${locale}/account/sign-in?next=${encodeURIComponent(path)}`);
  const chapter = await getReadableChapter(slug, chapterSlug);
  if (!chapter) redirect(`/${locale}/account/read/${slug}`);
  return <ChapterView chapter={chapter} locale={locale} basePath="/account/read" perRequest />;
}
