import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountNotice } from "@/features/moderation-notice/AccountNotice";
import type { AccountDecision } from "@/features/moderation-notice/decision";

/*
 * TEST PREVIEW: the four notices about a reader's account with made-up decisions. Nobody was warned
 * or suspended, and nothing on the site can do that yet. Only in builds made with
 * DESIGN_SPECIMENS=1 (next.config.ts); a normal build has no such page.
 */
export const metadata: Metadata = { title: "TEST PREVIEW" };

const DECIDED = "2026-12-27T22:00:00Z";
type Example = Omit<AccountDecision, "reason" | "decidedAt"> & { en: string; ne: string };
const EXAMPLES: Record<string, Example> = {
  warning: {
    kind: "warning",
    en: "We removed your comment because it included a personal insult.",
    ne: "व्यक्तिगत आक्षेप भएकाले हामीले तपाईंको टिप्पणी हटायौँ।",
  },
  comments: {
    kind: "commentsPaused",
    until: "2027-01-03T22:00:00Z",
    en: "We removed a second comment because it included a personal insult.",
    ne: "व्यक्तिगत आक्षेप भएकाले हामीले तपाईंको दोस्रो टिप्पणी हटायौँ।",
  },
  restricted: {
    kind: "restricted",
    until: "2027-01-26T22:00:00Z",
    en: "We restricted your account after repeated harassment in the comments.",
    ne: "टिप्पणीमा बारम्बार दुर्व्यवहार भएकाले हामीले तपाईंको खाता सीमित गर्‍यौँ।",
  },
  suspended: {
    kind: "suspended",
    en: "We suspended your account because of repeated threats against another reader.",
    ne: "अर्का पाठकलाई बारम्बार धम्की दिएकाले हामीले तपाईंको खाता निलम्बन गर्‍यौँ।",
  },
};

export default async function NoticeSpecimen({
  params,
}: {
  params: Promise<{ locale: string; kind: string }>;
}) {
  const { locale, kind } = await params;
  const example = EXAMPLES[kind];
  if (!example) notFound();
  const { en, ne, ...decision } = example;
  return (
    <>
      <p className="notice-specimen">
        TEST PREVIEW · made-up decision · not connected to any account
      </p>
      <AccountNotice
        decision={{ ...decision, reason: locale === "en" ? en : ne, decidedAt: DECIDED }}
      />
    </>
  );
}
