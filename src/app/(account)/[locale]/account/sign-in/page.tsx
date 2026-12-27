import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { SignInForm } from "@/features/reader-auth/forms";
import { signInLabels } from "@/features/reader-auth/labels";
import { AccountLink, AuthPage, PageNotice } from "@/features/reader-auth/page-parts";
import { returnAddress } from "@/features/reader-auth/return-address";
import { isProtectedReading, readingReturn, withReturn } from "@/features/reader-auth/schema";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("signInTitle") };
}

export default async function SignInPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account/sign-in">) {
  const { locale } = await params;
  const query = await searchParams;
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  const next = await returnAddress(query.next, locale, "sign-in");
  const reading = readingReturn(next);
  // Already signed in (for example a confirmation link opened twice): straight to the page.
  if (viewer && !viewer.isAdmin) return <Leave to={reading ?? `/${locale}/account`} />;

  const t = await getTranslations("Account");
  return (
    <AuthPage
      logo
      title={t("welcomeBack")}
      intro={t(isProtectedReading(next) ? "introProtected" : "signInIntro")}
      next={reading}
      links={
        <>
          <AccountLink href={withReturn("/account/forgot-password", reading)}>
            {t("toForgot")}
          </AccountLink>
          <AccountLink href={withReturn("/account/sign-up", reading)}>{t("toSignUp")}</AccountLink>
        </>
      }
    >
      {query.deleted === "1" ? (
        <PageNotice testId="account-deleted">{t("accountDeleted")}</PageNotice>
      ) : null}
      {query.link === "invalid" ? (
        <PageNotice testId="link-invalid">{t("linkInvalid")}</PageNotice>
      ) : null}
      <SignInForm locale={locale} next={next} labels={await signInLabels()} />
    </AuthPage>
  );
}
