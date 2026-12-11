import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { KeyForm } from "@/features/access/KeyForm";
import {
  getCollectionNeighbours,
  getReadableWork,
  isSlug,
  loadReadableWorkMedia,
} from "@/features/reading/queries";
import { ReadingHeader } from "@/features/reading/ReadingHeader";
import { WorkView } from "@/features/reading/WorkView";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Reading a protected work (Phase 5 C7). Under the account pages, so the proxy gives it a
 * per-request nonce CSP, `private, no-store` and `noindex` (ADR-013). Everything is read with
 * the reader's own session, per request, and never cached: the database decides (RLS and
 * can_read_work) whether the text, chapters, PDF, comments and totals exist for this reader.
 * Without access the reader is asked for the work's key; a visitor is sent to sign in.
 */
type Props = PageProps<"/[locale]/account/read/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  // The title comes from the catalogue entry only; the page itself is never indexed.
  const listing = isSlug(slug) && hasSupabaseEnv() ? await catalogueEntry(slug) : null;
  return listing?.title ? { title: listing.title } : {};
}

async function catalogueEntry(slug: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("catalogue_works", { p_slugs: [slug] });
  if (error) throw new Error("Could not load the work's catalogue entry");
  return data[0] ?? null;
}

export default async function ProtectedWorkPage({ params }: Props) {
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

  const work = await getReadableWork(slug);
  if (!work) {
    const t = await getTranslations({ locale, namespace: "Protected" });
    return (
      <article className="space-y-8" data-testid="protected-locked">
        <ReadingHeader
          locale={locale}
          kind={listing.kind}
          lang={listing.lang}
          title={listing.title}
          subtitle={listing.subtitle ?? null}
          publishedAt={listing.published_at}
        />
        <p>{t("notice")}</p>
        <KeyForm
          locale={locale}
          workId={listing.id}
          slug={slug}
          labels={{
            title: t("keyTitle"),
            label: t("keyLabel"),
            help: t("keyHelp"),
            unlock: t("unlock"),
            unlocking: t("unlocking"),
            messages: {
              invalid: t("invalid"),
              tooMany: t("tooMany"),
              unavailable: t("unavailable"),
              failed: t("failed"),
              confirmEmail: t("confirmEmail"),
            },
          }}
        />
        <p>
          <Link href={`/works/${slug}`} className="inline-flex min-h-6 items-center underline">
            {t("about")}
          </Link>
        </p>
      </article>
    );
  }

  const collections = await getCollectionNeighbours(work.id).catch(() => []);
  const media = await loadReadableWorkMedia(work.id);
  return (
    <WorkView
      work={work}
      media={media}
      collections={collections}
      locale={locale}
      basePath="/account/read"
      perRequest
    />
  );
}
