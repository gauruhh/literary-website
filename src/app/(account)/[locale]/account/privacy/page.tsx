import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { profileFormLabels } from "@/features/reader-auth/labels";
import { DeleteAccountForm } from "@/features/reader-auth/profile-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("privacyTitle") };
}

/** What others see of this reader, a copy of everything stored, and the way out (Phase 5 C2). */
export default async function PrivacyPage({ params }: PageProps<"/[locale]/account/privacy">) {
  const { locale } = await params;
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const t = await getTranslations("Account");
  return (
    <AccountShell locale={locale} reader={reader} section="privacyTitle">
      <p>{t("whatOthersSee")}</p>
      <h3>{t("dataTitle")}</h3>
      <p>{t("exportIntro")}</p>
      <p>
        {/* A file download, not a page: a plain link (no client-side navigation). */}
        <a
          href={`/${locale}/account/export`}
          download="account-export.json"
          data-testid="export-link"
          className="button button-quiet"
        >
          {t("exportLink")}
        </a>
      </p>
      <h3>{t("deleteTitle")}</h3>
      <p>{t("deleteIntro")}</p>
      <DeleteAccountForm locale={locale} labels={await profileFormLabels()} />
    </AccountShell>
  );
}
