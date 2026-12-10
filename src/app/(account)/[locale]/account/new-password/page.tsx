import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NewPasswordForm } from "@/features/reader-auth/forms";
import { accountFormLabels } from "@/features/reader-auth/labels";
import { AccountHeading, AccountLink } from "@/features/reader-auth/page-parts";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("newPasswordTitle") };
}

/** Reached from a password-reset link (which starts a session) or by a signed-in reader. */
export default async function NewPasswordPage({
  params,
}: PageProps<"/[locale]/account/new-password">) {
  const { locale } = await params;
  const t = await getTranslations("Account");
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  return (
    <section className="max-w-md">
      <AccountHeading title={t("newPasswordTitle")} />
      {viewer && !viewer.isAdmin ? (
        <NewPasswordForm locale={locale} labels={await accountFormLabels("savePassword")} />
      ) : (
        <p role="status">
          {t("recoveryExpired")}{" "}
          <AccountLink href="/account/forgot-password">{t("toForgot")}</AccountLink>
        </p>
      )}
    </section>
  );
}
