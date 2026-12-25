import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/features/reader-auth/forms";
import { emailSentLabels } from "@/features/reader-auth/labels";
import { AccountLink, AuthPage } from "@/features/reader-auth/page-parts";
import { returnAddress } from "@/features/reader-auth/return-address";
import { withReturn } from "@/features/reader-auth/schema";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("forgotTitle") };
}

export default async function ForgotPasswordPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account/forgot-password">) {
  const { locale } = await params;
  const next = await returnAddress((await searchParams).next, locale, "forgot-password");
  const t = await getTranslations("Account");
  return (
    <AuthPage
      title={t("forgotTitle")}
      intro={t("forgotIntro")}
      next={next}
      links={
        <AccountLink href={withReturn("/account/sign-in", next)}>{t("backToSignIn")}</AccountLink>
      }
    >
      <ForgotPasswordForm locale={locale} next={next} labels={await emailSentLabels("sendReset")} />
    </AuthPage>
  );
}
