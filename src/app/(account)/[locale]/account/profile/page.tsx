import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { initialOf } from "@/features/reader-auth/initial";
import { profileFormLabels } from "@/features/reader-auth/labels";
import { ProfileEditor } from "@/features/reader-auth/ProfileEditor";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("editProfile") };
}

/** The reader's name and picture, as a page of their own (owner, 2026-12-26). */
export default async function EditProfilePage({ params }: PageProps<"/[locale]/account/profile">) {
  const { locale } = await params;
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const t = await getTranslations("Account");
  return (
    <AccountShell locale={locale} reader={reader} section="profileTitle" title={t("editProfile")}>
      <ProfileEditor
        locale={locale}
        displayName={reader.displayName}
        initial={initialOf(reader.displayName)}
        hasAvatar={reader.hasAvatar}
        labels={await profileFormLabels()}
      />
    </AccountShell>
  );
}
