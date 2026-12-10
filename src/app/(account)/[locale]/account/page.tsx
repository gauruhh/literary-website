import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { signOut } from "@/features/reader-auth/actions";
import { AccountHeading, AccountLink } from "@/features/reader-auth/page-parts";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("title") };
}

/** The signed-in reader's account (Phase 5 C1; profile and data rights arrive in C2). */
export default async function AccountPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account">) {
  const { locale } = await params;
  const query = await searchParams;
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (!viewer) redirect(`/${locale}/account/sign-in`);

  const supabase = await createSupabaseServerClient();
  // getUser() asks Auth (not the cookie) for the current address.
  const [{ data: user }, { data: profile }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("profiles").select("display_name").eq("id", viewer.userId).maybeSingle(),
  ]);
  const t = await getTranslations("Account");
  const notice =
    query.welcome === "1"
      ? t("welcome")
      : query.password === "changed"
        ? t("passwordChanged")
        : null;

  return (
    <section className="max-w-md space-y-6">
      <AccountHeading title={t("title")} />
      {notice ? (
        <p role="status" className="font-medium" data-testid="account-notice">
          {notice}
        </p>
      ) : null}
      <p data-testid="signed-in-as">{t("signedInAs", { email: user.user?.email ?? "" })}</p>
      {profile ? <p>{t("nameLabel", { name: profile.display_name })}</p> : null}
      <p>
        <AccountLink href="/account/new-password">{t("newPasswordTitle")}</AccountLink>
      </p>
      <form action={signOut}>
        <input type="hidden" name="locale" value={locale} />
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded border border-parchment px-4 py-2 text-ink hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text"
        >
          {t("signOut")}
        </button>
      </form>
    </section>
  );
}
