import type { ReactNode } from "react";
import {
  COLLECTIONS,
  REACTIONS,
  WORKS,
  num,
  shortDate,
  strings,
  type Art,
  type Collection,
  type Form,
  type Lang,
  type Theme,
  type View,
  type Work,
} from "./content";

/*
 * Shared parts of the P7-1 specimens: server-rendered HTML and inline SVG only, no client
 * JavaScript (reading pages have 1 KB of JS headroom). Links move between specimen pages, so the
 * preview can be browsed with the theme and language switches.
 */

export type Ctx = { lang: Lang; theme: Theme };

export const href = (ctx: Ctx, view: View, over: Partial<Ctx> = {}) =>
  `/specimen/${over.lang ?? ctx.lang}/${over.theme ?? ctx.theme}/${view}`;

const FORM_VIEW: Record<Form, View> = {
  poetry: "poetry",
  stories: "stories",
  writings: "writings",
  manga: "manga",
};
const WORK_VIEW: Record<Form, View> = {
  poetry: "poem",
  stories: "story",
  writings: "writing",
  manga: "manga-work",
};
export const workView = (w: Work): View =>
  w.protected ? "protected" : w.imageOnly ? "image-only" : WORK_VIEW[w.form];
export const formView = (f: Form) => FORM_VIEW[f];

/* ── Icons: simple outline symbols (24 px grid, 1.5 px stroke) ──────────────────────────── */

