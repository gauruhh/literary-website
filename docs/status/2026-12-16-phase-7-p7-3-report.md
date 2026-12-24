# Phase 7 P7-3: header, footer and shared cards (acceptance report)

Date: 2026-12-16.
- **Branch:** `design/p7-3-chrome-cards`, draft PR #16, stacked on #15 (P7-2, accepted). Not
  merged.
- **Authorisation:** P7-3, granted by the owner on 2026-12-16. P7-4 waits for the next
  authorisation.
- **Unchanged:** no migration, no new dependency, no paid service, no deployment. No literary
  content or artwork changed.

## 1. Implemented components

| Component | What it does |
|---|---|
| **Header**, desktop (from 1024 px) | One compact full-width row, built from the approved specimens. The mark sits in the logo and signature position: a temporary placeholder, named for screen readers. Then Poetry, Stories, Writings and Manga in Gelasio, the current one with a scarlet rule and `aria-current`. Then Search (word and icon), the compact **ने / EN** switch, the theme toggle, and the account icon or the signed-in reader's avatar |
| **Header**, phones and tablets (below 1024 px) | The mark, then Search, the menu, ने / EN, theme and account, all as icons. No visible labels; each has a spoken name. The menu is a native `<details>` with the four forms and their outline icons. It closes on Escape (focus returns to the button), on a press outside it and on a link. It works without JavaScript. The site-name truncation is gone |
| **Signed-in avatar** | `/api/reader-badge` returns only the signed-in reader's own avatar URL and initial, read under RLS with their session. Responses are private and `no-store`. Visitors and administrators get 204 |
| **Footer** (Option C) | Large mark, site name, tagline ("An independent literary space." in true Gelasio italic; the Nepali stays upright), Explore links to the four forms, and the copyright line. The colophon, font names and development wording are gone; the separate preview notice stays. No About, Contact, Privacy or Terms (D8), and no Collections link until D9 |
| **Shared cards** | `WorkTile` (artwork or typographic panel, form, title, metadata; used on pages from P7-4). `CoverCard`, a portrait cover; manga cards in catalogues and search use it. `CollectionCard`, a small book cover in the collection's tone with form, kind, count and arrow. `FormIndicator` (icon and form name) and `TypeCover` |
| **Card metadata** (`PublicationMeta`) | Reading time, or the image count of an image-only work; chapters or pages; short date; a lock and "Protected" for protected works |

**How the components behave:**
- **Per-visitor caching:** pages stay identical for every visitor. The browser asks for the
  reader's badge only when a session cookie exists.
- **Artwork:** shown whole (`object-fit: contain`), never cropped, never recoloured by the theme.
- **Protected works:** never show artwork, reading time or chapter counts (C7).
- **JavaScript:** icons are drawn on the server and passed into the client components, so the
  header's client chunk carries no icon data. The home page fell from 156 to 155 KB.

**P7-2 defect fixed:** the icon component forced `inline-block`, which overrode `hidden`, so the
theme button showed both the moon and the sun.

## 2. Verification

### 2.1 Final runs

Final runs on f67f0cc, the head of the branch:

| Workflow | Run | Result |
|---|---|---|
| CI | 49763902139 | ✅ Unit: 681 passed (65 files). End-to-end and accessibility: 289 passed (280 before P7-3, plus the 9 header widths), 51 skipped. The production build has no specimen route |
| Admin auth, Chromium and WebKit | 49763902254 | ✅ Includes the reader badge, the phone header's account and search, and the axe checks of the account and search pages |
| Admin auth, Firefox | 49763902254 | ❌ **Firefox finding 7 only**: `reader-account.spec.ts:527` C2 "Page crashed" (line 507 before; lines were added above it). The other 26 journeys passed. Not skipped, not reported as passed |
| Design review (full scope) | 49763891009 | ✅ 146 passed. Artifact `design-review` id 16984049193, kept to 2026-12-30 |

The 27 extra skips are the 9 header width tests: they set their own viewport, so they run only
in desktop Chromium, like the existing width tests.

The first design review attempt on f67f0cc failed before any test: the runner could not start
the local Supabase containers. It was re-run unchanged.

**Design review findings:**
- **P7-1 specimens:** 0 axe findings and 0 overflow; coverage complete (92 of 92).
- **P7-0 baseline:** the same 10 axe and 6 overflow states as at P7-2 acceptance. All are older,
  assigned items (section 4): bookshelf spines, the manga test artwork, and the admin pages at
  320–390 px. P7-3 adds none.

**Lab measurements** (mobile 412 px, Slow 4G, 4× CPU):

| Measure | Result |
|---|---|
| CLS | 0 everywhere |
| LCP | 812–1328 ms |
| TBT | 56–104 ms |
| JavaScript | 155–159 KB (limit 160); the home page fell from 156 to 155 KB |
| Fonts | 198 KB in 3 files; 226 KB on the Nepali poem (limits 205 / 230 KB) |

