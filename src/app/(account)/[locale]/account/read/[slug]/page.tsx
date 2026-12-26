import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Leave } from "@/components/system/Leave";
import { AccessNotice } from "@/features/access/AccessNotice";
import { LockedWork } from "@/features/access/LockedWork";
import { catalogueEntry } from "@/features/access/reader-queries";
import {
  getCollectionNeighbours,
  getReadableWork,
  isSlug,
  loadReadableWorkMedia,
} from "@/features/reading/queries";
import { WorkView } from "@/features/reading/WorkView";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

/*
 * Reading a protected work (Phase 5 C7). Under the account pages, so the proxy gives it a
 * per-request nonce CSP, `private, no-store` and `noindex` (ADR-013). Everything is read with
 * the reader's own session, per request, and never cached: the database decides (RLS and
 * can_read_work) whether the text, chapters, PDF, comments and totals exist for this reader.
 * Without access the reader is asked for the work's key; a visitor is sent to sign in.
 *
 * P7-6 B, in the address: `welcome` (the email was just confirmed) and `unlocked` (the key was
 * just accepted). Neither grants anything.
 */
type Props = PageProps<"/[locale]/account/read/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  // The title comes from the catalogue entry only; the page itself is never indexed.
  const listing = isSlug(slug) && hasSupabaseEnv() ? await catalogueEntry(slug) : null;
  return listing?.title ? { title: listing.title } : {};
}

export default async function ProtectedWorkPage({ params, searchParams }: Props) {
  const { locale: rawLocale, slug } = await params;
  const locale = rawLocale === "en" ? "en" : "ne";
  if (!isSlug(slug) || !hasSupabaseEnv()) notFound();
  const readingPath = `/${locale}/account/read/${slug}`;
  const viewer = await getViewer();
  if (!viewer)
    return <Leave to={`/${locale}/account/sign-in?next=${encodeURIComponent(readingPath)}`} />;

  const listing = await catalogueEntry(slug);
  if (!listing || !listing.title || !listing.published_at) notFound();
  // A public work is read on its public page.
  if (listing.access_level === "public") return <Leave to={`/${locale}/works/${slug}`} />;

  const query = await searchParams;
  const t = await getTranslations({ locale, namespace: "Protected" });
  const account = await getTranslations({ locale, namespace: "Account" });
  const welcome =
    query.welcome === "1" ? <AccessNotice kind="welcome">{account("welcome")}</AccessNotice> : null;

  const work = await getReadableWork(slug);
  if (!work) return <LockedWork locale={locale} slug={slug} listing={listing} notice={welcome} />;

  const collections = await getCollectionNeighbours(work.id).catch(() => []);
  const media = await loadReadableWorkMedia(work.id);
  return (
    <>
      {query.unlocked === "1" ? (
        <AccessNotice kind="unlocked">{t("unlocked")}</AccessNotice>
      ) : (
        welcome
      )}
      <WorkView
        work={work}
        media={media}
        collections={collections}
        locale={locale}
        basePath="/account/read"
        perRequest
      />
    </>
  );
}
