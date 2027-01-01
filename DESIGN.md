# Design

> Status: **Approved** (owner, 2027-01-01: the whole V1 appearance and wording, light and dark; direction approved 2026-12-16) · V1 is frozen, new creative ideas belong to V1.1 · Last updated: 2027-01-01
>
> The owner's design pack (`docs/design/`, local only), the P7-1 specimens and the recorded owner decisions (`docs/plans/phase-7-plan.md` sections 9a and 9b) are the authoritative visual foundation. Sections 2 and 3 describe the implemented tokens; `src/styles/globals.css` is their single source.

## 1. Principles

1. **The work comes first.** Titles and text carry the page; the author's name is a quiet byline. No hero portraits, skill bars or "about me" above the fold.
2. **A book, a magazine, a library.** The magazine is the editorial grid of the homepage and listings. The book is the reading pages: measure, margins, running heads, ornaments. The library is the shelves of collections and series, browsing by form.
3. **Quiet chrome.** Navigation recedes while reading: the header hides on scroll down and returns on scroll up; there's a progress hairline, no sticky clutter.
4. **Restraint.** No gradients or textures (flat paper), no parallax, no auto-playing motion. Every animation is ≤ 200 ms, respects `prefers-reduced-motion`, and exists only to explain a state change. (The 300 ms exception for pressed reactions ended with the new toolbar, 2026-12-27.)
5. **Two scripts, one voice.** Latin and Devanagari get equal typographic care, each with its own metrics.

Anti-patterns to avoid: SaaS cards with drop shadows everywhere, icon grids, gradient buttons, emoji-heavy UI, full-bleed stock photography, portfolio "hero + skills + contact".

## 2. Colour tokens

