import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { SignInForm } from "@/features/reader-auth/forms";
import { accountFormLabels } from "@/features/reader-auth/labels";
import { AccountHeading, AccountLink } from "@/features/reader-auth/page-parts";
import {
  isProtectedReading,
  nextPathSchema,
  readingReturn,
  withReturn,
} from "@/features/reader-auth/schema";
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
  const parsed = nextPathSchema.safeParse(query.next);
  const next = parsed.success ? parsed.data : undefined;
  // Already signed in (for example a confirmation link opened twice): straight to the page.
  if (viewer && !viewer.isAdmin) redirect(readingReturn(next) ?? `/${locale}/account`);

  const t = await getTranslations("Account");
  return (
    <section aria-labelledby="sign-in" className="max-w-md">
      <AccountHeading
        title={t("signInTitle")}
        intro={isProtectedReading(next) ? "protected" : "free"}
      />
      {query.deleted === "1" ? (
        <p role="status" className="mb-6 font-medium" data-testid="account-deleted">
          {t("accountDeleted")}
        </p>
      ) : null}
      {query.link === "invalid" ? (
        <p role="status" className="mb-6 font-medium" data-testid="link-invalid">
          {t("linkInvalid")}
        </p>
      ) : null}
      <SignInForm locale={locale} next={next} labels={await accountFormLabels("signIn")} />
      <ul className="mt-8 space-y-2">
        <li>
          <AccountLink href="/account/forgot-password">{t("toForgot")}</AccountLink>
        </li>
        <li>
          <AccountLink href={withReturn("/account/sign-up", readingReturn(next))}>
            {t("toSignUp")}
          </AccountLink>
        </li>
      </ul>
    </section>
  );
}
