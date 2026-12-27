import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { SignUpForm } from "@/features/reader-auth/forms";
import { emailSentLabels } from "@/features/reader-auth/labels";
import { AccountLink, AuthPage } from "@/features/reader-auth/page-parts";
import { returnAddress } from "@/features/reader-auth/return-address";
import { isProtectedReading, withReturn } from "@/features/reader-auth/schema";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("signUpTitle") };
}

export default async function SignUpPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account/sign-up">) {
  const { locale } = await params;
  // The work or chapter the reader came from; kept through the confirmation email (AUTH-01).
  const next = await returnAddress((await searchParams).next, locale, "sign-up");
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (viewer && !viewer.isAdmin) return <Leave to={next ?? `/${locale}/account`} />;

  const t = await getTranslations("Account");
  return (
    <AuthPage
      logo
      title={t("signUpTitle")}
      intro={t(isProtectedReading(next) ? "introProtected" : "intro")}
      next={next}
      links={<AccountLink href={withReturn("/account/sign-in", next)}>{t("toSignIn")}</AccountLink>}
    >
      <SignUpForm locale={locale} next={next} labels={await emailSentLabels("signUp")} />
    </AuthPage>
  );
}
