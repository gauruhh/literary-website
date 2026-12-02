import { getFormatter, getTranslations } from "next-intl/server";
import { textLang } from "./WorkText";

const FORM_OF_KIND: Record<string, "poetry" | "stories" | "writings" | "manga" | undefined> = {
  poem: "poetry",
  story: "stories",
  essay: "writings",
  manga: "manga",
  illustrated: "manga",
};

/** Title block of a reading page, in the current design (the full layouts are Phase 4). */
export async function ReadingHeader({
  kind,
  lang,
  title,
  subtitle,
  publishedAt,
  above,
  locale,
}: {
  kind: string;
  lang: string;
  title: string;
  subtitle?: string | null;
  publishedAt?: string;
  /** A line above the title (e.g. the work a chapter belongs to). */
  above?: React.ReactNode;
  /** Interface language (the public locale, or "en" in the admin preview). */
  locale: "ne" | "en";
}) {
  const forms = await getTranslations({ locale, namespace: "Forms" });
  const reading = await getTranslations({ locale, namespace: "Reading" });
  const work = await getTranslations({ locale, namespace: "Work" });
  const format = await getFormatter({ locale });
  const form = FORM_OF_KIND[kind];
  const languageName =
    lang === "ne" ? work("langNe") : lang === "en" ? work("langEn") : reading("langMixed");

  return (
    <header className="border-b border-ink pt-12 pb-8 sm:pt-16">
      <p className="smallcaps text-sm text-ink-muted">
        {form ? forms(`${form}.title`) : null}
        {form ? " · " : null}
        {reading("inLanguage", { lang: languageName })}
      </p>
      {above ? <div className="mt-3 text-ink-muted">{above}</div> : null}
      <h1
        lang={textLang(lang)}
        className="mt-3 text-[clamp(2.25rem,1.6rem+3vw,4rem)] leading-tight text-ink"
      >
        {title}
      </h1>
      {subtitle ? (
        <p lang={textLang(lang)} className="mt-3 font-display text-2xl text-ink-muted">
          {subtitle}
        </p>
      ) : null}
      {publishedAt ? (
        <p className="mt-4 text-sm text-ink-muted">
          {reading("published", {
            date: format.dateTime(new Date(publishedAt), { dateStyle: "long" }),
          })}
        </p>
      ) : null}
    </header>
  );
}
