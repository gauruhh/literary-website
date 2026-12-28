import { getLocale, getTranslations } from "next-intl/server";
import { DECISION_CLOCK } from "@/features/decisions/decision";
import { Link } from "@/i18n/navigation";
import { momentIn } from "@/lib/i18n/moment";
import { policyState } from "./versions";

/**
 * One line above the header on every page, from the day a significant change is published until it
 * applies (owner, 2026-12-28): visitors have no account to be told through. Plain HTML, no script.
 */
export async function PolicyNews() {
  const locale = (await getLocale()) === "en" ? "en" : "ne";
  const [terms, privacy] = await Promise.all([policyState("terms"), policyState("privacy")]);
  const news = [
    { name: "terms" as const, coming: terms.coming },
    { name: "privacy" as const, coming: privacy.coming },
  ].filter(({ coming }) => coming?.change === "significant");
  if (news.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "Legal" });
  return (
    <aside className="policy-news" aria-label={t("newsLabel")} data-testid="policy-news">
      {news.map(({ name, coming }) => (
        <p key={name}>
          {t("news", {
            name: t(`${name}Title`),
            date: momentIn(coming!.effectiveAt, DECISION_CLOCK, locale).longDate,
          })}{" "}
          <Link href={`/${name}/versions/${coming!.version}`} prefetch={false}>
            {t("newsRead")}
          </Link>
        </p>
      ))}
    </aside>
  );
}
