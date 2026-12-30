import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { accountReader, readerState } from "@/features/reader-auth/account-data";
import { AgeCard } from "@/features/terms/AgeCard";
import { ageQuestion, termsOffer } from "@/features/terms/data";
import { TermsCard } from "@/features/terms/TermsCard";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const [t, reader] = [await getTranslations("Terms"), await accountReader()];
  const age = reader !== null && (await readerState(reader.supabase)).age;
  return { title: t(age ? "ageTitle" : "title") };
}

/** The questions about the age and updated Terms on a page of their own: without script, or by a direct link. */
export default async function TermsPage({ params }: PageProps<"/[locale]/account/terms">) {
  const locale = (await params).locale === "en" ? "en" : "ne";
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const { age, terms } = await readerState(reader.supabase);
  if (age) {
    return (
      <div className="focused terms-page" data-account="" data-testid="age-page">
        <AgeCard question={await ageQuestion(locale)} locale={locale} />
      </div>
    );
  }
  const offer = terms ? await termsOffer(locale, terms) : null;
  if (offer) {
    return (
      <div className="focused terms-page" data-account="" data-testid="terms-page">
        <TermsCard offer={offer} locale={locale} />
      </div>
    );
  }
  const t = await getTranslations("Terms");
  return (
    <div className="focused" data-account="" data-testid="terms-none">
      <h1>{t("nothing")}</h1>
      <Link href="/account/privacy" className="scarlet-link">
        {t("history")}
      </Link>
    </div>
  );
}
