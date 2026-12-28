import { useLocale, useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { momentIn } from "@/lib/i18n/moment";
import { daysOf, type AccountDecision } from "./decision";

/**
 * What a reader is told about a decision on their own account (the owner's design 07, 2026-12-28):
 * the reason, what still works, until when, the rules, and the way to a review.
 *
 * NOT CONNECTED: the site cannot warn, pause, restrict or suspend anyone yet. There is no table, no
 * rule and no check for it (docs/plans/account-decisions-proposal.md). Until then this is shown
 * with made-up examples in the test preview only. Whoever connects it must read the decision with
 * the reader's own session, so nobody else can ever see it, and show it only while `holds` says so.
 */
/** The author's own clock: a decision ends at one moment for everybody. */
const CLOCK = "Australia/Sydney";

const ICONS: Record<AccountDecision["kind"], IconName> = {
  warning: "alert",
  commentsPaused: "clock",
  restricted: "lock",
  suspended: "prohibited",
};

export function AccountNotice({ decision }: { decision: AccountDecision }) {
  const locale = useLocale();
  const t = useTranslations("Decision");
  const { kind, reason } = decision;
  const made = momentIn(decision.decidedAt, CLOCK, locale);
  const end = decision.until ? momentIn(decision.until, CLOCK, locale) : null;
  return (
    <section
      className="focused decision"
      aria-labelledby="decision-title"
      data-testid="account-decision"
    >
      <p className="decision-date">
        <Icon name={ICONS[kind]} className="site-icon" />
        <time dateTime={decision.decidedAt}>{made.longDate}</time>
      </p>
      <h1 id="decision-title">{t(`${kind}Title`)}</h1>
      <p>{reason}</p>
      <div className="notice-box">
        <h2>
          {end
            ? t("term", { days: toLocaleDigits(daysOf(decision) ?? 0, locale), date: end.date })
            : t(kind === "warning" ? "stillActive" : "noEnd")}
        </h2>
        <p>
          {t(`${kind}Scope`)}{" "}
          {end ? t(kind === "commentsPaused" ? "commentsReturn" : "accountReturns", end) : null}
        </p>
      </div>
      <p>
        <Link href="/terms#section-5" className="scarlet-link">
          {t("rules")}
        </Link>
      </p>
      <div className="decision-review">
        <h2>{t("mistake")}</h2>
        <Link href="/help/account?reason=review" className="button button-wide">
          {t("review")}
        </Link>
        <Link href="/" className="scarlet-link">
          {t("reading")}
        </Link>
      </div>
    </section>
  );
}
