import { getTranslations } from "next-intl/server";
import { DECISION_CLOCK } from "@/features/decisions/decision";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { momentIn } from "@/lib/i18n/moment";
import type { PolicyName } from "./policy";
import type { PolicyState, PolicyVersion } from "./versions";

/** Which version this is and since when it applies; an earlier or later one says so first. */
export async function PolicyDates({
  name,
  locale,
  state,
  shown,
}: {
  name: PolicyName;
  locale: "en" | "ne";
  state: PolicyState;
  shown: PolicyVersion;
}) {
  const t = await getTranslations({ locale, namespace: "Legal" });
  const date = (iso: string) => momentIn(iso, DECISION_CLOCK, locale).longDate;
  const number = toLocaleDigits(shown.version, locale);
  const role =
    shown.version === state.current?.version
      ? "current"
      : shown.version === state.coming?.version
        ? "coming"
        : "earlier";
  return (
    <>
      <p data-testid="policy-status">
        {t("version", { number })} · {t("effective", { date: date(shown.effectiveAt) })} ·{" "}
        {t("updated", { date: date(shown.publishedAt) })}
      </p>
      {shown.urgent && role !== "earlier" ? (
        <p className="policy-other">{t("urgentReason", { reason: shown.urgent })}</p>
      ) : null}
      {role === "current" ? (
        state.coming ? (
          <p>
            <Link
              href={`/${name}/versions/${state.coming.version}`}
              className="scarlet-link"
              data-testid="policy-coming"
            >
              {t("comingLink", { date: date(state.coming.effectiveAt) })}
            </Link>
          </p>
        ) : null
      ) : (
        <p className="policy-other" data-testid={`policy-${role}`}>
          {t(role === "coming" ? "notYet" : "noLonger")}{" "}
          <Link href={`/${name}`} className="scarlet-link">
            {t("toCurrent")}
          </Link>
        </p>
      )}
    </>
  );
}
