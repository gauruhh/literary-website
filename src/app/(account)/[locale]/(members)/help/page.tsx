import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/ui/Icon";
import { HelpForm } from "@/features/help/HelpForm";
import type { HelpState } from "@/features/help/state";
import { CATEGORY_KEYS, isCategory } from "@/features/support/categories";
import { pictureLabels } from "@/features/support/labels";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv, readServerKey } from "@/lib/env";
import { connectionLabels } from "@/lib/i18n/connection-labels";
import { keptAnswer } from "@/lib/same-request";

/**
 * Help & Support (/ne/help, /en/help; the owner's design 05 and batch 4, 2026-12-28), for
 * everyone, signed in or not: one form with ten subjects. `?about=privacy` chooses the subject.
 * It shares the account's frame for its strict policy and because what is typed in its form must
 * never be cached.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Help");
  return { title: t("title"), description: t("intro") };
}

export default async function HelpPage({ params, searchParams }: PageProps<"/[locale]/help">) {
  const locale = (await params).locale === "en" ? "en" : "ne";
  const t = await getTranslations("Help");
  const support = await getTranslations("Support");
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  // Stored with the site's own key (migrations 21 and 25); without it there is nowhere to go.
  const available = readServerKey() !== null;
  const { about } = await searchParams;
  return (
    <section className="focused help" aria-labelledby="help-title">
      <h1 id="help-title">{t("title")}</h1>
      <p className="focused-intro">{t("intro")}</p>
      {available ? null : (
        <p className="access-notice" role="status" data-testid="help-unavailable">
          {t("unavailable")}
        </p>
      )}
      <HelpForm
        locale={locale}
        category={isCategory(about) ? about : "account"}
        given={await keptAnswer<HelpState>()}
        available={available}
        reader={viewer !== null && !viewer.isAdmin}
        notice={
          <p className="help-private">
            {t("private")}{" "}
            <Link href="/privacy" className="scarlet-link">
              {t("policy")}
            </Link>
          </p>
        }
        labels={{
          category: t("reason"),
          categories: CATEGORY_KEYS.map((value) => ({
            value,
            label: support(`category.${value}`),
          })),
          hints: {
            account: t("hint.account"),
            privacy: t("hint.privacy"),
            concern: t("hint.concern"),
            appeal: t("hint.appeal"),
            copyright: t("hint.copyright"),
          },
          email: t("email"),
          emailHint: t("emailHint"),
          message: t("message"),
          messageHint: t("messageHint"),
          website: t("website"),
          submit: t("submit"),
          submitting: t("submitting"),
          sentTitle: t("sentTitle"),
          confirmTitle: t("confirmTitle"),
          sameTitle: t("sameTitle"),
          reference: support("referenceIs"),
          respond: t("respond"),
          mailed: t("mailed"),
          notMailed: t("notMailed"),
          confirmText: t("confirmText"),
          openRequest: t("openRequest"),
          picturesLost: support("picturesLost"),
          another: t("another"),
          signIn: support("signInAgain"),
          notices: t("toNotices"),
          answers: {
            invalid: t("invalid"),
            pictures: support("pictures.refused"),
            failed: t("failed"),
            limited: t("limited"),
            unavailable: t("unavailable"),
            notice: t("appealNotice"),
            author: t("author"),
            signIn: support("sessionOver"),
          },
          pictures: await pictureLabels(),
          connection: await connectionLabels(),
        }}
      />
      <h2>{t("writeTitle")}</h2>
      <p className="focused-intro">{t("writeText")}</p>
      <p>
        <Link href="/contact" className="scarlet-link">
          {t("writeLink")}
          <Icon name="right" className="site-icon" />
        </Link>
      </p>
    </section>
  );
}
