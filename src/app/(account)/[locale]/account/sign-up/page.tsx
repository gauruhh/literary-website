import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/features/reader-auth/forms";
import { signUpLabels } from "@/features/reader-auth/labels";
import { AccountHeading, AccountLink } from "@/features/reader-auth/page-parts";
import { isProtectedReading, readingReturn, withReturn } from "@/features/reader-auth/schema";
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
  const next = readingReturn((await searchParams).next);
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (viewer && !viewer.isAdmin) redirect(next ?? `/${locale}/account`);

  const t = await getTranslations("Account");
  return (
    <section className="max-w-md">
      <AccountHeading
        title={t("signUpTitle")}
        intro={isProtectedReading(next) ? "protected" : "free"}
      />
      <SignUpForm locale={locale} next={next} labels={await signUpLabels()} />
      <p className="mt-8">
        <AccountLink href={withReturn("/account/sign-in", next)}>{t("toSignIn")}</AccountLink>
      </p>
    </section>
  );
}
