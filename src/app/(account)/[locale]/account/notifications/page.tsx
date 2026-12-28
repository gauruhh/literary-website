import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { myAppeals, myDecisions } from "@/features/decisions/data";
import { DECISION_CLOCK, holds } from "@/features/decisions/decision";
import { describe, myNotifications, PAGE } from "@/features/notifications/data";
import { MarkButton } from "@/features/notifications/MarkButton";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { Link } from "@/i18n/navigation";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import { momentIn } from "@/lib/i18n/moment";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("notificationsTitle") };
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Notifications (owner, 2026-12-28): replies, decisions on the account, policy changes, answers to
 * requests, from the last 90 days. A restriction that applies and an appeal without an answer stand
 * above them for as long as they last.
 */
export default async function NotificationsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account/notifications">) {
  const locale = (await params).locale === "en" ? "en" : "ne";
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const { before } = await searchParams;
  const from = typeof before === "string" && UUID.test(before) ? before : undefined;
  const [rows, decisions, appeals] = await Promise.all([
    myNotifications(reader.supabase, from),
    myDecisions(reader.supabase),
    myAppeals(reader.supabase),
  ]);
  const t = await getTranslations("Notifications");
  const words = {
    own: t,
    decision: await getTranslations("Decision"),
    legal: await getTranslations("Legal"),
    support: await getTranslations("Support"),
  };
  const now = new Date();
  const open = decisions.filter((decision) => {
    const appeal = appeals.get(decision.id);
    return holds(decision, now) || (appeal !== undefined && appeal.outcome === null);
  });
  const shown = (rows ?? []).slice(0, PAGE);
  const mark = { locale, failed: t("failed"), connection: await connectionLabels() };

  return (
    <AccountShell locale={locale} reader={reader} section="notificationsTitle">
      {open.length > 0 && !from ? (
        <section className="account-part" aria-labelledby="open-cases" data-testid="open-cases">
          <h2 id="open-cases">{t("current")}</h2>
          <ul className="notices">
            {open.map((decision) => {
              const end = decision.endsAt
                ? momentIn(decision.endsAt, DECISION_CLOCK, locale)
                : null;
              const waiting = appeals.get(decision.id)?.outcome === null;
              return (
                <li key={decision.id}>
                  <Link href={`/account/notices/${decision.id}`} className="scarlet-link">
                    {words.decision(`title.${decision.level}`)}
                  </Link>
                  <p className="notice-more">
                    {holds(decision, now)
                      ? end
                        ? words.decision("until", { date: end.longDate, time: end.time })
                        : words.decision("noEnd")
                      : null}{" "}
                    {waiting ? t("appealWaiting") : null}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      {rows === null ? (
        <p role="status" data-testid="notifications-unavailable">
          {t("unavailable")}
        </p>
      ) : shown.length === 0 ? (
        <p className="empty-state" data-testid="notifications-empty">
          {t(from ? "noOlder" : "empty")}
        </p>
      ) : (
        <>
          {shown.some((row) => row.unread) ? (
            <MarkButton {...mark} label={t("readAll")} />
          ) : (
            <p className="notice-more">{t("allRead")}</p>
          )}
          <ul className="notices" data-testid="notifications">
            {shown.map((row) => {
              const notice = describe(row, locale, words);
              if (!notice) return null;
              const text = <span>{notice.text}</span>;
              return (
                <li key={row.id} data-unread={row.unread ? "" : undefined}>
                  <p className="notice-text">
                    {row.unread ? (
                      <>
                        <span className="unread-dot" aria-hidden="true" />
                        <span className="sr-only">{t("unread")}: </span>
                      </>
                    ) : null}
                    {notice.href ? (
                      <Link href={notice.href} prefetch={false} className="scarlet-link">
                        {text}
                      </Link>
                    ) : (
                      text
                    )}
                  </p>
                  {notice.more ? <p className="notice-more">{notice.more}</p> : null}
                  <div className="notice-foot">
                    <time dateTime={row.created_at}>
                      {momentIn(row.created_at, "Asia/Kathmandu", locale).longDate}
                    </time>
                    <MarkButton
                      {...mark}
                      id={row.id}
                      read={row.unread}
                      label={t(row.unread ? "markRead" : "markUnread")}
                      about={notice.text}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          {rows.length > PAGE ? (
            <p>
              <Link
                href={`/account/notifications?before=${shown.at(-1)!.id}`}
                className="scarlet-link"
                data-testid="older"
              >
                {t("older")}
              </Link>
            </p>
          ) : null}
        </>
      )}
      {from ? (
        <p>
          <Link href="/account/notifications" className="scarlet-link">
            {t("newest")}
          </Link>
        </p>
      ) : null}
      <p className="field-hint notices-foot">
        {t("kept")}{" "}
        <Link href="/account/preferences#reply-emails" className="underline">
          {t("toPreferences")}
        </Link>
      </p>
    </AccountShell>
  );
}
