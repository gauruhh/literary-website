# Design

> Status: **Proposed** · Last updated: 2026-12-02

## 1. Principles

1. **The work comes first.** Titles and text carry the page; the author's name is a quiet byline. No hero portraits, skill bars or "about me" above the fold.
2. **A book, a magazine, a library.** The magazine is the editorial grid of the homepage and listings. The book is the reading pages: measure, margins, running heads, ornaments. The library is the shelves of collections and series, browsing by form.
3. **Quiet chrome.** Navigation recedes while reading: the header hides on scroll down and returns on scroll up; there's a progress hairline, no sticky clutter.
4. **Restraint.** No gradients beyond a subtle paper grain, no parallax, no auto-playing motion. Every animation is ≤ 200 ms, respects `prefers-reduced-motion`, and exists only to explain a state change.
5. **Two scripts, one voice.** Latin and Devanagari get equal typographic care, each with its own metrics.

Anti-patterns to avoid: SaaS cards with drop shadows everywhere, icon grids, gradient buttons, emoji-heavy UI, full-bleed stock photography, portfolio "hero + skills + contact".

## 2. Colour tokens

Proposed palette (from the brief) with contrast checked against WCAG 2.2 AA.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#F5F0E6` | `#141414` (Night) | Page background |
| `--surface` | `#EFE8DA` | `#1C1B19` | Cards, editor panels |
| `--parchment` | `#D8CEBC` | `#3A352E` | Rules, borders, quiet fills |
| `--ink` | `#302C28` | `#E9E2D4` | Body text |
| `--ink-muted` | `#5E554B` | `#B3A894` | Metadata, captions |
| `--sepia` | `#8A7054` | `#C4A27E` | Accents, ornaments, large text |
| `--sepia-text` | `#76603F` | `#C4A27E` | Body-size link text |
| `--focus` | `#8A7054` 2px + 2px paper offset | `#C4A27E` | Focus rings |

Contrast (computed with the WCAG 2.x relative-luminance formula on 2026-12-02):
- Ink `#302C28` on Paper `#F5F0E6` = **12.19:1**, so body text passes AAA.
- Ink-muted `#5E554B` on Paper = 6.43:1, and on Surface `#EFE8DA` = 5.99:1, so it passes AA.
- Sepia `#8A7054` on Paper = **4.08:1**, which **fails** AA for normal text. Use it only for large text (≥ 24 px, or ≥ 18.66 px bold; needs 3:1), ornaments and borders. Text links use **`--sepia-text` `#76603F` (5.26:1)** or ink with a sepia underline.
- Dark mode: `#E9E2D4` on `#141414` = 14.29:1; sepia `#C4A27E` on `#141414` = 7.73:1; muted `#B3A894` = 7.85:1.
- Parchment `#D8CEBC` on Paper = 1.37:1, so it is **decorative only**. It never carries text and is never the sole boundary of a control (WCAG 1.4.11 requires 3:1), so inputs use `--ink-muted` borders.

Theme mechanics: the default is `prefers-color-scheme`. The choice is stored in `localStorage` and a `theme` cookie, and in `profiles.preferred_theme` when signed in. A tiny blocking inline script sets `data-theme` on `<html>` before first paint (no flash), and its hash is allow-listed in the CSP.

## 3. Typography

| Role | Font | Notes |
|---|---|---|
| English display / headings | **Playfair Display** (variable, 400–700) | High contrast suits titles; not used below 20 px |
| English body | **Lora** (variable, 400–600, italic) | Reading text |
| Nepali (all roles) | **Noto Serif Devanagari** (variable, 400–600) | Applied via `:lang(ne)` and per-work `lang` |
| UI microcopy | Lora at small sizes, or the system UI stack for dense admin tables | Admin may use the system stack for density |

All fonts are self-hosted through `next/font/google` (downloaded at build time, so no runtime Google requests), with subsets `latin`, `latin-ext` and `devanagari`, `display: swap` and metric-adjusted fallbacks to keep CLS ≈ 0.

Scale (fluid with `clamp`): body 1.0625–1.1875 rem; Devanagari body is +6% size and +0.1 line-height (`1.75` vs `1.65`) because of the taller glyphs and matras.
Measure: 60–70 characters for prose, auto-width for verse (the longest line sets the column, max 80ch), 66ch for essays.

### Verse rules (non-negotiable)
- Verse renders inside `<div class="verse" lang="…">`, with each line a block and stanzas separated by vertical space, **not** by `<br><br>`.
- `white-space: pre-wrap` preserves leading indentation. Long lines wrap with a **hanging indent** (`padding-left: 2em; text-indent: -2em`) so wrapped continuations look different from authored line breaks.
- Never justify verse. Never apply automatic hyphenation to Devanagari.
- Nepali punctuation (`।`, `॥`, `—`) is never replaced. Smart-quote transforms apply only to `lang="en"` content.

## 4. Reading modes

| Form | Layout |
|---|---|
| **Poem** | Centred column on a "page" with generous top margin, title in display face, optional epigraph in italic, ornament (❦ or a custom SVG fleuron) at the end. Collections show "page N of M" and prev/next poem as page-turn affordances (←/→ keys). |
| **Story** | Chapter title page (chapter number in small caps), drop cap on the first paragraph (Latin only; Devanagari uses a larger first line instead), table of contents drawer, resume-reading position stored locally. |
| **Essay / reflection** | Clean editorial column, pull quotes, footnotes as accessible side-notes on wide screens and inline expanders on mobile. |
| **Manga / illustrated** | Dark immersive canvas (Night background in both themes), chrome hidden after 2 s idle. Modes: *vertical scroll* (webtoon) and *paged* (with an optional two-page spread on wide screens, and right-to-left toggle per work). Tap zones, swipe, keys, pinch-zoom. The next 3 images are preloaded. Each page has alt text. |
| **PDF** | Embedded viewer in a paper frame: page thumbnails (desktop), page n/N, zoom, fullscreen, download only if allowed. |

