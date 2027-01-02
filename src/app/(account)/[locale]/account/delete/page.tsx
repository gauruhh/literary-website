import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { Icon } from "@/components/ui/Icon";
import { accountReader, readerState } from "@/features/reader-auth/account-data";
import { profileFormLabels } from "@/features/reader-auth/labels";
import { DeleteAccountForm } from "@/features/reader-auth/profile-forms";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("deleteTitle") };
}

/**
 * Account → Privacy → Delete account (the owner's design 08, 2026-12-28): what goes, what stays, a
 * copy to take along, and the password; before it, what becomes of an appeal nobody has answered yet.
 * Nothing happens by opening it.
 */
export default async function DeletePage({ params }: PageProps<"/[locale]/account/delete">) {
  const { locale } = await params;
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const t = await getTranslations("Account");
  // Null before migration 24. Only the reader's own appeals can be read.
  const { count } = await reader.supabase
    .from("appeals")
    .select("decision_id", { count: "exact", head: true })
    .is("outcome", null);
  const barred = count ? (await readerState(reader.supabase)).restriction === 5 : false;
  return (
    <section className="focused delete" data-account="" aria-labelledby="delete-title">
      <Link href="/account/privacy" className="account-back focused-back">
        <Icon name="left" className="site-icon" />
        {t("privacyTitle")}
      </Link>
      <h1 id="delete-title">{t("deleteQuestion")}</h1>
      <p className="delete-warning">{t("deleteWarning")}</p>
      <h2>{t("deleteRemoves")}</h2>
      <ul>
        <li>{t("deleteProfile")}</li>
        <li>{t("deleteWords")}</li>
        <li>{t("deleteAccess")}</li>
      </ul>
      <hr />
      {/* A file download, not a page: a plain link (no client-side navigation). */}
      <a
        href={`/${locale}/account/export`}
        download="gauruh-my-data.zip"
        data-testid="export-link"
        className="scarlet-link delete-export"
      >
        <Icon name="download" className="site-icon" />
        {t("exportLink")}
      </a>
      <p className="focused-intro" data-testid="delete-exceptions">
        {t.rich("deleteExceptions", {
          policy: (words) => (
            <Link href="/privacy#section-6" className="underline">
              {words}
            </Link>
          ),
        })}
      </p>
      {count ? (
        <section
          className="notice-box delete-appeal"
          aria-labelledby="delete-appeal"
          data-testid="delete-appeal"
        >
          <h2 id="delete-appeal">{t("appealTitle")}</h2>
          <p>{t("appealGoes")}</p>
          <p>{t("appealStays")}</p>
          {barred ? <p>{t("appealBarred")}</p> : null}
          <p>
            {t.rich("appealLater", {
              help: (words) => (
                <Link href="/help" className="underline">
                  {words}
                </Link>
              ),
            })}
          </p>
          <p>{t("appealWait")}</p>
        </section>
      ) : null}
      <DeleteAccountForm locale={locale} labels={await profileFormLabels()} />
    </section>
  );
}
