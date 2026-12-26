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

/**
 * What this reader signs in with: the address (seen by nobody else) and the password. The
 * password form is the one after a reset link, behind a button until it is wanted.
 */
export default async function SecurityPage({ params }: PageProps<"/[locale]/account/security">) {
  const { locale } = await params;
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  // getUser() asks Auth (not the cookie) for the current address.
  const { data: user } = await reader.supabase.auth.getUser();
  const t = await getTranslations("Account");
  return (
    <AccountShell locale={locale} reader={reader} section="securityTitle">
      <div className="account-part">
        <h2>{t("email")}</h2>
        <p className="account-value">{user.user?.email ?? ""}</p>
        <p className="field-hint">{t("emailPrivate")}</p>
      </div>
      <div className="account-part">
        <h2>{t("password")}</h2>
        <p className="field-hint">{t("passwordHint")}</p>
        <NewPasswordForm
          locale={locale}
          labels={await accountFormLabels("savePassword")}
          open={t("changePassword")}
        />
      </div>
    </AccountShell>
  );
}
