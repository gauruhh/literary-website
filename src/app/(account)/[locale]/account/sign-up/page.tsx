import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/features/reader-auth/forms";
import { accountFormLabels } from "@/features/reader-auth/labels";
import { AccountHeading, AccountLink } from "@/features/reader-auth/page-parts";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("signUpTitle") };
}

export default async function SignUpPage({ params }: PageProps<"/[locale]/account/sign-up">) {
  const { locale } = await params;
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (viewer && !viewer.isAdmin) redirect(`/${locale}/account`);

  const t = await getTranslations("Account");
  return (
    <section className="max-w-md">
      <AccountHeading title={t("signUpTitle")} intro />
      <SignUpForm locale={locale} labels={await accountFormLabels("signUp")} />
      <p className="mt-8">
        <AccountLink href="/account/sign-in">{t("toSignIn")}</AccountLink>
      </p>
    </section>
  );
}
