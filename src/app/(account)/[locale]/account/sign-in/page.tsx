import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { SignInForm } from "@/features/reader-auth/forms";
import { accountFormLabels } from "@/features/reader-auth/labels";
import { AccountHeading, AccountLink } from "@/features/reader-auth/page-parts";
import { nextPathSchema } from "@/features/reader-auth/schema";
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
  if (viewer && !viewer.isAdmin) redirect(`/${locale}/account`);

  const t = await getTranslations("Account");
  const next = nextPathSchema.safeParse(query.next);
  return (
    <section aria-labelledby="sign-in" className="max-w-md">
      <AccountHeading title={t("signInTitle")} intro />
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
      <SignInForm
        locale={locale}
        next={next.success ? next.data : undefined}
        labels={await accountFormLabels("signIn")}
      />
      <ul className="mt-8 space-y-2">
        <li>
          <AccountLink href="/account/forgot-password">{t("toForgot")}</AccountLink>
        </li>
        <li>
          <AccountLink href="/account/sign-up">{t("toSignUp")}</AccountLink>
        </li>
      </ul>
    </section>
  );
}
