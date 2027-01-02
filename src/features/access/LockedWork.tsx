import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { ReadingHeader } from "@/features/reading/ReadingHeader";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { getViewer } from "@/lib/auth/session";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import { KeyForm } from "./KeyForm";
import { accessEnded, type catalogueEntry } from "./reader-queries";

/**
 * A protected work this signed-in reader cannot open yet: its catalogue entry and the key form.
 * Shown at the address they asked for, the work's or a chapter's (`chapter`: any well-formed
 * slug, whether or not it exists; the answer is the same). It is not a redirect to another page:
 * the router keeps such a redirect with the hidden page and follows it again once the key has
 * been accepted (found by the protected journeys, 2026-12-26).
 */
export async function LockedWork({
  locale,
  slug,
  chapter,
  listing,
  notice,
}: {
  locale: AppLocale;
  slug: string;
  chapter?: string;
  listing: NonNullable<Awaited<ReturnType<typeof catalogueEntry>>>;
  notice: ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "Protected" });
  const viewer = await getViewer();
  // Unique per address: a page left behind stays in the document, hidden, for the way back.
  const titleId = `key-title-${chapter ? `${chapter}-` : ""}${listing.id}`;
  // Only this reader's own earlier access, and never why it ended (owner, 2026-12-25).
  const ended = viewer !== null && !viewer.isAdmin && (await accessEnded(listing.id));
  return (
    <article className="layout-reading pb-12" data-testid="protected-locked">
      {notice}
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
              suspended: t("suspended"),
              terms: t("terms"),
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
