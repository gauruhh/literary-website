import type { ReactNode } from "react";
import { LiteraryText, type LiteraryTextLabels } from "@/lib/content/doc/render";
import type { LiteraryDoc } from "@/lib/content/doc/model";
import {
  CHAPTERS,
  COLLECTIONS,
  POEM_EN,
  POEM_NE,
  PROSE_EN,
  PROSE_NE,
  REACTIONS,
  WORKS,
  byForm,
  num,
  strings,
  type Collection,
  type Form,
  type View,
  type Work,
} from "./content";
import {
  Artwork,
  BookCard,
  CollectionBar,
  CollectionCard,
  Emph,
  Ending,
  FORM_ICON,
  FormHeading,
  Icon,
  IndexRow,
  Kicker,
  LockNote,
  SectionHead,
  SpecimenNote,
  Tile,
  TranslationLine,
  TypeCover,
  formView,
  href,
  workMeta,
  workView,
  type Ctx,
} from "./parts";

/*
 * The P7-1 specimen pages, in the direction of the owner's design references
 * (docs/design/, 2026-12-14). Fabricated content only (content.ts).
 */

const labels = (ctx: Ctx): LiteraryTextLabels =>
  ctx.lang === "ne"
    ? {
        notes: "टिप्पणीहरू",
        backToText: (n) => `पाठमा फर्कनुहोस् (टिप्पणी ${n})`,
        noteReference: (n) => `टिप्पणी ${n}`,
      }
    : {
        notes: "Notes",
        backToText: (n) => `Back to the text (note ${n})`,
        noteReference: (n) => `Note ${n}`,
      };

const verseDoc = (text: string): LiteraryDoc => ({
  type: "doc",
  content: [{ type: "verse", content: [{ type: "text", text }] }],
});

const EMPHASIS = "emphasised phrase";

const proseDoc = (paragraphs: string[], note = false): LiteraryDoc => ({
  type: "doc",
  content: paragraphs.map((p, i) => ({
    type: "paragraph" as const,
    content:
      note && i === 1 && p.includes(EMPHASIS)
        ? [
            // The placeholder's own words, italicised where they occur: nothing added or lost.
            { type: "text" as const, text: p.slice(0, p.indexOf(EMPHASIS)) },
            {
              type: "text" as const,
              text: EMPHASIS,
              marks: [{ type: "italic" as const }],
            },
            { type: "text" as const, text: p.slice(p.indexOf(EMPHASIS) + EMPHASIS.length) },
            {
              type: "footnote" as const,
              attrs: { note: "A placeholder note, to test the notes list." },
            },
          ]
        : [{ type: "text" as const, text: p }],
  })),
});

const work = (slug: string): Work => WORKS.find((w) => w.slug === slug)!;

function WorkHeader({
  w,
  ctx,
  translation,
  collection,
}: {
  w: Work;
  ctx: Ctx;
  translation?: ReactNode;
  collection?: Collection;
}) {
  const t = strings(ctx.lang);
  return (
    <header className="sp-work-head">
      <a className="sp-back" href={href(ctx, formView(w.form))}>
        <Icon name="left" />
        {t.back[w.form]}
      </a>
      <Kicker>
        {t.formSingular[w.form]} · {t.writtenIn[w.lang]}
      </Kicker>
      <h1 className="sp-work-title" lang={w.lang}>
        {w.title}
      </h1>
      <p className="sp-meta">
        {w.date[ctx.lang]} · {workMeta(w, ctx, false)}
      </p>
      {collection ? (
        <p className="sp-meta sp-from">
          <Icon name="book" />
          {t.fromCollection}{" "}
          <a href={href(ctx, "collection")} lang={collection.lang}>
            {collection.title}
          </a>
        </p>
      ) : null}
      {translation}
      <span className="sp-rule-short" />
    </header>
  );
}

/* ── Home ───────────────────────────────────────────────────────────────────────────────── */

