import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { HelpForm } from "@/features/help/HelpForm";
import { isTopic, REASONS, type HelpState } from "@/features/help/topics";
import { Link } from "@/i18n/navigation";
import { readContactEnv } from "@/lib/env";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import { keptAnswer } from "@/lib/same-request";

type Props = PageProps<"/[locale]/help/[topic]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { topic } = await params;
  if (!isTopic(topic)) return {};
  const t = await getTranslations("Help");
  return { title: t(`${topic}Title`), description: t(`${topic}Text`) };
}

/** One topic's form. `?reason=review` (from a notice about the account) chooses its first line. */
export default async function HelpTopicPage({ params, searchParams }: Props) {
  const { locale: asked, topic } = await params;
  if (!isTopic(topic)) notFound();
  const locale = asked === "en" ? "en" : "ne";
  const t = await getTranslations("Help");
  const available = readContactEnv() !== null;
  const reasons: readonly string[] = REASONS[topic];
  const wish = (await searchParams).reason;

  return (
    <section className="focused help" aria-labelledby="help-title">
      <Link href="/help" className="scarlet-link focused-back">
        <Icon name="left" className="site-icon" />
        {t("title")}
      </Link>
      <h1 id="help-title">{t(`${topic}Title`)}</h1>
      <p className="focused-intro">{t("open")}</p>
      {topic === "safety" ? <p className="access-notice">{t("urgent")}</p> : null}
      {available ? null : (
        <p className="access-notice" role="status" data-testid="help-unavailable">
          {t("unavailable")}
        </p>
      )}
      <HelpForm
        locale={locale}
        topic={topic}
        reason={typeof wish === "string" && reasons.includes(wish) ? wish : reasons[0]!}
        given={await keptAnswer<HelpState>()}
        available={available}
        notice={
          <p className="help-private">
            {t("private")}{" "}
            <Link href="/privacy" className="scarlet-link">
              {t("policy")}
            </Link>
          </p>
        }
        labels={{
          reason: t(topic === "copyright" ? "copyrightReason" : "reason"),
          reasons: REASONS[topic].map((value) => ({ value, label: t(value) })),
          original: t("original"),
          originalHint: t("originalHint"),
          page: t(topic === "copyright" ? "page" : "safetyPage"),
          pageHint: t(topic === "copyright" ? "pageHint" : "safetyPageHint"),
          email: t("email"),
          emailHint: t("emailHint"),
          message: t("message"),
          messageHint: t("messageHint"),
          website: t("website"),
          submit: t("submit"),
          submitting: t("submitting"),
          sentTitle: t("sentTitle"),
          another: t("another"),
          answers: {
            sent: t("sent"),
            invalid: t("invalid"),
            failed: t("failed"),
            limited: t("limited"),
            unavailable: t("unavailable"),
          },
          connection: await connectionLabels(),
        }}
      />
    </section>
  );
}
