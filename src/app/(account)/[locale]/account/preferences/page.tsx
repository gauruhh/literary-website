import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { profileFormLabels } from "@/features/reader-auth/labels";
import { PageNotice } from "@/features/reader-auth/page-parts";
import { ApplySavedTheme, PreferencesForm } from "@/features/reader-auth/profile-forms";
import { themeSchema } from "@/features/reader-auth/profile-schema";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("preferencesTitle") };
}

/** The language and theme this reader's account opens in, on every device (FR-18). */
export default async function PreferencesPage({
  params,
  searchParams,
}: PageProps<"/[locale]/account/preferences">) {
  const { locale } = await params;
  const saved = (await searchParams).saved === "1";
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const { data: settings } = await reader.supabase
    .from("profile_settings")
    .select("preferred_locale, preferred_theme")
    .eq("user_id", reader.userId)
    .maybeSingle();
  const theme = themeSchema.safeParse(settings?.preferred_theme);
  const t = await getTranslations("Account");
  return (
    <AccountShell
      locale={locale}
      reader={reader}
      section="preferencesTitle"
      notice={saved ? <PageNotice testId="account-notice">{t("saved")}</PageNotice> : null}
    >
      {saved && theme.success ? <ApplySavedTheme theme={theme.data} /> : null}
      <p className="account-lead">{t("preferencesHint")}</p>
      <PreferencesForm
        locale={locale}
        preferredLocale={settings?.preferred_locale === "en" ? "en" : "ne"}
        preferredTheme={theme.success ? theme.data : "system"}
        labels={await profileFormLabels()}
      />
    </AccountShell>
  );
}