function Home({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  const forms: Form[] = ["poetry", "stories", "writings", "manga"];
  const favourites = [WORKS[4]!, WORKS[7]!, WORKS[9]!];
  return (
    <>
      <section className="sp-hero">
        <Kicker>{t.kicker}</Kicker>
        <p className="sp-hero-title">{t.siteName}.</p>
        <p className="sp-hero-tagline">{t.tagline}</p>
        <span className="sp-rule-short sp-rule-center" />
      </section>
      <section className="sp-wide" aria-labelledby="h-recent">
        <SectionHead
          title={<span id="h-recent">{t.recent}</span>}
          action={
            <a className="sp-text-link" href={href(ctx, "search")}>
              {t.viewAll} <Icon name="right" />
            </a>
          }
        />
        <div className="sp-tiles">
          {WORKS.slice(0, 4).map((w) => (
            <Tile key={w.slug} w={w} ctx={ctx} />
          ))}
        </div>
      </section>
      <section className="sp-wide" aria-labelledby="h-fav">
        <div className="sp-favourites">
          <div className="sp-favourites-intro">
            <Kicker accent>{ctx.lang === "ne" ? "लेखकले छानेका" : "Personally selected"}</Kicker>
            <h2 id="h-fav" className="sp-display-2 sp-fav-title">
              <Emph text={t.favourites} />
            </h2>
            <p className="sp-intro">{t.favouritesIntro}</p>
            <SpecimenNote>{t.favouritesNote}</SpecimenNote>
          </div>
          <ol className="sp-index">
            {favourites.map((w, i) => (
              <IndexRow key={w.slug} w={w} ctx={ctx} n={i + 1} formOnly />
            ))}
          </ol>
        </div>
      </section>
      <section className="sp-wide" aria-labelledby="h-browse">
        <SectionHead title={<span id="h-browse">{t.browse}</span>} />
        <ul className="sp-browse">
          {forms.map((f) => (
            <li key={f}>
              <a href={href(ctx, formView(f))} className="sp-card-link">
                <Icon name={FORM_ICON[f]} className="sp-browse-icon" />
                <span className="sp-browse-name">{t.forms[f]}</span>
                <span className="sp-browse-other" lang={ctx.lang === "ne" ? "en" : "ne"}>
                  {t.formsOther[f]}
                </span>
              </a>
              <Icon name="arrow" className="sp-arrow" />
            </li>
          ))}
        </ul>
      </section>
      <Collections ctx={ctx} />
    </>
  );
}

function Collections({ ctx, form }: { ctx: Ctx; form?: Form }) {
  const t = strings(ctx.lang);
  const list = form ? COLLECTIONS.filter((c) => c.form === form) : COLLECTIONS;
  if (list.length === 0) return null; // Empty sections are hidden, never filled.
  return (
    <section className="sp-wide" aria-labelledby="h-collections">
      <SectionHead
        title={<span id="h-collections">{t.collections}</span>}
        action={
          form ? undefined : (
            <a className="sp-text-link" href={href(ctx, "collection")}>
              {t.exploreCollections} <Icon name="right" />
            </a>
          )
        }
      />
      <div className="sp-collection-bars">
        {list.map((c) => (
          <CollectionBar key={c.slug} c={c} ctx={ctx} />
        ))}
      </div>
    </section>
  );
}

/* ── Catalogues ─────────────────────────────────────────────────────────────────────────── */

function Feature({ w, ctx, artSide }: { w: Work; ctx: Ctx; artSide: "start" | "end" | "none" }) {
  const t = strings(ctx.lang);
  return (
    <article className={`sp-feature sp-feature-${artSide}`}>
      {artSide !== "none" ? (
        <div className="sp-feature-art">
          {w.art !== "none" ? (
            <Artwork
              art={w.art}
              label={ctx.lang === "ne" ? "नमुना चित्र" : "Placeholder artwork"}
              portrait={w.form === "manga"}
            />
          ) : (
            <TypeCover title={w.title} lang={w.lang} tone={2} />
          )}
        </div>
      ) : null}
      <div className="sp-feature-text">
        <Kicker accent>{t.latest[w.form]}</Kicker>
        <h3 className="sp-feature-title" lang={w.lang}>
          {w.title}
        </h3>
        <p className="sp-feature-desc" lang={w.lang}>
          {w.description}
        </p>
        <p className="sp-meta">{workMeta(w, ctx)}</p>
        <a className="sp-button" href={href(ctx, workView(w))}>
          {t.read} <Icon name="right" />
        </a>
      </div>
    </article>
  );
}

function Catalogue({ ctx, form }: { ctx: Ctx; form: Form }) {
  const t = strings(ctx.lang);
  const [latest, ...rest] = byForm(form);
  return (
    <>
      <div className="sp-wide">
        <FormHeading form={form} ctx={ctx} />
      </div>
      {latest ? (
        <section className="sp-wide" aria-label={t.latest[form]}>
          <Feature
            w={latest}
            ctx={ctx}
            artSide={
              form === "stories" || form === "manga"
                ? "start"
                : form === "writings"
                  ? "end"
                  : "none"
            }
          />
        </section>
      ) : null}
      {rest.length > 0 ? (
        <section className="sp-wide" aria-labelledby="h-explore">
          <SectionHead title={<span id="h-explore">{t.explore[form]}</span>} />
          {form === "stories" ? (
            <div className="sp-books">
              {rest.map((w) => (
                <BookCard key={w.slug} w={w} ctx={ctx} />
              ))}
            </div>
          ) : form === "writings" ? (
            <div className="sp-entries">
              {rest.map((w) => (
                <article key={w.slug} className="sp-entry">
                  <Kicker>{w.imageOnly ? t.illustrated : t.formSingular[w.form]}</Kicker>
                  <h3 lang={w.lang}>
                    <a href={href(ctx, workView(w))} className="sp-card-link">
                      {w.title}
                    </a>
                  </h3>
                  <p className="sp-entry-desc" lang={w.lang}>
                    {w.description}
                  </p>
                  <p className="sp-meta">{workMeta(w, ctx)}</p>
                  <Icon name="arrow" className="sp-arrow" />
                </article>
              ))}
            </div>
          ) : form === "manga" ? (
            <div className="sp-covers">
              {rest.map((w) => (
                <article key={w.slug} className="sp-cover-card">
                  <a href={href(ctx, workView(w))} className="sp-card-link">
                    <span className="sp-cover-art">
                      {w.art !== "none" ? (
                        <Artwork art={w.art} label="" portrait />
                      ) : (
                        <TypeCover title={w.title} lang={w.lang} tone={3} />
                      )}
                    </span>
                    <h3 lang={w.lang}>{w.title}</h3>
                  </a>
                  <p className="sp-meta">{workMeta(w, ctx)}</p>
                </article>
              ))}
            </div>
          ) : (
            <ol className="sp-index sp-index-wide">
              {rest.map((w, i) => (
                <IndexRow key={w.slug} w={w} ctx={ctx} n={i + 1} />
              ))}
            </ol>
          )}
        </section>
      ) : null}
      <Collections ctx={ctx} form={form} />
    </>
  );
}

/* ── Reading pages ──────────────────────────────────────────────────────────────────────── */

function Poem({ ctx }: { ctx: Ctx }) {
  const w = work("placeholder-poem-one");
  return (
    <>
      <article className="sp-reading">
        <WorkHeader
          w={w}
          ctx={ctx}
          translation={
            <TranslationLine ctx={ctx} partnerLang="en" title="Placeholder poem one (English)" />
          }
        />
        <div className="sp-text">
          <LiteraryText doc={verseDoc(POEM_NE)} lang="ne" labels={labels(ctx)} />
        </div>
        <div className="sp-text">
          <LiteraryText doc={verseDoc(POEM_EN)} lang="en" labels={labels(ctx)} idPrefix="en-" />
        </div>
      </article>
      <Ending ctx={ctx} form="poetry" current={w.slug} />
    </>
  );
}

function StoryLanding({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  const w = work("placeholder-story-one");
  return (
    <>
      <article className="sp-wide sp-landing">
        <div className="sp-landing-cover">
          <Artwork
            art="hills"
            label={ctx.lang === "ne" ? "नमुना आवरण" : "Placeholder cover"}
            portrait
          />
        </div>
        <div className="sp-landing-info">
          <a className="sp-back" href={href(ctx, "stories")}>
            <Icon name="left" />
            {t.back.stories}
          </a>
          <Kicker>
            {t.formSingular.stories} · {t.writtenIn[w.lang]}
          </Kicker>
          <h1 className="sp-work-title" lang={w.lang}>
            {w.title}
          </h1>
          <p className="sp-feature-desc" lang={w.lang}>
            {w.description}
          </p>
          <p className="sp-meta">{workMeta(w, ctx)}</p>
          <a className="sp-button" href={href(ctx, "chapter")}>
            {t.startReading} <Icon name="right" />
          </a>
          <div className="sp-text sp-parent-body">
            <LiteraryText doc={proseDoc(PROSE_EN.slice(0, 1))} lang="en" labels={labels(ctx)} />
          </div>
          <h2 className="sp-kicker">{t.chapters}</h2>
          <ol className="sp-toc">
            {CHAPTERS.map((c) => (
              <li key={c.n}>
                <span className="sp-index-n">{num(c.n, ctx.lang)}</span>
                <a href={href(ctx, "chapter")} lang="en">
                  {c.title.en}
                </a>
                <span className="sp-meta">{t.minRead(num(3, ctx.lang))}</span>
              </li>
            ))}
          </ol>
          <SpecimenNote>
            {ctx.lang === "ne"
              ? "प्रतिक्रिया र टिप्पणी पूरा भएको रचनाको अन्त्यमा मात्र (अन्तिम अध्यायपछि) देखिन्छन्।"
              : "Reactions and comments appear only at the end of a completed work (after the final chapter)."}
          </SpecimenNote>
        </div>
      </article>
    </>
  );
}

function Chapter({ ctx, final = false }: { ctx: Ctx; final?: boolean }) {
  const t = strings(ctx.lang);
  const w = work("placeholder-story-one");
  const current = final ? CHAPTERS[CHAPTERS.length - 1]! : CHAPTERS[1]!;
  const list = (
    <ol>
      {CHAPTERS.map((c) => (
        <li key={c.n}>
          <a href={href(ctx, "chapter")} aria-current={c.n === current.n ? "page" : undefined}>
            <span className="sp-kicker">
              {ctx.lang === "ne" ? `अध्याय ${num(c.n, "ne")}` : `Chapter ${c.n}`}
            </span>
            <span lang="en">{c.title.en}</span>
          </a>
        </li>
      ))}
    </ol>
  );
  const layout = (
    <div className="sp-wide sp-chapter-layout">
      <nav className="sp-chapters" aria-labelledby="h-contents">
        <Kicker>{t.contents}</Kicker>
        <h2 id="h-contents">{t.chapters}</h2>
        {list}
      </nav>
      <article className="sp-chapter">
        <p className="sp-chapter-top">
          <a className="sp-back" href={href(ctx, "story")} lang={w.lang}>
            <Icon name="left" />
            {w.title}
          </a>
          <a className="sp-small-link sp-all-chapters" href={href(ctx, "story")}>
            <Icon name="list" />
            {t.allChapters}
          </a>
        </p>
        <details className="sp-chapters-mobile sp-chapters">
          <summary>
            <Icon name="list" />
            {t.allChapters}
          </summary>
          <nav aria-label={t.chapters}>{list}</nav>
        </details>
        <Kicker>{t.chapterOf(num(current.n, ctx.lang), num(CHAPTERS.length, ctx.lang))}</Kicker>
        <h1 className="sp-work-title" lang="en">
          {current.title.en}
        </h1>
        <p className="sp-meta">{t.minRead(num(3, ctx.lang))}</p>
        <span className="sp-rule-short" />
        <div className="sp-text sp-text-prose">
          <LiteraryText doc={proseDoc(PROSE_EN)} lang="en" labels={labels(ctx)} />
        </div>
        <p className="sp-end-mark sp-end-mark-plain" aria-hidden="true">
          <span />
        </p>
        {final ? (
          <p className="sp-complete">
            <Icon name="book" />
            {t.storyComplete}
          </p>
        ) : (
          <nav className="sp-chapter-nav" aria-label={t.nextChapter}>
            <a className="sp-text-link" href={href(ctx, "story")}>
              <Icon name="left" />
              {t.backToStory}
            </a>
            <a className="sp-next" href={href(ctx, "chapter")}>
              <span className="sp-kicker">{t.nextChapter}</span>
              <span className="sp-next-title" lang="en">
                {CHAPTERS[2]!.title.en}
              </span>
              <Icon name="right" />
            </a>
          </nav>
        )}
        <p className="sp-view-all-chapters">
          <a className="sp-small-link" href={href(ctx, "story")}>
            {t.viewAllChapters}
          </a>
        </p>
      </article>
    </div>
  );
  if (!final) return layout;
  // A completed chaptered work: its ending (reactions, comments, continue reading) follows the
  // final chapter, as agreed. Whether a work is complete needs decision D5.
  return (
    <>
      {layout}
      <Ending ctx={ctx} form="stories" current={w.slug} series={false} endMark={false} />
      <div className="sp-reading">
        <SpecimenNote>{t.completeNote}</SpecimenNote>
      </div>
    </>
  );
}

function Figure({ ctx, caption = true }: { ctx: Ctx; caption?: boolean }) {
  return (
    <figure className="doc-figure sp-figure">
      <Artwork
        art="circle"
        label={
          ctx.lang === "ne" ? "नमुना चित्र: वृत्त र रेखा" : "Placeholder image: a circle and two lines"
        }
      />
      {caption ? (
        <figcaption lang="en">Placeholder caption for a fabricated figure.</figcaption>
      ) : null}
    </figure>
  );
}

function Writing({ ctx }: { ctx: Ctx }) {
  const w = work("placeholder-writing-one");
  const notes = COLLECTIONS.find((c) => c.form === "writings")!;
  return (
    <>
      <article className="sp-reading">
        <WorkHeader w={w} ctx={ctx} collection={notes} />
        <div className="sp-text sp-text-prose">
          <LiteraryText
            doc={proseDoc(PROSE_EN.slice(0, 2), true)}
            lang="en"
            labels={labels(ctx)}
            idPrefix="a-"
          />
          <Figure ctx={ctx} />
          <LiteraryText
            doc={proseDoc(PROSE_EN.slice(2))}
            lang="en"
            labels={labels(ctx)}
            idPrefix="b-"
          />
        </div>
        <div className="sp-text sp-text-prose">
          <LiteraryText doc={proseDoc(PROSE_NE)} lang="ne" labels={labels(ctx)} idPrefix="c-" />
        </div>
      </article>
      <Ending
        ctx={ctx}
        form="writings"
        current={w.slug}
        guestPrompt
        series={false}
        partOf={notes}
      />
    </>
  );
}

function ImageOnly({ ctx }: { ctx: Ctx }) {
  const w = work("placeholder-image-only");
  return (
    <>
      <article className="sp-reading">
        <WorkHeader w={w} ctx={ctx} />
        <figure className="doc-figure sp-figure sp-figure-only">
          <Artwork
            art="window"
            label={ctx.lang === "ne" ? "नमुना चित्र: झ्याल" : "Placeholder image: a window"}
          />
        </figure>
      </article>
      <Ending ctx={ctx} form="writings" current={w.slug} series={false} />
    </>
  );
}

function CollectionPage({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  const c = COLLECTIONS[0]!;
  const items = [WORKS[0]!, WORKS[4]!, WORKS[5]!];
  return (
    <>
      <article className="sp-wide sp-landing">
        <div className="sp-landing-cover">
          <TypeCover title={c.title} lang={c.lang} tone={c.tone} />
        </div>
        <div className="sp-landing-info">
          <a className="sp-back" href={href(ctx, "poetry")}>
            <Icon name="left" />
            {t.back.poetry}
          </a>
          <Kicker>
            {t.forms[c.form]} · {ctx.lang === "ne" ? "सङ्ग्रह" : "Collection"}
          </Kicker>
          <h1 className="sp-work-title" lang={c.lang}>
            {c.title}
          </h1>
          <p className="sp-feature-desc" lang={c.lang}>
            {c.description}
          </p>
          <p className="sp-meta">
            {t.worksN(num(c.count, ctx.lang))} · {t.minRead(num(c.minutes, ctx.lang))}
          </p>
          <a className="sp-button" href={href(ctx, "poem")}>
            {t.startReading} <Icon name="right" />
          </a>
        </div>
      </article>
      <section className="sp-wide" aria-labelledby="h-inside">
        <SectionHead
          title={<span id="h-inside">{t.inside}</span>}
          action={<span className="sp-meta">{t.worksN(num(items.length, ctx.lang))}</span>}
        />
        <ol className="sp-index sp-index-boxed">
          {items.map((w, i) => (
            <IndexRow key={w.slug} w={w} ctx={ctx} n={i + 1} />
          ))}
        </ol>
      </section>
      <section className="sp-wide" aria-labelledby="h-more">
        <SectionHead title={<span id="h-more">{t.moreCollections}</span>} />
        <div className="sp-collection-grid">
          {COLLECTIONS.slice(1).map((x) => (
            <CollectionCard key={x.slug} c={x} ctx={ctx} />
          ))}
        </div>
      </section>
    </>
  );
}

function MangaFinal({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  const w = WORKS.find((x) => x.form === "manga")!;
  return (
    <>
      <article className="sp-reading">
        <a className="sp-back" href={href(ctx, "manga-work")} lang={w.lang}>
          <Icon name="left" />
          {w.title}
        </a>
        <Kicker>{t.chapterOf(num(2, ctx.lang), num(2, ctx.lang))}</Kicker>
        <h1 className="sp-work-title">{t.finalChapter}</h1>
        <div className="sp-manga-frame">
          <Artwork art="panels" label={t.mangaPageLabel} portrait />
        </div>
        <p className="sp-complete">
          <Icon name="panels" />
          {t.mangaComplete}
        </p>
      </article>
      <Ending ctx={ctx} form="manga" current={w.slug} series={false} endMark={false} />
      <div className="sp-reading">
        <SpecimenNote>{t.completeNote}</SpecimenNote>
      </div>
    </>
  );
}

function MangaWork({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  const w = work("placeholder-illustrated-one");
  const others = byForm("manga")
    .filter((x) => x.slug !== w.slug)
    .slice(0, 2);
  return (
    <>
      <article className="sp-wide sp-landing">
        <div className="sp-landing-cover">
          <Artwork
            art="panels"
            label={ctx.lang === "ne" ? "नमुना आवरण" : "Placeholder cover"}
            portrait
          />
        </div>
        <div className="sp-landing-info">
          <a className="sp-back" href={href(ctx, "manga")}>
            <Icon name="left" />
            {t.back.manga}
          </a>
          <Kicker>{t.formSingular.manga}</Kicker>
          <h1 className="sp-work-title" lang={w.lang}>
            {w.title}
          </h1>
          <p className="sp-feature-desc" lang={w.lang}>
            {w.description}
          </p>
          <p className="sp-meta">{workMeta(w, ctx)}</p>
          <a className="sp-button" href={href(ctx, "manga-work")}>
            {t.startReading} <Icon name="right" />
          </a>
          <h2 className="sp-kicker">{t.chapters}</h2>
          <ol className="sp-toc">
            {[1, 2].map((n) => (
              <li key={n}>
                <span className="sp-index-n">{num(n, ctx.lang)}</span>
                <a href={href(ctx, "manga-work")} lang="ne">
                  नमुना अध्याय {num(n, "ne")}
                </a>
                <span className="sp-meta">
                  {ctx.lang === "ne" ? `${num(8, "ne")} पृष्ठ` : "8 pages"}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </article>
      <section className="sp-wide" aria-labelledby="h-other">
        <SectionHead title={<span id="h-other">{t.explore.manga}</span>} />
        <div className="sp-covers sp-covers-2">
          {others.map((x) => (
            <article key={x.slug} className="sp-cover-card">
              <a href={href(ctx, workView(x))} className="sp-card-link">
                <span className="sp-cover-art">
                  {x.art !== "none" ? (
                    <Artwork art={x.art} label="" portrait />
                  ) : (
                    <TypeCover title={x.title} lang={x.lang} tone={3} />
                  )}
                </span>
                <h3 lang={x.lang}>{x.title}</h3>
              </a>
              <p className="sp-meta">{workMeta(x, ctx)}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

/* ── Search ─────────────────────────────────────────────────────────────────────────────── */

function Search({ ctx, empty }: { ctx: Ctx; empty: boolean }) {
  const t = strings(ctx.lang);
  const query = empty ? "zzqx" : ctx.lang === "ne" ? "नमुना" : "placeholder";
  const results = WORKS.filter((w) => !w.protected).slice(0, 4);
  const forms: Form[] = ["poetry", "stories", "writings", "manga"];
  return (
    <section className="sp-reading sp-search">
      <h1 className="sp-display-1">
        <Emph text={t.findTitle} />
      </h1>
      <p className="sp-intro">{t.findIntro}</p>
      <span className="sp-rule-short" />
      <form className="sp-search-form" action={href(ctx, "search")} role="search">
        <label className="sp-search-field">
          <Icon name="search" />
          <span className="sp-visually-hidden">{t.searchLabel}</span>
          <input type="search" name="q" defaultValue={query} placeholder={t.searchLabel} />
        </label>
        <button type="submit" className="sp-button">
          {t.searchButton}
        </button>
      </form>
      <ul className="sp-chips" aria-label={ctx.lang === "ne" ? "विधा" : "Form"}>
        <li>
          <a href={href(ctx, "search")} aria-current="true">
            {t.all}
          </a>
        </li>
        {forms.map((f) => (
          <li key={f}>
            <a href={href(ctx, "search")}>{t.forms[f]}</a>
          </li>
        ))}
        <li>
          <a href={href(ctx, "search")}>{t.collections}</a>
        </li>
      </ul>
      <details className="sp-tips">
        <summary>
          <Icon name="info" />
          {t.tips}
        </summary>
        <p>{t.tipsText}</p>
      </details>
      {empty ? (
        <div className="sp-empty">
          <p className="sp-empty-title">{t.noResults}</p>
          <p className="sp-meta">{t.noResultsHint}</p>
          <ul className="sp-browse sp-browse-compact">
            {forms.map((f) => (
              <li key={f}>
                <a href={href(ctx, formView(f))} className="sp-card-link">
                  <Icon name={FORM_ICON[f]} />
                  <span className="sp-browse-name">{t.forms[f]}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div className="sp-section-head sp-section-head-small">
            <h2>{t.all}</h2>
            <span className="sp-meta" role="status">
              {t.results(num(results.length, ctx.lang))}
            </span>
          </div>
          <ol className="sp-results">
            {results.map((w) => (
              <li key={w.slug}>
                <span className="sp-result-icon">
                  <Icon name={FORM_ICON[w.form]} />
                </span>
                <div>
                  <Kicker>{t.formSingular[w.form]}</Kicker>
                  <a href={href(ctx, workView(w))} lang={w.lang} className="sp-result-title">
                    {w.title}
                  </a>
                  <p className="sp-meta">{workMeta(w, ctx)}</p>
                </div>
                <Icon name="arrow" className="sp-arrow" />
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

/* ── Protected, sign-in, account, not found ─────────────────────────────────────────────── */

function Protected({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  const w = work("placeholder-poem-three");
  return (
    <section className="sp-reading">
      <a className="sp-back" href={href(ctx, "poetry")}>
        <Icon name="left" />
        {t.back.poetry}
      </a>
      <Kicker>
        {t.formSingular.poetry} · {t.writtenIn[w.lang]}
      </Kicker>
      <h1 className="sp-work-title" lang={w.lang}>
        {w.title}
      </h1>
      <p className="sp-meta sp-meta-split">
        <span>{w.date[ctx.lang]}</span>
        <LockNote ctx={ctx} />
      </p>
      <span className="sp-rule-short" />
      <div className="sp-locked">
        <svg className="sp-locked-art" viewBox="0 0 64 64" aria-hidden="true">
          <path className="book" d="M12 14h30v38H12zM42 14l6 4v38l-6-4" />
          <path className="book" d="M18 22h18M18 28h14" />
          <rect className="lock" x="36" y="38" width="16" height="13" rx="2" />
          <path className="lock" d="M39 38v-4a5 5 0 0 1 10 0v4" />
        </svg>
        <h2 className="sp-display-2">{t.protectedTitle}</h2>
        <p>{t.protectedText}</p>
        <a className="sp-button sp-button-block" href={href(ctx, "sign-in")}>
          {t.signInToUnlock}
        </a>
        <p className="sp-meta">
          {t.newHere} <a href={href(ctx, "sign-up")}>{t.createAccount}</a>
        </p>
      </div>
      <p className="sp-elsewhere">
        <em>{t.elsewhere}</em>
        <a className="sp-text-link" href={href(ctx, "poetry")}>
          <Icon name="feather" />
          {t.exploreAll.poetry} <Icon name="right" />
        </a>
      </p>
    </section>
  );
}

function SignIn({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  return (
    <section className="sp-wide sp-auth">
      <div className="sp-auth-intro">
        <p className="sp-display-2">
          {t.authIntro}
          <br />
          <em>{t.authIntro2}</em>
        </p>
        <p className="sp-meta">{t.publicReading}</p>
      </div>
      <form className="sp-auth-form" action={href(ctx, "account")}>
        <h1 className="sp-display-2">{t.welcome}</h1>
        <p className="sp-meta">{t.welcomeText}</p>
        <label>
          <span>{t.email}</span>
          <span className="sp-field">
            <Icon name="mail" />
            <input
              type="email"
              name="email"
              autoComplete="username"
              placeholder="you@example.com"
            />
          </span>
        </label>
        <label>
          <span>{t.password}</span>
          <span className="sp-password sp-field">
            <Icon name="lock" />
            <input type="password" name="password" autoComplete="current-password" />
            <button type="button" className="sp-tool" aria-label={t.show}>
              <Icon name="eye" />
            </button>
          </span>
        </label>
        <a className="sp-small-link" href={href(ctx, "sign-in")}>
          {t.forgot}
        </a>
        <button type="submit" className="sp-button sp-button-block">
          {t.signIn} <Icon name="right" />
        </button>
        <hr />
        <p className="sp-meta">
          {t.newHere} <a href={href(ctx, "sign-up")}>{t.createAccount}</a>
        </p>
        <p className="sp-meta">
          <a className="sp-text-link" href={href(ctx, "home")}>
            <Icon name="book" />
            {t.continueGuest}
          </a>
        </p>
      </form>
    </section>
  );
}

function Typography({ ctx }: { ctx: Ctx }) {
  const options = [
    [
      "sp-type-a",
      "A · first run",
      "Phone 17 px · desktop 19 px on a 46 rem line (about 85 characters)",
    ],
    [
      "sp-type-b",
      "B · proposed",
      "Phone 18 px · desktop 21 px on a 40 rem line (about 60 characters)",
    ],
    [
      "sp-type-c",
      "C · closest to the reference",
      "Phone 19 px · desktop 22 px on a 37 rem line (about 55 characters)",
    ],
  ] as const;
  return (
    <section className="sp-wide">
      <h1 className="sp-display-1">Typography: open choices</h1>
      <p className="sp-meta">
        The same fabricated text in each option. Resize the window (or compare the 390 px and 1440
        px screenshots): phone and desktop values are set independently.
      </p>
      <h2 className="sp-display-2" style={{ marginBlockStart: "2rem" }}>
        Reading text (prose)
      </h2>
      {options.map(([cls, name, detail]) => (
        <section key={cls} className={`sp-type-option ${cls}`} aria-label={name}>
          <h3>{name}</h3>
          <p className="sp-meta">{detail}</p>
          <div className="sp-text sp-text-prose">
            <LiteraryText
              doc={proseDoc(PROSE_EN.slice(0, 2))}
              lang="en"
              labels={labels(ctx)}
              idPrefix={`${cls}-en-`}
            />
          </div>
          <div className="sp-text sp-text-prose">
            <LiteraryText
              doc={proseDoc(PROSE_NE.slice(0, 1))}
              lang="ne"
              labels={labels(ctx)}
              idPrefix={`${cls}-ne-`}
            />
          </div>
        </section>
      ))}
      <section className="sp-type-option sp-type-b" aria-label="Verse at option B">
        <h3>Verse at option B</h3>
        <p className="sp-meta">
          Verse keeps the full reading column: authored lines and spacing are unchanged; only a line
          longer than the screen wraps, with a hanging indent.
        </p>
        <div className="sp-text">
          <LiteraryText doc={verseDoc(POEM_NE)} lang="ne" labels={labels(ctx)} idPrefix="v-ne-" />
        </div>
      </section>
      <h2 className="sp-display-2" style={{ marginBlockStart: "3rem" }}>
        Browsing scale
      </h2>
      <p className="sp-meta">
        First-run sizes against the compact scale now on every specimen page (desktop values; phones
        use smaller, separate values).
      </p>
      <div className="sp-scale-row">
        <div className="sp-scale-sample" aria-label="First run">
          <p className="sp-kicker">First run</p>
          <p className="sp-hero-title" style={{ fontSize: "6.5rem" }}>
            Untitled.
          </p>
          <p className="sp-section-sample" style={{ fontSize: "2.25rem" }}>
            Recently published
          </p>
          <p className="sp-tile-title" style={{ fontSize: "1.6rem" }}>
            Placeholder essay with a figure
          </p>
        </div>
        <div className="sp-scale-sample" aria-label="Compact (current specimens)">
          <p className="sp-kicker">Compact (current specimens)</p>
          <p className="sp-hero-title">Untitled.</p>
          <p className="sp-section-sample" style={{ fontSize: "var(--fs-section)" }}>
            Recently published
          </p>
          <p className="sp-tile-title">Placeholder essay with a figure</p>
        </div>
      </div>
    </section>
  );
}

function SignUp({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  return (
    <section className="sp-wide sp-auth">
      <div className="sp-auth-intro">
        <p className="sp-display-2">
          {t.authIntro}
          <br />
          <em>{t.authIntro2}</em>
        </p>
        <p className="sp-meta">{t.publicReading}</p>
      </div>
      <form className="sp-auth-form" action={href(ctx, "account")}>
        <h1 className="sp-display-2">{t.signUpTitle}</h1>
        <p className="sp-meta">{t.signUpText}</p>
        <label>
          <span>{t.displayName}</span>
          <span className="sp-field">
            <Icon name="user" />
            <input
              type="text"
              name="displayName"
              autoComplete="nickname"
              aria-describedby="su-name"
            />
          </span>
        </label>
        <p id="su-name" className="sp-meta sp-field-hint">
          {t.displayNameHint}
        </p>
        <label>
          <span>{t.email}</span>
          <span className="sp-field">
            <Icon name="mail" />
            <input type="email" name="email" autoComplete="email" placeholder="you@example.com" />
          </span>
        </label>
        <label>
          <span>{t.password}</span>
          <span className="sp-password sp-field">
            <Icon name="lock" />
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              aria-describedby="su-rules"
            />
            <button type="button" className="sp-tool" aria-label={t.show}>
              <Icon name="eye" />
            </button>
          </span>
        </label>
        <ul id="su-rules" className="sp-rules">
          {t.passwordRules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <button type="submit" className="sp-button sp-button-block">
          {t.signUpTitle} <Icon name="right" />
        </button>
        <hr />
        <p className="sp-meta">
          {t.haveAccount} <a href={href(ctx, "sign-in")}>{t.signIn}</a>
        </p>
        <p className="sp-meta">
          <a className="sp-text-link" href={href(ctx, "home")}>
            <Icon name="book" />
            {t.continueGuest}
          </a>
        </p>
      </form>
    </section>
  );
}

function Account({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  const sections = [
    [t.profile, "user"],
    [t.preferences, "list"],
    [t.protectedWorks, "lock"],
    [t.security, "eye"],
    [t.privacy, "info"],
  ] as const;
  const name = ctx.lang === "ne" ? "नमुना पाठक" : "Placeholder reader";
  return (
    <>
      <header className="sp-wide sp-account-head">
        <h1 className="sp-display-1">
          <Emph text={t.accountTitle} />
        </h1>
        <span className="sp-rule-short" />
      </header>
      <section className="sp-wide sp-account">
        <div className="sp-account-side">
          <div className="sp-account-card">
            <span className="sp-avatar" aria-hidden="true">
              R
            </span>
            <span>
              <strong>{name}</strong>
              <span className="sp-meta">{t.personalAccount}</span>
            </span>
          </div>
          <nav className="sp-account-nav" aria-label={t.account}>
            <ul>
              {sections.map(([s, icon], i) => (
                <li key={s}>
                  <a href={href(ctx, "account")} aria-current={i === 0 ? "page" : undefined}>
                    <Icon name={icon} />
                    {s}
                  </a>
                </li>
              ))}
              <li>
                <a href={href(ctx, "home")}>
                  <Icon name="left" />
                  {t.signOut}
                </a>
              </li>
            </ul>
          </nav>
        </div>
        <div className="sp-account-main">
          <h2 className="sp-display-2">{t.profile}</h2>
          <div className="sp-profile">
            <div className="sp-profile-picture">
              <span className="sp-avatar sp-avatar-lg" aria-hidden="true">
                R
              </span>
              <button type="button" className="sp-button sp-button-quiet">
                {t.changePicture}
              </button>
            </div>
            <form className="sp-auth-form sp-plain-form">
              <label>
                <span>{t.displayName}</span>
                <input type="text" name="name" defaultValue={name} />
              </label>
              <label>
                <span>{t.email}</span>
                <input type="email" name="email" defaultValue="reader@example.com" readOnly />
              </label>
              <button type="button" className="sp-button">
                {t.save}
              </button>
            </form>
          </div>
        </div>
      </section>
    </>
  );
}

function NotFound({ ctx }: { ctx: Ctx }) {
  const t = strings(ctx.lang);
  return (
    <section className="sp-reading sp-not-found">
      <Icon name="book" className="sp-not-found-icon" />
      <p className="sp-meta" aria-hidden="true">
        {num(404, ctx.lang)}
      </p>
      <h1 className="sp-display-2">{t.notFound}</h1>
      <p>{t.notFoundText}</p>
      <p className="sp-explore-links">
        <a className="sp-button" href={href(ctx, "home")}>
          {t.home}
        </a>
        <a className="sp-text-link" href={href(ctx, "search")}>
          <Icon name="search" />
          {t.searchFor}
        </a>
      </p>
    </section>
  );
}

/* ── The system sheet: palette, contrast, type options, icons, reactions, O14 ──────────── */

const SWATCHES = [
  ["--paper", "Paper", "#F7F4EC", "#161616"],
  ["--ink", "Ink", "#292620", "#EFE9DE"],
  ["--surface", "Surface", "#EDE7DB", "#24221F"],
  ["--muted", "Muted text (accessible variant)", "#685F56", "#B3AA9C"],
  ["--rule", "Rules", "#D5CDC0", "#49443D"],
  ["--signature", "Signature scarlet (rules, icons, large text)", "#FF0018", "#FF0018"],
  ["--signature-text", "Scarlet for small text", "#C8001A", "#FF5A66"],
] as const;

const CONTRAST = [
  ["Ink on paper", "13.72", "14.98", "AAA"],
  ["Ink on surface", "12.25", "13.13", "AAA"],
  ["Muted on paper (reference #71695F)", "4.91", "7.88", "AA"],
  ["Muted on surface (reference #71695F)", "4.39 ✗", "6.91", "fails AA in light → #685F56"],
  ["Muted #685F56 on paper / surface", "5.69 / 5.08", "—", "AA"],
  ["Scarlet #FF0018 on paper", "3.63", "4.54", "non-text and ≥ 24 px text only"],
  ["Scarlet #FF0018 on surface", "3.24", "3.98", "non-text only"],
  ["Scarlet text #C8001A / #FF5A66 on paper", "5.50", "5.95", "AA"],
  ["Scarlet text on surface", "4.91", "5.22", "AA"],
] as const;

const TYPE_OPTIONS = [
  [
    "sp-type-gelasio",
    "Proposed: Gelasio (Georgia metrics, true italic) + Noto Serif Devanagari",
    "~2 files Latin (roman, italic)",
  ],
  [
    "sp-type-current",
    "Current: Playfair Display (titles) + Lora (text) + Noto Serif Devanagari",
    "today's site",
  ],
  ["sp-type-source", "Alternative: Source Serif 4 + Noto Serif Devanagari", "optical sizes"],
  [
    "sp-type-system",
    "No download: Georgia / system serif + Noto Serif Devanagari",
    "0 KB Latin; Georgia absent on Android and Linux",
  ],
] as const;

function System({ ctx }: { ctx: Ctx }) {
  return (
    <div className="sp-wide sp-system" lang="en">
      <h1 className="sp-display-1">Design system specimen</h1>
      <p className="sp-intro">
        Phase 7, P7-1. Tokens from the owner&apos;s references (docs/design, 2026-12-14), with
        accessible variants where a reference colour fails WCAG 2.2 AA. Contrast computed with the
        WCAG formula. Font bytes are measured in CI (design-review workflow).
      </p>

      <h2 className="sp-display-2">Colour</h2>
      <ul className="sp-swatches">
        {SWATCHES.map(([token, name, light, dark]) => (
          <li key={token}>
            <span className={`sp-swatch sp-swatch-${token.slice(2)}`} />
            <strong>{name}</strong>
            <code>{token}</code>
            <span className="sp-meta">
              light {light} · dark {dark}
            </span>
          </li>
        ))}
      </ul>
      <div className="sp-table-wrap" role="region" aria-label="Contrast table" tabIndex={0}>
        <table className="sp-table">
          <caption>Contrast (light, dark)</caption>
          <thead>
            <tr>
              <th scope="col">Pair</th>
              <th scope="col">Light</th>
              <th scope="col">Dark</th>
              <th scope="col">Use</th>
            </tr>
          </thead>
          <tbody>
            {CONTRAST.map(([pair, l, dk, use]) => (
              <tr key={pair}>
                <th scope="row">{pair}</th>
                <td>{l}</td>
                <td>{dk}</td>
                <td>{use}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="sp-display-2">Typography options</h2>
      {TYPE_OPTIONS.map(([cls, name, note]) => (
        <section key={cls} className={`sp-type-sample ${cls}`} aria-label={name}>
          <p className="sp-kicker">
            {name} · {note}
          </p>
          <p className="sp-type-display">
            A space for <em>words</em>. <span lang="ne">शब्दका लागि एउटा ठाउँ।</span>
          </p>
          <p className="sp-type-title">
            <span lang="ne">नमुना कविता</span> (placeholder poem) · Placeholder <em>italic</em> title
          </p>
          <p className="sp-type-body" lang="en">
            Placeholder body text at reading size. The quick placeholder sentence tests the measure,
            numerals 0123456789, “quotes”, and <em>a true italic</em>.
          </p>
          <p className="sp-type-body" lang="ne">
            नमुना पाठ: क्‍ष, द्‌व, श्र, त्र, ज्ञ — ०१२३४५६७८९ । ॥ (placeholder)
          </p>
        </section>
      ))}

      <h2 className="sp-display-2">Icons</h2>
      <ul className="sp-icon-list">
        {(
          [
            "feather",
            "book",
            "pen",
            "panels",
            "search",
            "menu",
            "moon",
            "sun",
            "user",
            "lock",
            "comment",
            "globe",
            "arrow",
            "right",
            "list",
            "shelf",
          ] as const
        ).map((n) => (
          <li key={n}>
            <Icon name={n} />
            <code>{n}</code>
          </li>
        ))}
      </ul>

      <h2 className="sp-display-2">Reactions (existing ids, proposed emoji)</h2>
      <div className="sp-table-wrap" role="region" aria-label="Reactions table" tabIndex={0}>
        <table className="sp-table">
          <thead>
            <tr>
              <th scope="col">Emoji</th>
              <th scope="col">Existing label (ne)</th>
              <th scope="col">English</th>
            </tr>
          </thead>
          <tbody>
            {REACTIONS.map((r) => (
              <tr key={r.id}>
                <td className="sp-emoji">{r.emoji}</td>
                <td lang="ne">{r.ne}</td>
                <td>{r.en}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="sp-display-2">O14: artwork in dark mode</h2>
      <p>
        The same placeholder artwork, unchanged and with brightness reduced to 92%. The owner
        decides; nothing is applied to real artwork without approval.
      </p>
      <div className="sp-o14">
        <figure>
          <Artwork art="window" label="Placeholder artwork, unchanged" />
          <figcaption>Unchanged (original colours)</figcaption>
        </figure>
        <figure>
          <Artwork art="window" label="Placeholder artwork, brightness 92%" className="sp-dimmed" />
          <figcaption>Brightness 92% (dark theme only)</figcaption>
        </figure>
        <figure>
          <Artwork art="window" label="Placeholder artwork, framed" className="sp-framed" />
          <figcaption>Unchanged, with a 1 px rule frame</figcaption>
        </figure>
      </div>

      <h2 className="sp-display-2">Controls</h2>
      <p className="sp-explore-links">
        <a className="sp-button" href={href(ctx, "home")}>
          Primary
        </a>
        <a className="sp-button sp-button-quiet" href={href(ctx, "home")}>
          Secondary
        </a>
        <a className="sp-text-link" href={href(ctx, "home")}>
          Text link <Icon name="right" />
        </a>
      </p>
    </div>
  );
}

/* ── Dispatcher ─────────────────────────────────────────────────────────────────────────── */

export const ACTIVE: Partial<Record<View, Form | "search">> = {
  poetry: "poetry",
  poem: "poetry",
  protected: "poetry",
  collection: "poetry",
  stories: "stories",
  story: "stories",
  chapter: "stories",
  "chapter-final": "stories",
  "manga-final": "manga",
  writings: "writings",
  writing: "writings",
  "image-only": "writings",
  manga: "manga",
  "manga-work": "manga",
  search: "search",
  "search-empty": "search",
};

export function SpecimenView({ view, ctx }: { view: View; ctx: Ctx }) {
  switch (view) {
    case "home":
      return <Home ctx={ctx} />;
    case "poetry":
    case "stories":
    case "writings":
    case "manga":
      return <Catalogue ctx={ctx} form={view} />;
    case "poem":
      return <Poem ctx={ctx} />;
    case "story":
      return <StoryLanding ctx={ctx} />;
    case "chapter":
      return <Chapter ctx={ctx} />;
    case "writing":
      return <Writing ctx={ctx} />;
    case "image-only":
      return <ImageOnly ctx={ctx} />;
    case "collection":
      return <CollectionPage ctx={ctx} />;
    case "manga-work":
      return <MangaWork ctx={ctx} />;
    case "search":
      return <Search ctx={ctx} empty={false} />;
    case "search-empty":
      return <Search ctx={ctx} empty />;
    case "protected":
      return <Protected ctx={ctx} />;
    case "sign-in":
      return <SignIn ctx={ctx} />;
    case "sign-up":
      return <SignUp ctx={ctx} />;
    case "chapter-final":
      return <Chapter ctx={ctx} final />;
    case "manga-final":
      return <MangaFinal ctx={ctx} />;
    case "typography":
      return <Typography ctx={ctx} />;
    case "account":
      return <Account ctx={ctx} />;
    case "not-found":
      return <NotFound ctx={ctx} />;
    case "system":
      return <System ctx={ctx} />;
  }
}