**Screenshots reviewed** (artifact, `baseline/`): `home/ne-light-1440`, `poetry/en-light-1440`
and `manga-catalogue/en-dark-390`. Against the specimens they show:
- the compact header and its active rule;
- the icon row on phones;
- collection book covers in three tones;
- the typographic cover card for a manga work;
- the Option C footer in both themes.

### 2.2 Responsive check

The header breakpoint test (`e2e/foundation.spec.ts`, "header (P7-3)") checks each width from
320 to 1920 px, on `/ne` and `/en/poetry`. At each width it checks:
- nothing scrolls sideways;
- every control sits inside the window and is a 44 px target;
- the forms appear from 1024 px and the menu below it;
- the header is one row;
- the menu closes on a press outside it.

The owner's development server was also checked locally, on content-free pages only (not-found
and empty search):

| Width | Result |
|---|---|
| 320 px | Rightmost control at 302 px of the 305 px usable width; header 57 px |
| 360, 390 and 768 px | No overflow; all controls inside the window and 44 px |
| 1024 px | Desktop row; header 73 px |
| 1920 px | Forms and tools grouped at the right, as in the specimen |

The local check also covered Escape with focus return, outside press, dark mode and the
Gelasio italic tagline.

### 2.3 Accessibility

The axe tags are WCAG 2.0, 2.1 and 2.2 A/AA.
- **Language switch:** the first run found that its names ("English" for a visible "EN") broke
  WCAG 2.5.3, label in name. The names are now "EN (English)" and "ने (नेपाली)". A local axe
  run gives 1 violation with the old names and none with the new ones.
- **Landmarks:** every navigation is named (primary, menu, language, Explore). Icons are hidden
  from assistive technology, and every icon control has a spoken name.
- **Focus and targets:** focus is visible, and the header targets are 44 px. The language links
  are 24 px wide and 44 px high (WCAG 2.5.8).

### 2.4 Tests added or changed

None was weakened.

- **Added:**
  - the header at 9 widths;
  - the reader badge, signed in (initial shown, `no-store`) and signed out (icon, 204);
  - unit tests for the cards (typographic panel, artwork whole and decorative, image count,
    protected work without artwork or reading time, collection tone);
  - cover contrast, 3 pairs;
  - grapheme-safe initials, so a Devanagari cluster is never split.
- **Changed to the approved design:** on phones, search and account are now in the header, not
  the menu. The tests now assert their name, size and position and that they work, which is
  stricter than before. The 44 px checks allow Firefox's sub-pixel sizes (43.5 px threshold,
  the same as the breakpoint test).

## 3. Changed files and commits

**Commits:**
- c11621c: documents;
- 54fc40c: implementation;
- 1174dbc: card test types;
- aa8c153: label in name;
- f67f0cc: sub-pixel tolerance.

**Files:**
- `src/components/layout/{SiteHeader,SiteNav,LocaleSwitch,ThemeToggle,SiteFooter,BrandMark}.tsx`;
- `src/components/literary/{PublicationMeta,MangaCard,CollectionCard,CoverCard,WorkTile,FormIndicator,TypeCover,CardArtwork}.tsx`
  and `cards.test.ts`;
- `src/components/ui/Glyph.tsx`;
- `src/app/api/reader-badge/route.ts`;
- `src/features/reader-auth/initial{,.test}.ts`;
- `src/styles/{chrome.css,globals.css}`;
- `src/config/site.ts`;
- `messages/{en,ne}.json` and `docs/i18n/ne-ui-review.md`;
- `tests/unit/contrast.test.ts`;
- `e2e/foundation.spec.ts`, `e2e-auth/{reader-account,search}.spec.ts`;
- `CLAUDE.md`, `docs/plans/phase-7-plan.md`.

**New Nepali strings for review:**
- `Footer.tagline`, `Footer.explore`, `Footer.rights`;
- `Work.images`;
- `Work.form.*` (singular form names; "लेख" is new).

## 4. Remaining defects and gates

- **P7-4** (home, catalogues, collections, search):
  - the old home and catalogue layouts;
  - the bookshelf spines' label mismatch (P7-0);
  - the index rows' stray "·" before a date when no reading time is known (`PublicationIndex`);
  - a single manga cover spans the full phone width;
  - the Nepali short-date order comes from ICU ("२०२६ डिसेम्बर १६").
- **Real cover images on cards:** they need the catalogue function to return the work's cover.
  That is a migration and needs the owner's approval. Until then, cards show typographic covers.
- **P7-5:** reading pages.
- **P7-7:** the admin pages at 320–390 px.
- **No fix:** the fabricated manga chapter's dark-mode contrast is test artwork, not site chrome.
- **Unchanged:** Firefox finding 7, the manga sandbox finding, the documented test skips and
  every pre-launch gate.
