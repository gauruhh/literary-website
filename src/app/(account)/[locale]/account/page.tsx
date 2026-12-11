import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { signOut } from "@/features/reader-auth/actions";
import { profileFormLabels } from "@/features/reader-auth/labels";
import { AccountHeading, AccountLink } from "@/features/reader-auth/page-parts";
import {
  ApplySavedTheme,
  DeleteAccountForm,
  PreferencesForm,
  ProfileForm,
  AvatarForm,
} from "@/features/reader-auth/profile-forms";
import { themeSchema } from "@/features/reader-auth/profile-schema";
import { getViewer } from "@/lib/auth/session";
import { hasSupabaseEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("title") };
}

const sectionHeading = "text-2xl";

/**
 * The signed-in reader's account: identity, profile, preferences, data export and deletion
 * (Phase 5 C1 and C2). Request-time and private (the account layout; proxy: no-store).
 */
export default async function AccountPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account">) {
  const { locale } = await params;
  const query = await searchParams;
  const viewer = hasSupabaseEnv() ? await getViewer() : null;
  if (!viewer || viewer.isAdmin) redirect(`/${locale}/account/sign-in`);

  const supabase = await createSupabaseServerClient();
  // getUser() asks Auth (not the cookie) for the current address.
  const [{ data: user }, { data: profile }, { data: settings }, { data: grants }] =
    await Promise.all([
      supabase.auth.getUser(),
      supabase
        .from("profiles")
        .select("display_name, avatar_path")
        .eq("id", viewer.userId)
        .maybeSingle(),
      supabase
        .from("profile_settings")
        .select("preferred_locale, preferred_theme")
        .eq("user_id", viewer.userId)
        .maybeSingle(),
      // C7: the protected works this reader unlocked.
      supabase.rpc("my_work_grants"),
    ]);
  const t = await getTranslations("Account");
  const tp = await getTranslations("Protected");
  // Grants for works that are no longer listed carry no address or title (migration 14).
  const listedGrants = (grants ?? []).filter((grant) => grant.slug && grant.title);
  const labels = await profileFormLabels();
  const notice =
    query.welcome === "1"
      ? t("welcome")
      : query.password === "changed"
        ? t("passwordChanged")
        : query.saved === "1"
          ? t("saved")
          : null;
  const theme = themeSchema.safeParse(settings?.preferred_theme);
  // The reader's own avatar (public bucket). Stored with `Cache-Control: no-cache`, so a replaced
  // picture shows at once without a version parameter. (Readers may not select
  // `profiles.updated_at`: column grants, migration 2.)
  const avatarUrl = profile?.avatar_path
    ? supabase.storage.from("avatars").getPublicUrl(profile.avatar_path).data.publicUrl
    : null;

  return (
    <div className="max-w-md space-y-10">
      <section className="space-y-6">
        <AccountHeading title={t("title")} />
        {query.saved === "1" && theme.success ? <ApplySavedTheme theme={theme.data} /> : null}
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

      {profile ? (
        <section aria-labelledby="profile-heading" className="space-y-4">
          <h2 id="profile-heading" className={sectionHeading}>
            {t("profileTitle")}
          </h2>
          <ProfileForm locale={locale} displayName={profile.display_name} labels={labels} />
        </section>
      ) : null}

      {profile ? (
        <section aria-labelledby="avatar-heading" className="space-y-4">
          <h2 id="avatar-heading" className={sectionHeading}>
            {t("avatarTitle")}
          </h2>
          <AvatarForm locale={locale} avatarUrl={avatarUrl} labels={labels} />
        </section>
      ) : null}

      <section aria-labelledby="preferences-heading" className="space-y-4">
        <h2 id="preferences-heading" className={sectionHeading}>
          {t("preferencesTitle")}
        </h2>
        <PreferencesForm
          locale={locale}
          preferredLocale={settings?.preferred_locale === "en" ? "en" : "ne"}
          preferredTheme={theme.success ? theme.data : "system"}
          labels={labels}
        />
      </section>

      <section aria-labelledby="access-heading" className="space-y-4">
        <h2 id="access-heading" className={sectionHeading}>
          {tp("yourWorks")}
        </h2>
        {listedGrants.length > 0 ? (
          <ul className="space-y-2" data-testid="my-protected-works">
            {listedGrants.map((grant) => (
              <li key={grant.work_id}>
                {grant.current ? (
                  <AccountLink href={`/account/read/${grant.slug}`}>{grant.title}</AccountLink>
                ) : (
                  <span>
                    {grant.title} <span className="text-sm text-ink-muted">({tp("ended")})</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-muted">{tp("noWorks")}</p>
        )}
      </section>

      <section aria-labelledby="data-heading" className="space-y-4">
        <h2 id="data-heading" className={sectionHeading}>
          {t("dataTitle")}
        </h2>
        <p>{t("exportIntro")}</p>
        <p>
          {/* A file download, not a page: a plain link (no client-side navigation). */}
          <a
            href={`/${locale}/account/export`}
            download="account-export.json"
            data-testid="export-link"
            className="inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text"
          >
            {t("exportLink")}
          </a>
        </p>
      </section>

      <section aria-labelledby="delete-heading" className="space-y-4">
        <h2 id="delete-heading" className={sectionHeading}>
          {t("deleteTitle")}
        </h2>
        <p>{t("deleteIntro")}</p>
        <DeleteAccountForm locale={locale} labels={labels} />
      </section>
    </div>
  );
}
