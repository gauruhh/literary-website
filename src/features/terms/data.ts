import "server-only";
import { getTranslations } from "next-intl/server";
import { DECISION_CLOCK } from "@/features/decisions/decision";
import { policyValues } from "@/config/policy-values";
import { policyState } from "@/features/legal/versions";
import { momentIn } from "@/lib/i18n/moment";

/** Everything the question about updated Terms shows, in the page's language. */
export type TermsOffer = {
  version: string;
  summary: string;
  date: string;
  words: Record<
    | "title"
    | "lead"
    | "summary"
    | "effective"
    | "view"
    | "accept"
    | "accepting"
    | "options"
    | "signOut"
    | "download"
    | "remove"
    | "guest"
    | "changed"
    | "failed",
    string
  >;
};

/** The age that an account made around the registration page has not declared yet (migration 31). */
export type AgeQuestion = {
  age: number;
  words: Record<
    | "title"
    | "lead"
    | "confirm"
    | "hint"
    | "missing"
    | "accept"
    | "accepting"
    | "options"
    | "signOut"
    | "download"
    | "remove"
    | "guest"
    | "failed",
    string
  >;
};

export async function ageQuestion(locale: "en" | "ne"): Promise<AgeQuestion> {
  const t = await getTranslations({ locale, namespace: "Terms" });
  const account = await getTranslations({ locale, namespace: "Account" });
  return {
    age: policyValues.minimumAge,
    words: {
      title: t("ageTitle"),
      lead: t("ageLead"),
      confirm: account("ageConfirm"),
      hint: account("ageHint"),
      missing: t("ageMissing"),
      accept: t("ageAccept"),
      accepting: t("accepting"),
      options: t("ageOptions"),
      signOut: t("signOut"),
      download: t("download"),
      remove: t("remove"),
      guest: t("ageGuest"),
      failed: t("failed"),
    },
  };
}

/** `version`: what the database says is waiting for this reader. Null: it cannot be shown. */
export async function termsOffer(locale: "en" | "ne", version: string): Promise<TermsOffer | null> {
  const { all } = await policyState("terms");
  const found = all.find((one) => one.version === version);
  if (!found) return null;
  // A small correction applies with the last significant change: that is what is summed up.
  const change = all.slice(all.indexOf(found)).find((one) => one.change !== "minor") ?? found;
  const t = await getTranslations({ locale, namespace: "Terms" });
  const date = momentIn(change.effectiveAt, DECISION_CLOCK, locale).longDate;
  return {
    version,
    summary: change.summary[locale],
    date,
    words: {
      title: t("title"),
      lead: t("lead"),
      summary: t("summary"),
      effective: t("effective", { date }),
      view: t("view"),
      accept: t("accept"),
      accepting: t("accepting"),
      options: t("options"),
      signOut: t("signOut"),
      download: t("download"),
      remove: t("remove"),
      guest: t("guest"),
      changed: t("changed"),
      failed: t("failed"),
    },
  };
}
