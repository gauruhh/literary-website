import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Leave } from "@/components/system/Leave";
import { SignUpForm } from "@/features/reader-auth/forms";
import { policyState } from "@/features/legal/versions";
import { emailSentLabels } from "@/features/reader-auth/labels";
import { AuthPage } from "@/features/reader-auth/page-parts";
import { returnAddress } from "@/features/reader-auth/return-address";
import { isProtectedReading, withReturn } from "@/features/reader-auth/schema";
import { Link } from "@/i18n/navigation";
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
  // Both open beside the form, which keeps what was typed.
  const text = (href: string) =>
    function PolicyLink(words: ReactNode) {
      return (
        <Link href={href} target="_blank" className="scarlet-link">
          {words}
          <span className="sr-only"> {t("newTab")}</span>
        </Link>
      );
    };
  return (
    <AuthPage
      logo
      plain
      title={t("signUp")}
      intro={isProtectedReading(next) ? t("introProtected") : undefined}
      next={next}
      links={
        <p className="auth-other">
          {t("haveAccount")}{" "}
          <Link href={withReturn("/account/sign-in", next)} className="scarlet-link">
            {t("signIn")}
          </Link>
        </p>
      }
    >
      <SignUpForm
        locale={locale}
        next={next}
        labels={await emailSentLabels("signUp")}
        age={{ label: t("ageConfirm"), hint: t("ageHint") }}
        terms={(await policyState("terms")).current?.version}
        agreement={t.rich("agreement", { terms: text("/terms"), privacy: text("/privacy") })}
      />
    </AuthPage>
  );
}
