import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/ui/Icon";
import { Link } from "@/i18n/navigation";
import { shortDate } from "@/lib/i18n/dates";
import type { Completion } from "@/features/completion/completion";
import { textLang } from "./WorkText";

const FORM_OF_KIND: Record<string, "poetry" | "stories" | "writings" | "manga" | undefined> = {
  poem: "poetry",
  story: "stories",
  essay: "writings",
  pdf: "writings",
  manga: "manga",
  illustrated: "manga",
};

/**
 * The title opening of a reading page (Phase 7 P7-5, the approved specimens' work head): a way
 * back, the form and language, the title at the approved work-title size (D12: 44/30 px), the
 * author's subtitle, one quiet line of facts (day-month-year date in both languages, reading
 * time or chapters, the D5 status once set) and the short accent rule. Generous through space,
 * not larger type. Translation links (FR-19) sit inside the opening, under the facts.
 */
export async function ReadingHeader({
  kind,
  lang,
  title,
  subtitle,
  publishedAt,
  above,
  back,
  kicker,
  facts = [],
  completion = null,
  children,
  locale,
}: {
  kind: string;
  lang: string;
  title: string;
  subtitle?: string | null;
  publishedAt?: string;
  /** A line above the title (the admin preview's notice). */
  above?: ReactNode;
  /** The way back: the form's listing by default; a chapter goes back to its work. */
  back?: { href: string; label: string; lang?: string } | false;
  /** Replaces the form and language line (a chapter's number). */
  kicker?: string;
  /** Extra facts after the date (reading time, chapters), already localised. */
  facts?: readonly string[];
  /** D5: shown only once the author has set it (never before migration 18). */
  completion?: Completion | null;
  /** Translation links (FR-19). */
  children?: ReactNode;
  /** Interface language (the public locale, or "en" in the admin preview). */
  locale: "ne" | "en";
}) {
  const forms = await getTranslations({ locale, namespace: "Forms" });
  const reading = await getTranslations({ locale, namespace: "Reading" });
  const work = await getTranslations({ locale, namespace: "Work" });
  const form = FORM_OF_KIND[kind];
  const languageName =
    lang === "ne" ? work("langNe") : lang === "en" ? work("langEn") : reading("langMixed");
  const way =
    back === false
      ? null
      : (back ?? (form ? { href: `/${form}`, label: reading(`allForm.${form}`) } : null));
  const date = publishedAt ? shortDate(publishedAt, locale) : "";
  const line = [date ? reading("published", { date }) : "", ...facts].filter(Boolean);

  return (
    <header className="reading-head">
      {way ? (
        <p>
          <Link
            href={way.href}
            className="reading-back"
            lang={way.lang ? textLang(way.lang) : undefined}
          >
            <Icon name="left" className="site-icon" />
            {way.label}
          </Link>
        </p>
      ) : null}
      {above ? <div className="reading-above">{above}</div> : null}
      <p className="smallcaps reading-kicker">
        {kicker ?? (
          <>
            {form ? forms(`${form}.title`) : null}
            {form ? " · " : null}
            {reading("inLanguage", { lang: languageName })}
          </>
        )}
      </p>
      <h1 lang={textLang(lang)} className="reading-title text-work-title">
        {title}
      </h1>
      {subtitle ? (
        <p lang={textLang(lang)} className="reading-subtitle">
          {subtitle}
        </p>
      ) : null}
      {line.length > 0 || completion ? (
        <p className="reading-meta" data-testid="reading-meta">
          {line.map((part, index) => (
            <span key={index} className="reading-fact">
              {index > 0 ? <span aria-hidden="true">·</span> : null}
              {/* A space for the text and screen readers; the flex layout ignores it. */}
              {index > 0 ? " " : null}
              {part}
            </span>
          ))}
          {completion ? (
            <span className="reading-status" data-testid="completion-label">
              {reading(`completion.${completion}`)}
            </span>
          ) : null}
        </p>
      ) : null}
      {children}
      <span className="rule-accent" aria-hidden="true" />
    </header>
  );
}

/** The small closing mark after a work's text (decorative; named for screen readers). */
export async function EndMark({
  locale,
  label,
}: {
  locale: "ne" | "en";
  /** A visible closing line (D5: "The story ends here." after a completed work). */
  label?: string;
}) {
  const reading = await getTranslations({ locale, namespace: "Reading" });
  return (
    <div className="end-mark" data-testid="end-mark">
      <span className="end-mark-rule" aria-hidden="true" />
      {label ? (
        <p className="end-mark-label">{label}</p>
      ) : (
        <p className="sr-only">{reading("ending")}</p>
      )}
    </div>
  );
}
