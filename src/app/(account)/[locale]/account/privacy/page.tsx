import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { Icon } from "@/components/ui/Icon";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { Link } from "@/i18n/navigation";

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
      <div className="account-part">
        <h2>{t("othersTitle")}</h2>
        <p>{t("whatOthersSee")}</p>
        <p>{t("picturePrivacy")}</p>
      </div>
      <div className="account-part">
        <h2>{t("dataTitle")}</h2>
        <p>{t("exportIntro")}</p>
        {/* A file download, not a page: a plain link (no client-side navigation). */}
        <a
          href={`/${locale}/account/export`}
          download="account-export.json"
          data-testid="export-link"
          className="button button-quiet"
        >
          <Icon name="download" className="site-icon" />
          {t("exportLink")}
        </a>
      </div>
      <div className="account-part">
        <h2 data-danger="">{t("deleteTitle")}</h2>
        <p>{t("deleteIntro")}</p>
        <Link
          href="/account/delete"
          prefetch={false}
          className="button button-danger"
          data-testid="delete-open"
        >
          {t("deleteOpen")}
        </Link>
      </div>
    </AccountShell>
  );
}
