import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Leave } from "@/components/system/Leave";
import { FORM_ICON, Icon } from "@/components/ui/Icon";
import { myProtectedWorks } from "@/features/access/reader-queries";
import { formOf } from "@/features/catalogue/catalogue";
import { cardArtFrom } from "@/features/catalogue/covers";
import { CardArtwork } from "@/components/literary/CardArtwork";
import { AccountShell } from "@/features/reader-auth/AccountShell";
import { accountReader } from "@/features/reader-auth/account-data";
import { ResumeLink } from "@/features/reading/ResumeLink";
import { textLang } from "@/features/reading/WorkText";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("protectedTitle") };
}

/**
 * The protected works this reader can open now (C7; valid access only, OD-10). Access that ended,
 * and works no longer in the catalogue, are not listed. Title, form, language, chapters and cover
 * are read with the reader's own session, so nothing appears here that the work's page would not
 * show them (myProtectedWorks).
 */
export default async function ProtectedWorksPage({
  params,
}: PageProps<"/[locale]/account/protected-works">) {
  const { locale } = await params;
  const reader = await accountReader();
  if (!reader) return <Leave to={`/${locale}/account/sign-in`} />;
  const works = await myProtectedWorks();
  const t = await getTranslations("Account");
  const tWork = await getTranslations("Work");
  const tReading = await getTranslations("Reading");
  return (
    <AccountShell locale={locale} reader={reader} section="protectedTitle">
      {works === null ? (
        <p role="alert">{t("failed")}</p>
      ) : works.length > 0 ? (
        <ul className="account-works" data-testid="my-protected-works">
          {works.map((work) => {
            const art = cardArtFrom(work.cover);
            const form = work.kind ? formOf(work.kind) : null;
            const facts = [
              form ? tWork(`form.${form}`) : null,
              work.lang ? tWork(work.lang === "ne" ? "langNe" : "langEn") : null,
              work.chapters.length > 1 ? tWork("chapters", { count: work.chapters.length }) : null,
            ].filter((fact) => fact !== null);
            const lang = work.lang ? textLang(work.lang) : undefined;
            return (
              <li key={work.id}>
                <span className="account-work-cover" data-art={art ? "" : undefined}>
                  {art ? (
                    <CardArtwork art={art} sizes="4.5rem" />
                  ) : (
                    <Icon name={form ? FORM_ICON[form] : "book"} className="site-icon" />
                  )}
                </span>
                <div className="account-work-text">
                  <Link href={`/account/read/${work.slug}`} className="account-work-title">
                    <span lang={lang}>{work.title}</span>
                  </Link>
                  <p className="field-hint">{facts.join(" · ")}</p>
                  <div className="account-work-go">
                    <ResumeLink
                      workId={work.id}
                      workSlug={work.slug!}
                      chapters={work.chapters}
                      basePath="/account/read"
                      label={tReading("continueReading")}
                      lang={lang}
                    />
                    {/* The row itself leads to the work; these words only say so. */}
                    <span aria-hidden="true" className="account-work-open">
                      {tReading("startReading")}
                    </span>
                  </div>
                </div>
                <Icon name="chevron" className="site-icon account-chevron" />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="empty-state" data-testid="no-protected-works">
          {t("noProtectedWorks")}
        </p>
      )}
    </AccountShell>
  );
}
