import { getTranslations } from "next-intl/server";
import { DECISION_CLOCK } from "@/features/decisions/decision";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { momentIn } from "@/lib/i18n/moment";
import type { PolicyName } from "./policy";
import { policyState } from "./versions";

/** Every published version with its dates and what changed, the newest first. */
export async function PolicyVersions({ name, locale }: { name: PolicyName; locale: "en" | "ne" }) {
  const t = await getTranslations({ locale, namespace: "Legal" });
  const { all, current, coming } = await policyState(name);
  const date = (iso: string) => momentIn(iso, DECISION_CLOCK, locale).longDate;
  return (
    <article className="policy-history" aria-labelledby="versions-title" data-testid="versions">
      <header className="policy-head">
        <h1 id="versions-title">{t("versionsOf", { name: t(`${name}Title`) })}</h1>
        <p>
          <Link href={`/${name}`} className="scarlet-link">
            {t("toCurrent")}
          </Link>
        </p>
      </header>
      {all.length === 0 ? (
        <p data-testid="versions-empty">{t("noVersions")}</p>
      ) : (
        <ol>
          {all.map((version) => (
            <li key={version.version}>
              <h2>
                <Link href={`/${name}/versions/${version.version}`} className="scarlet-link">
                  {t("version", { number: toLocaleDigits(version.version, locale) })}
                </Link>
              </h2>
              <p className="policy-dates">
                {t("effective", { date: date(version.effectiveAt) })}
                {version === current ? ` · ${t("inForce")}` : null}
                {version === coming ? ` · ${t("announced")}` : null}
              </p>
              <p className="policy-summary">{version.summary[locale]}</p>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
