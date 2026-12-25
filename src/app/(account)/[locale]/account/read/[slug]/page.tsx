import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { AccessNotice } from "@/features/access/AccessNotice";
import { KeyForm } from "@/features/access/KeyForm";
import { accessEnded, catalogueEntry } from "@/features/access/reader-queries";
import {
  getCollectionNeighbours,
  getReadableWork,
  isSlug,
  loadReadableWorkMedia,
} from "@/features/reading/queries";
import { ReadingHeader } from "@/features/reading/ReadingHeader";
import { WorkView } from "@/features/reading/WorkView";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

/*
 * Reading a protected work (Phase 5 C7). Under the account pages, so the proxy gives it a
 * per-request nonce CSP, `private, no-store` and `noindex` (ADR-013). Everything is read with
 * the reader's own session, per request, and never cached: the database decides (RLS and
 * can_read_work) whether the text, chapters, PDF, comments and totals exist for this reader.
 * Without access the reader is asked for the work's key; a visitor is sent to sign in.
 *
 * P7-6 B, in the address: `chapter` (the chapter to open once unlocked: any well-formed slug,
 * whether or not it exists), `welcome` (the email was just confirmed) and `unlocked` (the key was
 * just accepted). None of them grants anything.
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
  if (!viewer) redirect(`/${locale}/account/sign-in?next=${encodeURIComponent(readingPath)}`);

  const listing = await catalogueEntry(slug);
  if (!listing || !listing.title || !listing.published_at) notFound();
  // A public work is read on its public page.
  if (listing.access_level === "public") redirect(`/${locale}/works/${slug}`);

  const query = await searchParams;
  const t = await getTranslations({ locale, namespace: "Protected" });
  const account = await getTranslations({ locale, namespace: "Account" });
  const welcome =
    query.welcome === "1" ? <AccessNotice kind="welcome">{account("welcome")}</AccessNotice> : null;

  const work = await getReadableWork(slug);
  if (!work) {
    const chapter =
      typeof query.chapter === "string" && isSlug(query.chapter) ? query.chapter : undefined;
    // Unique per work: a page left behind stays in the document, hidden, for the way back.
    const titleId = `key-title-${listing.id}`;
    // Only this reader's own earlier access, and never why it ended (owner, 2026-12-25).
    const ended = !viewer.isAdmin && (await accessEnded(listing.id));
    return (
      <article className="layout-reading pb-12" data-testid="protected-locked">
        {welcome}
        <ReadingHeader
          locale={locale}
          kind={listing.kind}
          lang={listing.lang}
          title={listing.title}
          subtitle={listing.subtitle ?? null}
          publishedAt={listing.published_at}
        />
        <section className="access-box access-box-key" aria-labelledby={titleId}>
          <h2 id={titleId} className="access-box-title">
            <Icon name="lock" className="access-box-icon" />
            {t("keyTitle")}
          </h2>
          {ended ? (
            <p className="access-ended" data-testid="access-ended">
              {t("accessEnded")}
            </p>
          ) : (
            <p className="access-box-text">{t("notice")}</p>
          )}
          <KeyForm
            locale={locale}
            workId={listing.id}
            slug={slug}
            chapter={chapter}
            labelledBy={titleId}
            labels={{
              label: t("keyLabel"),
              help: t("keyHelp"),
              show: t("showKey"),
              hide: t("hideKey"),
              unlock: t("unlock"),
              unlocking: t("unlocking"),
              messages: {
                invalid: t("invalid"),
                tooMany: t("tooMany"),
                unavailable: t("unavailable"),
                failed: t("failed"),
                confirmEmail: t("confirmEmail"),
              },
              connection: await connectionLabels(),
            }}
          />
        </section>
        <p className="access-more">
          <Link href={`/works/${slug}`} className="text-link">
            <Icon name="info" className="site-icon" />
            {t("about")}
          </Link>
        </p>
      </article>
    );
  }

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
