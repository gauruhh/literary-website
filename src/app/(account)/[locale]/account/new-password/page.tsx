import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NewPasswordForm } from "@/features/reader-auth/forms";
import { accountFormLabels } from "@/features/reader-auth/labels";
import { AccountLink, AuthPage } from "@/features/reader-auth/page-parts";
import { readingReturn, withReturn } from "@/features/reader-auth/schema";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("newPasswordTitle") };
}

/** Reached from a password-reset link (which starts a session) or by a signed-in reader. */
export default async function NewPasswordPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account/new-password">) {
  const { locale } = await params;
  const next = readingReturn((await searchParams).next);
  const t = await getTranslations("Account");
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  const allowed = viewer !== null && !viewer.isAdmin;
  return (
    <AuthPage
      title={t("newPasswordTitle")}
      intro={allowed ? undefined : t("recoveryExpired")}
      next={next}
      links={
        allowed ? (
          <AccountLink href="/account">{t("backToAccount")}</AccountLink>
        ) : (
          <AccountLink href={withReturn("/account/forgot-password", next)}>
            {t("askNewLink")}
          </AccountLink>
        )
      }
    >
      {allowed ? (
        <NewPasswordForm
          locale={locale}
          next={next}
          labels={await accountFormLabels("savePassword")}
        />
      ) : null}
    </AuthPage>
  );
}
