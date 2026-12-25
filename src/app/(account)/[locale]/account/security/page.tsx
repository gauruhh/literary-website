import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { NewPasswordForm } from "@/features/reader-auth/forms";
import { accountFormLabels } from "@/features/reader-auth/labels";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("securityTitle") };
}

/** Changing the password while signed in: the same form as after a reset link. */
export default async function SecurityPage({ params }: PageProps<"/[locale]/account/security">) {
  const { locale } = await params;
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const t = await getTranslations("Account");
  return (
    <AccountShell locale={locale} reader={reader} section="securityTitle">
      <h3>{t("newPasswordTitle")}</h3>
      <NewPasswordForm locale={locale} labels={await accountFormLabels("savePassword")} />
    </AccountShell>
  );
}
