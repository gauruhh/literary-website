import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/features/reader-auth/forms";
import { accountFormLabels } from "@/features/reader-auth/labels";
import { AccountHeading, AccountLink } from "@/features/reader-auth/page-parts";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("forgotTitle") };
}

export default async function ForgotPasswordPage({
  params,
}: PageProps<"/[locale]/account/forgot-password">) {
  const { locale } = await params;
  const t = await getTranslations("Account");
  return (
    <section className="max-w-md">
      <AccountHeading title={t("forgotTitle")} />
      <ForgotPasswordForm locale={locale} labels={await accountFormLabels("sendReset")} />
      <p className="mt-8">
        <AccountLink href="/account/sign-in">{t("toSignIn")}</AccountLink>
      </p>
    </section>
  );
}