**As built in Phase 4 R3 (V1).** The reading mechanics are in place; the ornaments wait for Phase 7.
- **Poem:** previous and next work within each collection or series that lists it, plus a link back to the collection.
- **Story:** chapter list on the work page. The browser stores the reader's last chapter and scroll position locally, never on the server, and the work page offers "Continue reading".
- **Essay:** a copy of each note in the right margin from 90 rem; the numbered notes list stays the accessible version, and the margin copy is hidden from assistive technology. On narrower screens the note number links to the list instead of opening inline.
- **Contents menu:** the mobile menu is a native `<details>`, so it works before hydration and without JavaScript (OI-17).
- **Deferred to Phase 7 (artistic refinement):** "page N of M", end ornaments, drop caps and a contents drawer styled as a book.

Common to all: reading-time estimate, progress hairline, reactions placed **after** the text (never interrupting it), comments collapsed by default below.

## 5. Information architecture

```
/{locale}
  /                      Home: Selected (curated) · Recent · Browse by form · Collections shelf
  /poetry   /stories   /writings   /manga
  /collections/[slug]    /series/[slug]
  /works/[slug]          (+ /works/[slug]/[chapter])
  /search
  /about                 (short, author-light colophon)
  /login /signup /reset /profile
/admin                   Dashboard · Works · Collections · Series · Media · Comments · Analytics · Settings
```

Homepage layout (desktop): a masthead with the site name in display type and the date/issue line. A 12-column editorial grid follows: one lead "Selected" work (title plus first lines, or a cover image for manga), then 2–4 secondary selections, then a "Recent" list as a typographic index rather than cards. On mobile it becomes a single column in the same order.

## 5a. Page widths (Phase 4 R2, owner-approved hybrid full-width layout, 2026-12-09)

There is no global max-width container. Each page uses one of four primitives, defined as
Tailwind utilities in `src/styles/globals.css`. All of them share the fluid gutter
`--gutter: clamp(1rem, …, 3rem)`.

| Primitive | Used for | Width |
|---|---|---|
| `layout-full` | Navigation, footer, homepage hero | Edge to edge, inside the gutter |
| `layout-wide` | Home sections, poetry/stories/writings/manga listings, collection and series pages | Fluid; capped at 160rem (2560 px) of content on ultrawide screens. Grids add columns at `2xl` and 120rem |
| `layout-reading` | Poems, stories, essays (work, chapter, admin preview) | Centred column, 48rem measure |
| `layout-viewport` | Manga reader, admin area | Whole window with a slim gutter (`--gutter-slim`) |

Pages never repeat `mx-auto max-w-* px-*` rules; they pick a primitive. Forms and messages inside
these may keep their own readable caps (`max-w-prose`, `max-w-xl`). Covered by
`e2e/foundation.spec.ts`, "page widths": 360 to 3440 px, with no horizontal overflow, full-width
chrome and wide listings. The reading column and collection width are checked in
`e2e-auth/publishing.spec.ts`. Typography, colour and artistic refinement remain Phase 7.

## 6. Components (initial inventory)

`Masthead`, `SiteNav` (form-based), `LocaleSwitch`, `ThemeToggle`, `WorkTitleBlock`, `Byline`, `VerseBlock`, `ProseBlock`, `Epigraph`, `SectionBreak` (ornament), `Footnote`, `ChapterNav`, `TOCDrawer`, `MangaReader`, `PdfViewer` (lazy), `ReadingProgress`, `ReactionBar`, `CommentList`, `CommentForm`, `CollectionShelf`, `WorkIndexList`, `Pagination`, `EmptyState`, `ErrorState`, `Toast` (admin only). Admin: `Editor` (TipTap), `SaveIndicator`, `PublishPanel`, `MediaPicker`, `ModerationQueue`, `StatsTable`, `Sparkline`.

All interactive components are keyboard operable, use native elements first (`<button>`, `<dialog>`, `<details>`), meet a 24×24 px minimum target size (WCAG 2.5.8), and expose state with ARIA only where native semantics fall short.

## 7. Accessibility checklist (per template)

- `lang` on `<html>` (UI locale) and on every work container (content language).
- One `h1` per page; logical heading order; skip-link to `#content`.
- Visible focus (2.4.11/2.4.13), with focus never obscured by the sticky header (2.4.11).
- Reflow at 320 px without horizontal scroll, except manga spreads, which have an alternative.
- Text resize to 200% without loss; dark/light both AA.
- Alt text required on publish for every image (the publish check blocks otherwise).
- No information conveyed by colour alone (reaction states use icon + text).
- `prefers-reduced-motion` disables the page-turn transition and auto-hiding chrome animation.

## 8. Imagery & ornament

A subtle paper texture (≤ 8 KB tiled SVG noise, 3% opacity, light theme only). Ornaments are inline SVG in `--sepia`. Cover images are optional: text-only works get a typographic cover generated from the title (also used for OG images, with Devanagari font support in `next/og`).
