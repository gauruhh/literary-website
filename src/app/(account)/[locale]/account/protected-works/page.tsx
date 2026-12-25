import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { Icon } from "@/components/ui/Icon";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("protectedTitle") };
}

/**
 * The protected works this reader can open now (C7; valid access only, OD-10). Access that ended,
 * and works no longer in the catalogue, are not listed.
 */
export default async function ProtectedWorksPage({
  params,
}: PageProps<"/[locale]/account/protected-works">) {
  const { locale } = await params;
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const { data: grants, error } = await reader.supabase.rpc("my_work_grants");
  const t = await getTranslations("Account");
  const works = (grants ?? []).filter((grant) => grant.current && grant.slug && grant.title);
  return (
    <AccountShell locale={locale} reader={reader} section="protectedTitle">
      {error ? (
        <p role="alert">{t("failed")}</p>
      ) : works.length > 0 ? (
        <ul className="account-works" data-testid="my-protected-works">
          {works.map((work) => (
            <li key={work.work_id}>
              <Link href={`/account/read/${work.slug}`}>
                <Icon name="book" className="site-icon" />
                <span>{work.title}</span>
                <Icon name="right" className="site-icon" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-state" data-testid="no-protected-works">
          {t("noProtectedWorks")}
        </p>
      )}
    </AccountShell>
  );
}