The approved palette (P7-2). Every text pair is checked in `tests/unit/contrast.test.ts`, which reads `globals.css`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#F7F4EC` | `#161616` | Page background (flat; the earlier paper grain is gone) |
| `--surface` | `#EDE7DB` | `#24221F` | Panels, cards, footer |
| `--ink` | `#292620` | `#EFE9DE` | Text (13.72:1 and 14.98:1 on paper) |
| `--muted` | `#685F56` | `#B3AA9C` | Metadata, captions, labels (5.69:1 / 5.08:1 on paper / surface; the reference's #71695F fails on the surface) |
| `--rule` / `--rule-strong` | `#D5CDC0` / `#B9AE9D` | `#49443D` / `#6A6359` | Rules and quiet borders (decorative only) |
| `--control-border` | `#8A8073` | `#7D756A` | Form-field boundaries (3.53:1 / 3.99:1, WCAG 1.4.11) |
| `--signature` | `#FF0018` | `#FF0018` | Signature scarlet: rules, icons, indicators, large text only (3.63:1 / 4.54:1) |
| `--signature-text` | `#C8001A` | `#FF5A66` | Small scarlet text (5.50:1 / 5.95:1) |
| `--interactive` | `#E00016` | `#FF0018` | Feedback on small text on the page background (4.57:1 / 4.54:1): the closest red to the bright scarlet that passes AA in the light theme (section 7) |
| `--focus` | `--signature-text` | `--signature-text` | 2 px focus ring, 3 px offset |
| `--danger` | `#9B1C1C` | `#F2A7A7` | Form errors |

The earlier names remain as aliases until P7-3 to P7-7 move the components: `--ink-muted` → `--muted`, `--parchment` → `--rule`, `--sepia` → `--signature`, `--sepia-text` → `--muted`.

Theme mechanics: the default is `prefers-color-scheme`. The choice is stored in `localStorage` and a `theme` cookie, and in `profiles.preferred_theme` when signed in. A tiny blocking inline script sets `data-theme` on `<html>` before first paint (no flash), and its hash is allow-listed in the CSP.

## 3. Typography

| Role | Font | Notes |
|---|---|---|
| English: display, headings, text | **Gelasio** (variable 400–700, true italic) | Georgia metrics; `display: optional` with a metric-matched fallback (Phase 4 R6) |
| Nepali, all roles | **Noto Serif Devanagari** (variable) | No italic exists: `font-synthesis` never fakes one; Nepali emphasis is shown by a change of ink |
| Interface labels | System sans (`--font-sans`) | No download |

All fonts are self-hosted through `next/font/google` (build time, no runtime requests to Google).

**Which of the two a text takes** (audit of 2026-12-28; checked on every page by `e2e/typography.spec.ts`):

- Headings, titles and every sentence, also on policies, help, cookie texts, registration, account, dialogs and system
  screens: `--font-body`, headings at weight 400 (owner, 2026-12-29). **On phones and tablets (below 64 rem) the headings of the
  reader's account pages are weight 600 again** (owner, 2026-12-30, decision 17); computers, policies, help and public pages
  stay at 400. The rule is in `src/styles/account.css`; a page outside `/account` that belongs to it carries `data-account`. Small headings inside a page (parts of an
  account page, a policy's sub-headings, notices) share one size, 1.1875 rem with line-height 1.35. Exceptions: small-capital
  labels such as "Read next" are labels, and the reader's own name in the account stays 600.
- Labels, buttons, navigation, dates, hints under fields, small print, tables and the contents list of a policy:
  `--font-sans`. Its Devanagari is the same Noto Serif Devanagari, so Nepali never falls back to a computer's own font.
- Form controls inherit; no browser default remains anywhere. The Author Studio keeps its own rules.

**Two independent scales** (owner, 2026-12-16): *compact browsing* for navigation, home, catalogues, cards and footer, and *comfortable reading* for literary text. Phones and desktops have their own values, switched at 64rem, with no fluid scaling across both. Tailwind utilities `text-hero`, `text-display-1`, `text-display-2`, `text-section`, `text-tile`, `text-browse`, `text-work-title` and `text-prose` use them.

| Token | Phone | Desktop |
|---|---|---|
| `--fs-base` (interface body) | 17 px | 17 px |
| `--fs-hero` | 40 px | 68 px |
| `--fs-display-1` / `--fs-display-2` | 28 / 22 px | 40 / 26 px |
| `--fs-section` | 22 px | 28 px |
| `--fs-tile` / `--fs-browse` | 18 / 20 px | 20 / 24 px |
| `--fs-work-title` | 30 px | 44 px |
| `--fs-prose` (English, option B, D12) | 18 px | 21 px |
| `--fs-prose-ne` (Nepali) | 19 px | 22 px |
| `--prose-measure` | full column | 40 rem (about 60 characters) |
| `--space-section` | 40 px | 56 px |

Leading: prose 1.7, Nepali prose 1.8; interface 1.55. Prose, headings and notes keep the measure; **verse, figures and section breaks keep the full 46 rem reading column**, so an authored line is never wrapped by the measure.

Sizing and components: `--target` 44 px (comfortable touch target), `--target-min` 24 px (WCAG 2.5.8), `--icon` 1.25 em with a 1.5 stroke, `--radius-sm` 2 px, `--radius` 4 px, `--control-height` 44 px. Icons: `src/components/ui/Icon.tsx`, a single outline set on a 24 px grid (the four literary forms: feather, book, pen, panels).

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
- **Manga layouts (P7-6 A, 2026-12-25):** phones open image and HTML manga in the scroll layout, everything else one page at a time; a layout or theme the reader chooses is kept for the whole manga. While the pages scroll, a small page number appears in the corner and opens the controls where the reader is; it goes after 2 s.
- **Essay:** a copy of each note in the right margin from 90 rem; the numbered notes list stays the accessible version, and the margin copy is hidden from assistive technology. On narrower screens the note number links to the list instead of opening inline.
- **Contents menu:** the mobile menu is a native `<details>`, so it works before hydration and without JavaScript (OI-17).
- **Deferred to Phase 7 (artistic refinement):** "page N of M", end ornaments, drop caps and a contents drawer styled as a book.

Common to all: reading-time estimate, progress hairline, reactions placed **after** the text (never interrupting it). Owner, 2026-12-27: totals line, a toolbar with Like and Comment in two equal halves, one line to write in, then the comments. Once chosen, a reaction shows as its emoji alone (its name is read out). Who reacted opens as a sheet from the bottom on phones and a box in the middle on wider screens, without a visible heading.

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

## 5b. Identity (owner, 2026-12-28)

- **Gauruh** and **Gaurab Subedi**, in English letters in both languages; the tagline is translated.
- Three originals in `src/assets/brand/originals`; `node scripts/brand-assets.mjs` makes the smaller copies. Never
  redraw, recolour, invert, stretch, crop or animate them; never set the handwriting in a font.
- Smiley: header 48 px (computer) and 36 px (phone, tablet) in a 44 px target; sign-in and registration 56 px; emails
  48 px. Signature: About 150 px, system screens 96 px. Outline signature: footer, in a 110 px area; in the dark theme
  on a cream circle (`--logo-cream`) without a border.
- Browser tabs: `Gauruh` on the home page, otherwise `Page name | Gauruh`; a chapter is `Chapter 3 – Story name`.
- The returning header (P7-5 E2) is on every reader page since 2026-12-28: it leaves when reading down and comes back when
  scrolling up; it stays still on pages with little to scroll, over a field being typed in, and in full screen.
- Footer: one footer everywhere; the compact one was cancelled (owner, 2026-12-28). Brand, Explore, Information. Three columns from 64rem, one centred column below it. The four social
  icons are always there, open a new tab and say so; guests get the sign-in prompt (`GuestPanel`), as on Contact.
- Loading, missing page, error and offline share one look (`.brand-screen`): signature, title, one line, one button.
- The Author Studio (owner, 2027-01-01): the smiley beside "Author studio" (28 px, 32 px on wide screens), the same
  favicon, and `Page name · Author studio · Gauruh` in the tab. Its layout, type and themes stay as they were.

## 5c. Policies, help, consent and account notices (owner's designs, 2026-12-28)

- **Cookie banner:** sticks to the bottom, never covers the end of the page, at most 70% of the window. Two answers of the
  same size, weight and colour: Accept all, Reject all. Preferences: a dialog on computers, a sheet on phones; Escape and Close change nothing.
- **Policies:** one reading column, a contents list beside it from 64rem and folded below that, a short summary on top,
  the draft mark visible until the owner removes it.
- **Help:** four topics as rows with an icon, then one form. Errors stand at their field; nothing typed is lost.
- **Deletion:** its own page. What disappears, what stays, a copy to take along, then the password. The safe way out comes
  first; the red button is the only filled red one on the site.
- **Notices:** title, reason, dates in the reader's own time, what still works, how to ask for a review.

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
- **Interaction feedback (P7-5 E1, 2026-12-18; one colour feedback, owner, P7-8 B, 2026-12-28;
  `src/styles/interaction.css`):**
  - standalone links, clickable titles and icons turn scarlet under the mouse and while pressed, in
    150 ms, and go back. Icon and words change together. No line under them, no movement. This
    replaces the hover underline of OD-06;
  - **the accent is the bright scarlet `#FF0018` (owner, 2026-12-28)**: icons, and words of 24 px or more. Small words
    would fall below WCAG AA with it, so they take the closest red that passes. The four exceptions:

    | Where | Light | Dark | Why |
    |---|---|---|---|
    | Small words on the page | `#E00016` (4.57:1) | `#FF0018` (4.54:1) | `#FF0018` is 3.63:1 on the light page |
    | Small words on a panel, card or the footer | `#C8001A` (4.91:1) | `#FF5A66` (5.22:1) | 2.98 to 4.08:1 there |
    | An icon that belongs to small words | as its words | as its words | icon and words change as one |
    | The Author Studio | unchanged | unchanged | outside this change |

    `e2e/scarlet.spec.ts` measures every one of these on the pages in both themes. Danger, warnings, protected and
    disabled marks, the chosen reaction and the current page keep their own colours;
  - one mechanism: the animated `--tint` and the list of elements in `interaction.css`. A component
    takes `--link-ink`, `--link-muted` or `--link-text`; a new link gets `accent-link` or a line in
    the list. Never give `color` a transition (theme changes stay instant, K1);
  - links inside sentences keep their line, the author's own links in a text included (WCAG 1.4.1);
    current and selected items keep their own mark and colour;
  - coloured collection bars: no approved red is readable on them, so the title keeps its colour and
    a scarlet line appears at the bar's edge;
  - hover applies only where a real pointer hovers, and not while the last pointer was a finger
    (`data-touch` on `<html>`), so a tap never leaves a stuck colour, on hybrid laptops either;
  - pressed buttons scale to 0.98 (links and icons do not), and disabled buttons dim;
  - cards: the arrow moves 3 px and the cover rises 2 px; no zoom and no new shadows;
  - the logos never move (owner, 2026-12-28);
  - in the floating choice of reactions the emoji under the pointer or the focus grows a little
    (150 ms); the choice and the list of names appear in at most 180 ms; the toolbar never moves;
  - with reduced motion nothing moves, and colours change at once;
  - focus rings and current-page marks are unchanged.

## 8. Imagery & ornament

A subtle paper texture (≤ 8 KB tiled SVG noise, 3% opacity, light theme only). Cover images are optional: text-only works get a typographic cover generated from the title (the sharing cards: ADR-032).