const ICONS = {
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.6-1.9L20 20",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-13v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4",
  mail: "M3.5 6.5h17v11h-17Zm0 0 8.5 6.5 8.5-6.5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5",
  menu: "M4 8h16M8 13h12M4 18h16",
  arrow: "M7 17 17 7m-8 0h8v8",
  right: "M5 12h14m-5-5 5 5-5 5",
  left: "M19 12H5m5-5-5 5 5 5",
  feather: "M5 19 15 9m4-4c-6 0-10 3-12 9l-1 5 5-1c6-2 9-6 9-12l-1-1ZM9 15h5",
  book: "M3 6c3-1.5 6-1.5 9 0v13c-3-1.5-6-1.5-9 0V6Zm18 0c-3-1.5-6-1.5-9 0v13c3-1.5 6-1.5 9 0V6Z",
  pen: "M4 20h7M15 5l4 4L9 19H5v-4L15 5Z",
  panels: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6zM12 15v2",
  comment: "M4 5h16v11H9l-5 4V5Z",
  shelf: "M5 4v16M9 4v16M13 5l4 15M3 20h18",
  globe:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-9-9h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9Z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v6m0-9v.5",
  close: "m6 6 12 12M18 6 6 18",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg
      className={`sp-icon ${className}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export const FORM_ICON: Record<Form, IconName> = {
  poetry: "feather",
  stories: "book",
  writings: "pen",
  manga: "panels",
};

/* ── Identity placeholder (no logo or signature asset is designed here: owner to supply) ─── */

export function MarkPlaceholder({ large = false }: { large?: boolean }) {
  return (
    <span className={`sp-mark ${large ? "sp-mark-lg" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" />
      </svg>
    </span>
  );
}

/* ── Header and footer ──────────────────────────────────────────────────────────────────── */

export function Header({ ctx, view, active }: { ctx: Ctx; view: View; active?: Form | "search" }) {
  const t = strings(ctx.lang);
  const forms: Form[] = ["poetry", "stories", "writings", "manga"];
  const otherLang = ctx.lang === "ne" ? "en" : "ne";
  const otherTheme = ctx.theme === "light" ? "dark" : "light";
  return (
    <header className="sp-header">
      <div className="sp-header-row">
        <a className="sp-logo" href={href(ctx, "home")} aria-label={`${t.siteName} — ${t.home}`}>
          <MarkPlaceholder />
        </a>
        <nav className="sp-nav" aria-label={t.exploreLabel}>
          <ul>
            {forms.map((f) => (
              <li key={f}>
                <a href={href(ctx, FORM_VIEW[f])} aria-current={active === f ? "page" : undefined}>
                  {t.forms[f]}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="sp-tools">
          <a
            className="sp-tool sp-tool-search"
            href={href(ctx, "search")}
            aria-current={active === "search" ? "page" : undefined}
          >
            <span className="sp-tool-text">{t.search}</span>
            <Icon name="search" />
          </a>
          <details className="sp-menu">
            <summary className="sp-tool" aria-label={t.menu}>
              <Icon name="menu" />
            </summary>
            <ul>
              {forms.map((f) => (
                <li key={f}>
                  <a href={href(ctx, FORM_VIEW[f])}>
                    <Icon name={FORM_ICON[f]} />
                    {t.forms[f]}
                  </a>
                </li>
              ))}
            </ul>
          </details>
          <a
            className="sp-tool sp-lang"
            href={href(ctx, view, { lang: otherLang })}
            hrefLang={otherLang}
          >
            <span className="sp-visually-hidden">{t.language}: </span>
            <span lang="ne">ने</span>/<span lang="en">EN</span>
          </a>
          <a
            className="sp-tool"
            href={href(ctx, view, { theme: otherTheme })}
            aria-label={ctx.theme === "light" ? t.themeToDark : t.themeToLight}
          >
            <Icon name={ctx.theme === "light" ? "moon" : "sun"} />
          </a>
          <a
            className="sp-tool"
            href={href(ctx, "account")}
            aria-label={t.account}
            aria-current={view === "account" ? "page" : undefined}
          >
            {view === "account" ? (
              // Signed-in state (the reference's avatar placement): the reader's picture, here a
              // placeholder initial, replaces the account icon.
              <span className="sp-avatar sp-avatar-sm" aria-hidden="true">
                R
              </span>
            ) : (
              <Icon name="user" />
            )}
          </a>
        </div>
      </div>
    </header>
  );
}

export function Footer({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  const forms: Form[] = ["poetry", "stories", "writings", "manga"];
  return (
    <footer className="sp-footer">
      <div className="sp-footer-inner">
        <MarkPlaceholder large />
        <p className="sp-footer-name">{t.siteName}</p>
        <p className="sp-footer-tagline">{t.tagline}</p>
        <hr />
        <p className="sp-kicker">{t.exploreLabel}</p>
        <ul className="sp-footer-links">
          {forms.map((f) => (
            <li key={f}>
              <a href={href(ctx, FORM_VIEW[f])}>{t.forms[f]}</a>
            </li>
          ))}
          <li>
            <a href={href(ctx, "collection")}>{t.collectionsShort}</a>
          </li>
        </ul>
        <ul className="sp-footer-small">
          {/* Destinations not built yet: shown for layout only (owner decision pending). */}
          <li>{t.about}</li>
          <li>{t.contact}</li>
          <li>{t.privacy}</li>
          <li>{t.terms}</li>
        </ul>
        <p className="sp-footer-copy">
          © {num(2026, ctx.lang)} {t.siteName}. {t.rights}
        </p>
      </div>
    </footer>
  );
}

/* ── Placeholder artwork (fabricated; fixed artwork colours, unchanged by the theme) ────── */

export function Artwork({
  art,
  label,
  portrait = false,
  className = "",
}: {
  art: Exclude<Art, "none">;
  label: string;
  portrait?: boolean;
  className?: string;
}) {
  const vb = portrait ? "0 0 300 420" : "0 0 400 260";
  const w = portrait ? 300 : 400;
  const h = portrait ? 420 : 260;
  return (
    <svg
      className={`sp-art sp-art-${art} ${className}`}
      viewBox={vb}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect className="a0" width={w} height={h} />
      {art === "hills" ? (
        <>
          <circle className="a3" cx={w * 0.72} cy={h * 0.28} r={h * 0.12} />
          <path
            className="a1"
            d={`M0 ${h * 0.7} Q${w * 0.3} ${h * 0.45} ${w * 0.6} ${h * 0.7} T${w} ${h * 0.6} V${h} H0Z`}
          />
          <path
            className="a2"
            d={`M0 ${h * 0.85} Q${w * 0.4} ${h * 0.65} ${w} ${h * 0.82} V${h} H0Z`}
          />
        </>
      ) : null}
      {art === "circle" ? (
        <>
          <circle className="a1" cx={w / 2} cy={h / 2} r={h * 0.34} />
          <circle className="a4" cx={w / 2} cy={h / 2} r={h * 0.27} />
          <path
            className="line"
            d={`M${w / 2} ${h / 2}V${h * 0.28}M${w / 2} ${h / 2}l${h * 0.15} ${h * 0.09}`}
          />
        </>
      ) : null}
      {art === "window" ? (
        <>
          <rect className="a1" x={w * 0.3} y={h * 0.16} width={w * 0.4} height={h * 0.68} />
          <rect className="a3" x={w * 0.34} y={h * 0.21} width={w * 0.32} height={h * 0.58} />
          <path
            className="line"
            d={`M${w / 2} ${h * 0.21}V${h * 0.79}M${w * 0.34} ${h / 2}H${w * 0.66}`}
          />
          <circle className="a5" cx={w * 0.58} cy={h * 0.34} r={h * 0.05} />
        </>
      ) : null}
      {art === "panels" ? (
        <>
          <rect className="a3" x="18" y="18" width={w * 0.55 - 18} height={h * 0.45 - 18} />
          <rect
            className="a1"
            x={w * 0.55 + 8}
            y="18"
            width={w * 0.45 - 26}
            height={h * 0.45 - 18}
          />
          <rect className="a4" x="18" y={h * 0.45 + 8} width={w - 36} height={h * 0.55 - 26} />
          <circle className="a5" cx={w * 0.3} cy={h * 0.72} r={h * 0.08} />
          <path
            className="line"
            d={`M${w * 0.62} ${h * 0.62}q${w * 0.1} -${h * 0.06} ${w * 0.2} 0`}
          />
        </>
      ) : null}
    </svg>
  );
}

/** A book-like typographic cover for works and collections without artwork. */
export function TypeCover({
  title,
  lang,
  tone = 1,
  small = false,
}: {
  title: string;
  lang: Lang;
  tone?: 1 | 2 | 3;
  small?: boolean;
}) {
  return (
    <span className={`sp-cover sp-cover-${tone} ${small ? "sp-cover-sm" : ""}`} aria-hidden="true">
      <span className="sp-cover-frame">
        <span className="sp-cover-title" lang={lang}>
          {small ? "" : title}
        </span>
        <span className="sp-cover-rule" />
      </span>
    </span>
  );
}

/* ── Metadata ───────────────────────────────────────────────────────────────────────────── */

/**
 * Display headings with one italic word, as in the references ("Continue *reading*."). The
 * word is marked with asterisks in the English strings only: Devanagari has no italic.
 */
export function Emph({ text }: { text: string }) {
  const parts = text.split(/\*([^*]+)\*/);
  return <>{parts.map((part, i) => (i % 2 === 1 ? <em key={i}>{part}</em> : part))}</>;
}

/** Plain text of a display heading (for accessible names), without the italic markers. */
export const plain = (text: string) => text.replace(/\*/g, "");

export function workMeta(w: Work, ctx: Ctx, withDate = true) {
  const t = strings(ctx.lang);
  const parts: string[] = [];
  if (w.imageOnly) parts.push(`${t.illustrated} · ${t.imagesN(num(w.images ?? 1, ctx.lang))}`);
  else if (w.form === "manga" && w.chapters) parts.push(t.chaptersN(num(w.chapters, ctx.lang)));
  else if (w.chapters) parts.push(t.chaptersN(num(w.chapters, ctx.lang)));
  else if (w.minutes) parts.push(t.minRead(num(w.minutes, ctx.lang)));
  if (withDate) parts.push(shortDate(w.date[ctx.lang], ctx.lang));
  return parts.join(" · ");
}

export function Kicker({ children, accent = false }: { children: ReactNode; accent?: boolean }) {
  return <p className={`sp-kicker ${accent ? "sp-kicker-accent" : ""}`}>{children}</p>;
}

export function LockNote({ ctx }: { ctx: Ctx }) {
  return (
    <span className="sp-lock">
      <Icon name="lock" />
      {strings(ctx.lang).protectedWork}
    </span>
  );
}

/* ── Cards ──────────────────────────────────────────────────────────────────────────────── */

export function Tile({ w, ctx }: { w: Work; ctx: Ctx }) {
  const t = strings(ctx.lang);
  return (
    <article className="sp-tile">
      <a href={href(ctx, workView(w))} className="sp-card-link">
        <span className="sp-tile-art">
          {w.art !== "none" && !w.protected ? (
            <Artwork art={w.art} label="" />
          ) : (
            <span className="sp-tile-type" lang={w.lang}>
              {w.title}
              <span className="sp-rule-short" />
            </span>
          )}
        </span>
        <Kicker>{t.formSingular[w.form]}</Kicker>
        <h3 className="sp-tile-title" lang={w.lang}>
          {w.title}
        </h3>
      </a>
      <p className="sp-meta">
        {workMeta(w, ctx)}
        {w.protected ? <LockNote ctx={ctx} /> : null}
      </p>
    </article>
  );
}

export function IndexRow({
  w,
  ctx,
  n,
  formOnly = false,
}: {
  w: Work;
  ctx: Ctx;
  n?: number;
  formOnly?: boolean;
}) {
  const t = strings(ctx.lang);
  return (
    <li className="sp-index-row">
      {n !== undefined ? (
        <span className="sp-index-n">
          {num(n, ctx.lang).padStart(2, ctx.lang === "ne" ? "०" : "0")}
        </span>
      ) : null}
      <a href={href(ctx, workView(w))} className="sp-index-title" lang={w.lang}>
        {w.title}
      </a>
      <span className="sp-meta">
        {formOnly ? t.formSingular[w.form] : workMeta(w, ctx)}
        {w.protected ? <LockNote ctx={ctx} /> : null}
      </span>
      <Icon name="arrow" className="sp-arrow" />
    </li>
  );
}

export function BookCard({ w, ctx }: { w: Work; ctx: Ctx }) {
  const t = strings(ctx.lang);
  return (
    <article className="sp-book">
      <TypeCover title={w.title} lang={w.lang} tone={w.lang === "ne" ? 2 : 1} small />
      <div>
        <Kicker>{t.formSingular[w.form]}</Kicker>
        <h3 className="sp-book-title" lang={w.lang}>
          <a href={href(ctx, workView(w))} className="sp-card-link">
            {w.title}
          </a>
        </h3>
        <p className="sp-meta">{workMeta(w, ctx, false)}</p>
      </div>
      <Icon name="arrow" className="sp-arrow" />
    </article>
  );
}

export function CollectionCard({
  c,
  ctx,
  shelf = false,
}: {
  c: Collection;
  ctx: Ctx;
  shelf?: boolean;
}) {
  const t = strings(ctx.lang);
  return (
    <article className={shelf ? "sp-shelf-item" : "sp-collection-card"}>
      <TypeCover title={c.title} lang={c.lang} tone={c.tone} small={!shelf} />
      <div>
        <Kicker>
          <span className="sp-nowrap">
            {t.forms[c.form]} ·{" "}
            {c.kind === "series"
              ? ctx.lang === "ne"
                ? "शृङ्खला"
                : "Series"
              : ctx.lang === "ne"
                ? "सङ्ग्रह"
                : "Collection"}
          </span>
        </Kicker>
        <h3 lang={c.lang}>
          <a href={href(ctx, "collection")} className="sp-card-link">
            {c.title}
          </a>
        </h3>
        <p className="sp-meta">{t.worksN(num(c.count, ctx.lang))}</p>
      </div>
      {shelf ? null : <Icon name="arrow" className="sp-arrow" />}
    </article>
  );
}

/**
 * The reference's collection card: a full-width block in the collection's cover colour (artwork
 * colours, the same in both themes), the title inside, the count below and a book outline.
 */
export function CollectionBar({ c, ctx }: { c: Collection; ctx: Ctx }) {
  const t = strings(ctx.lang);
  const kind = c.kind === "series" ? (ctx.lang === "ne" ? "शृङ्खला" : "Series") : t.collectionsShort;
  return (
    <article className={`sp-collection-bar sp-cover-${c.tone}`}>
      <h3 lang={c.lang}>
        <a href={href(ctx, "collection")} className="sp-card-link">
          {c.title}
          <span className="sp-visually-hidden">
            {" "}
            ({t.forms[c.form]}, {kind})
          </span>
        </a>
      </h3>
      <p>{t.worksN(num(c.count, ctx.lang))}</p>
      <span className="sp-collection-bar-book" aria-hidden="true" />
    </article>
  );
}

export function SectionHead({ title, action }: { title: ReactNode; action?: ReactNode }) {
  return (
    <div className="sp-section-head">
      <h2>{title}</h2>
      {action}
    </div>
  );
}

export function FormHeading({ form, ctx }: { form: Form; ctx: Ctx }) {
  const t = strings(ctx.lang);
  const other = ctx.lang === "ne" ? "en" : "ne";
  return (
    <div className="sp-form-heading">
      <Icon name={FORM_ICON[form]} className="sp-form-icon" />
      <div>
        <h1>{t.forms[form]}</h1>
        <p className="sp-form-other" lang={other}>
          {t.formsOther[form]}
        </p>
      </div>
      <p className="sp-intro">{t.intro[form]}</p>
      <span className="sp-rule-short" />
    </div>
  );
}

/* ── Translation line (O15): about the work, unlike the interface language switch ────────── */

export function TranslationLine({
  ctx,
  partnerLang,
  title,
}: {
  ctx: Ctx;
  partnerLang: Lang;
  title: string;
}) {
  const t = strings(ctx.lang);
  return (
    <p className="sp-translation">
      <Icon name="globe" />
      <span>{t.translation}:</span>{" "}
      <a href={href(ctx, "poem")} lang={partnerLang} hrefLang={partnerLang}>
        <span className="sp-translation-lang">{partnerLang === "ne" ? "नेपाली" : "English"}</span> —{" "}
        {title}
      </a>
    </p>
  );
}

/* ── The shared ending of a completed work ─────────────────────────────────────────────── */

export function Ending({
  ctx,
  form,
  current,
  guestPrompt = false,
  series = true,
  partOf,
  endMark = true,
}: {
  ctx: Ctx;
  form: Form;
  current: string;
  guestPrompt?: boolean;
  series?: boolean;
  partOf?: Collection;
  endMark?: boolean;
}) {
  const t = strings(ctx.lang);
  const others = WORKS.filter((w) => w.form === form && w.slug !== current && !w.imageOnly).slice(
    0,
    2,
  );
  const counts = [3, 0, 1, 2, 0];
  return (
    <>
      <div className="sp-reading sp-ending">
        {endMark ? (
          // The reference ends a work with the short scarlet rule alone.
          <p className="sp-end-mark sp-end-mark-plain" aria-hidden="true">
            <span />
          </p>
        ) : null}
        <section className="sp-reactions" aria-labelledby="sp-reactions-h">
          <h2 id="sp-reactions-h" className="sp-kicker">
            {t.reactions}
          </h2>
          <ul>
            {REACTIONS.map((r, i) => (
              <li key={r.id}>
                <button
                  type="button"
                  className="sp-reaction"
                  aria-pressed={i === 0 && guestPrompt === false ? "true" : "false"}
                  aria-label={`${r[ctx.lang]}: ${num(counts[i]!, ctx.lang)}`}
                  title={r[ctx.lang]}
                >
                  <span className="sp-emoji" aria-hidden="true">
                    {r.emoji}
                  </span>
                  <span className="sp-count" aria-hidden="true">
                    {num(counts[i]!, ctx.lang)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="sp-comments" aria-labelledby="sp-comments-h">
          <div className="sp-comments-head">
            <h2 id="sp-comments-h">
              <Icon name="comment" />
              {t.comments}
            </h2>
            <span className="sp-meta">{num(1, ctx.lang)}</span>
          </div>
          <label className="sp-comment-field">
            <span className="sp-visually-hidden">{t.writeComment}</span>
            <textarea rows={1} placeholder={t.writeComment} />
          </label>
          {guestPrompt ? (
            <div className="sp-guest" role="group" aria-labelledby="sp-guest-h">
              <h3 id="sp-guest-h">{t.join}</h3>
              <p>{t.joinText}</p>
              <a className="sp-button" href={href(ctx, "sign-in")}>
                {t.createAccount}
              </a>
              <a className="sp-button sp-button-quiet" href={href(ctx, "sign-in")}>
                {t.signIn}
              </a>
              <p className="sp-meta">{t.continueGuest}</p>
            </div>
          ) : null}
          <ol className="sp-comment-list">
            <li>
              <span className="sp-avatar" aria-hidden="true">
                R
              </span>
              <div>
                <p className="sp-comment-by">
                  <span>{ctx.lang === "ne" ? "नमुना पाठक" : "Placeholder reader"}</span>
                  <span className="sp-meta"> · {WORKS[0]!.date[ctx.lang]}</span>
                </p>
                <p>
                  {ctx.lang === "ne" ? "नमुना प्रतिक्रिया (placeholder)।" : "A placeholder comment."}
                </p>
              </div>
            </li>
          </ol>
        </section>
        {series ? (
          <nav className="sp-series-nav" aria-label={t.fromSeries}>
            <div>
              <Kicker>{t.fromSeries}</Kicker>
              <a href={href(ctx, "collection")} lang={COLLECTIONS[0]!.lang}>
                {COLLECTIONS[0]!.title}
              </a>
              <a className="sp-small-link sp-view-all" href={href(ctx, "collection")}>
                {t.viewAllInSeries(num(COLLECTIONS[0]!.count, ctx.lang))} <Icon name="right" />
              </a>
            </div>
            <div>
              <p className="sp-meta">
                <Icon name="left" /> {t.previous}
              </p>
              <a href={href(ctx, "poem")} lang="en">
                Placeholder poem two
              </a>
            </div>
          </nav>
        ) : null}
        {partOf ? (
          <aside className="sp-part-of" aria-labelledby="sp-part-of-h">
            <p id="sp-part-of-h" className="sp-kicker">
              {t.partOf}
            </p>
            <a href={href(ctx, "collection")} className="sp-part-of-link">
              <Icon name="book" />
              <span>
                <span className="sp-part-of-title" lang={partOf.lang}>
                  {partOf.title}
                </span>
                <span className="sp-meta">{t.viewCollection}</span>
              </span>
              <Icon name="arrow" className="sp-arrow" />
            </a>
          </aside>
        ) : null}
      </div>
      {others.length > 0 ? (
        <section className="sp-wide sp-continue" aria-labelledby="sp-continue-h">
          <h2 id="sp-continue-h" className="sp-display-2">
            <Emph text={t.continueReading} />
          </h2>
          <p className="sp-intro">{t.continueSub}</p>
          <div className="sp-continue-grid">
            {others.map((w) => (
              <article key={w.slug} className="sp-continue-card">
                <Kicker>{t.formSingular[w.form]}</Kicker>
                <h3 lang={w.lang}>
                  <a href={href(ctx, workView(w))} className="sp-card-link">
                    {w.title}
                  </a>
                </h3>
                <p className="sp-meta">{workMeta(w, ctx, false)}</p>
                <Icon name="arrow" className="sp-arrow" />
              </article>
            ))}
          </div>
          <p className="sp-explore-links">
            <a className="sp-button sp-button-quiet" href={href(ctx, FORM_VIEW[form])}>
              <Icon name={FORM_ICON[form]} />
              {t.exploreAll[form]}
            </a>
            <a className="sp-text-link" href={href(ctx, "search")}>
              <Icon name="search" />
              {t.searchFor}
            </a>
          </p>
        </section>
      ) : null}
    </>
  );
}

export function SpecimenNote({ children }: { children: ReactNode }) {
  return (
    <aside className="sp-note" aria-label="Specimen note">
      {children}
    </aside>
  );
}
