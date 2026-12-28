import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { initialOf } from "@/features/reader-auth/initial";
import { profileFormLabels } from "@/features/reader-auth/labels";
import { AccountLink, PageNotice } from "@/features/reader-auth/page-parts";
import { ProfileEditor } from "@/features/reader-auth/ProfileEditor";
import { isMembersPage, readingReturn } from "@/features/reader-auth/schema";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("title") };
}

/**
 * The account's first page: on phones the way in to its sections, on wide screens also the
 * reader's profile (AccountShell). Private and per request, like every account page.
 */
export default async function AccountPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account">) {
  const { locale } = await params;
  const query = await searchParams;
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  // getUser() asks Auth (not the cookie) for the current address.
  const { data: user } = await reader.supabase.auth.getUser();
  const t = await getTranslations("Account");
  const said =
    query.welcome === "1"
      ? t("welcome")
      : query.password === "changed"
        ? t("passwordChanged")
        : null;
  // The work, or other page, someone was on the way to when they asked for a new password.
  const reading = readingReturn(query.next);

  return (
    <AccountShell
      locale={locale}
      reader={reader}
      section="profileTitle"
      hub
      notice={
        said ? (
          <PageNotice testId="account-notice">
            {said}{" "}
            {reading ? (
              <AccountLink href={reading.replace(/^\/(?:ne|en)/, "")} inline>
                {t(isMembersPage(reading) ? "backToPage" : "backToReading")}
              </AccountLink>
            ) : null}
          </PageNotice>
        ) : null
      }
    >
      <ProfileEditor
        locale={locale}
        displayName={reader.displayName}
        initial={initialOf(reader.displayName)}
        hasAvatar={reader.hasAvatar}
        labels={await profileFormLabels()}
      />
      <dl className="account-facts">
        <dt>{t("email")}</dt>
        <dd data-testid="signed-in-as">{user.user?.email ?? ""}</dd>
        <dd className="field-hint">{t("emailPrivate")}</dd>
      </dl>
    </AccountShell>
  );
}
