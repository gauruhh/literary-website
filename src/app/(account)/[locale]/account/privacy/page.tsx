import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { Icon } from "@/components/ui/Icon";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { Link } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { momentIn } from "@/lib/i18n/moment";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("privacyTitle") };
}

/** What others see of this reader, a copy of everything stored, and the way out (Phase 5 C2). */
export default async function PrivacyPage({ params }: PageProps<"/[locale]/account/privacy">) {
  const { locale } = await params;
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const t = await getTranslations("Account");
  const terms = await getTranslations("Terms");
  // RLS: the reader's own acceptances only. Null before migration 22.
  const { data: accepted } = await reader.supabase
    .from("terms_acceptances")
    .select("version, accepted_at")
    .order("accepted_at", { ascending: false });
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
      {accepted ? (
        <div className="account-part" id="terms-history" data-testid="terms-history">
          <h2>{terms("history")}</h2>
          <p>{terms("historyIntro")}</p>
          {accepted.length === 0 ? (
            <p>{terms("historyEmpty")}</p>
          ) : (
            <ul>
              {accepted.map(({ version, accepted_at }) => (
                <li key={version}>
                  <Link href={`/terms/versions/${version}`} className="scarlet-link">
                    {terms("historyRow", {
                      number: toLocaleDigits(version, locale),
                      date: momentIn(accepted_at, "Asia/Kathmandu", locale).longDate,
                    })}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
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
