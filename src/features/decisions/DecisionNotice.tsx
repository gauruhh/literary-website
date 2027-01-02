import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { momentIn } from "@/lib/i18n/moment";
import { commentLang } from "@/features/comments/text";
import {
  canAppeal,
  DECISION_CLOCK,
  ending,
  type Appeal,
  type Decision,
  type Level,
} from "./decision";

const ICONS: Record<Level, IconName> = {
  1: "alert",
  2: "clock",
  3: "clock",
  4: "prohibited",
  5: "prohibited",
};

/**
 * What a reader is told about a decision on their own account (the owner's design 07, 2026-12-28):
 * what still works and until when, the reason, the rules, and one appeal with its answer. Read with
 * the reader's own session, so nobody else can ever see it.
 */
export function DecisionNotice({
  decision,
  appeal,
  restricted,
  now,
  form,
  open,
}: {
  decision: Decision;
  appeal: Appeal | null;
  /** Whether any decision restricts the account at this moment, perhaps another one. */
  restricted: boolean;
  now: Date;
  /** The appeal's form. */
  form: ReactNode;
  /** Open from the start: an attempt without the page's script came back. */
  open: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations("Decision");
  const { level, reason, madeAt, endsAt } = decision;
  const over = ending(decision, now);
  const end = endsAt ? momentIn(endsAt, DECISION_CLOCK, locale) : null;
  return (
    <section
      className="focused decision"
      data-account=""
      aria-labelledby="decision-title"
      data-testid="decision"
    >
      <Link href="/account/notifications" className="account-back focused-back">
        <Icon name="left" className="site-icon" />
        {t("back")}
      </Link>
      <p className="decision-date">
        <Icon name={ICONS[level]} className="site-icon" />
        <time dateTime={madeAt}>{momentIn(madeAt, DECISION_CLOCK, locale).longDate}</time>
      </p>
      <h1 id="decision-title">{t(`title.${level}`)}</h1>
      <div className="notice-box" data-testid="decision-state" data-over={over ? "" : undefined}>
        <h2>
          {over
            ? over === "over"
              ? t("over")
              : t(`changed.${over}`)
            : level === 1
              ? t("active")
              : end
                ? t("until", { date: end.longDate, time: end.time })
                : t("noEnd")}
        </h2>
        {over ? restricted ? null : <p>{t("free")}</p> : <p>{t(`scope.${level}`)}</p>}
      </div>
      <h2>{t("reason")}</h2>
      <p className="written" lang={commentLang(reason)}>
        {reason}
      </p>
      <p>
        <Link href="/terms#section-5" className="scarlet-link">
          {t("rules")}
        </Link>
      </p>
      {appeal ? (
        <section className="decision-review" aria-labelledby="appeal" data-testid="appeal">
          <h2 id="appeal">{t("appealYours")}</h2>
          <p className="written" lang={commentLang(appeal.body)}>
            {appeal.body}
          </p>
          <h3>{t("appealAnswer")}</h3>
          {appeal.outcome === "upheld" ||
          appeal.outcome === "reduced" ||
          appeal.outcome === "overturned" ? (
            <>
              <p>{t(`outcome.${appeal.outcome}`)}</p>
              {appeal.answer ? (
                <p className="written" lang={commentLang(appeal.answer)}>
                  {appeal.answer}
                </p>
              ) : null}
            </>
          ) : (
            <p>{t(appeal.reopened ? "reopened" : "appealWaiting")}</p>
          )}
        </section>
      ) : canAppeal(decision, now) ? (
        <section className="decision-review" aria-labelledby="appeal">
          <h2 id="appeal">{t("mistake")}</h2>
          <p>{t("appealOnce")}</p>
          <details className="appeal-form" open={open}>
            <summary className="button button-wide">{t("appeal")}</summary>
            {form}
          </details>
        </section>
      ) : null}
      <p>
        <Link href="/" className="scarlet-link">
          {t("reading")}
        </Link>
      </p>
    </section>
  );
}
