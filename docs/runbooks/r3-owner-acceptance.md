# R3 owner acceptance: text reading pages (Phase 4)

Functional behaviour is verified automatically, with fabricated placeholder works on the CI
Supabase stack. What remains for the owner is subjective: whether the pages look and feel
right.

## Automated coverage (no owner action)

| Earlier manual step | Covered by |
|---|---|
| 1–3 Set-up of placeholder works | `e2e-auth/publishing.spec.ts` creates a story with chapters, a poem, a series and an essay with a footnote |
| 4–5 Previous and next in a series, and "All works in…" | publishing.spec: "a series lists its published works…" (link targets and order) |
| 6 Neighbours follow reordering | the same test: reorder, then check the links |
| 7 An unpublished work drops out | the Trash test: the trashed poem is gone from the story's neighbours, home and Poetry, and returns 404 |
| 8–9 Continue reading, and the scroll position restored | the chapters test: stores the chapter, scrolls near the end, then the link opens the chapter scrolled |
| 10 Not shown in a fresh browser | the chapters test: a fresh visitor sees no link |
| 11 Margin notes from 1440 px | the essay test: at 1600 px the note is visible, outside the column, with no overflow |
| 12 No margin notes on narrower screens; note links | the essay test: at 1280 and 390 px, note → list → back |
| 13 Screen readers meet each note once | the essay test: the accessibility tree holds the note once, and axe is clean |
| 14 Centred column, no sideways scrolling, verse intact | the publishing test at 360/768/1280/1920/3440 px; verse golden tests; `e2e/foundation.spec.ts` widths |
| 15 Mobile menu, Escape, focus, no JavaScript | foundation.spec: menu tests, including JavaScript disabled |
| 16 Full-width header, footer, hero and listings | foundation.spec "page widths" at 360–3440 px; series-page width test |
| 17 New works listed, unpublished ones not | publishing.spec: home and listings after publishing and after Trash |
| 18–19 Theme on the not-found page, no console error, persistence | foundation.spec: theme tests and "the not-found document keeps the stored theme…" |
| 20 Clean-up | nothing to clean: CI uses a disposable local database |

## Owner checks (subjective only)

Screenshots come from the **placeholder-screenshots** artifact of the latest Admin auth run.
On GitHub, open the repository's **Actions** tab, then the run, then **Artifacts**. The images
are fabricated placeholder pages, at the widths shown in their file names.

1. **Full width.** Look at `home-1920.png`, `poetry-1920.png` and `series-1920.png`. Do the
   homepage and listings use the screen as you intended, with no wasted side margins?
2. **Reading comfort.** Look at `poem-1280.png`, `story-1280.png` and `essay-1600.png`, the
   essay with its margin note. Do the poem, story and essay columns feel comfortable to read?
   Do the margin notes sit naturally?
3. **Mobile.** Look at `home-390.png`, `poem-390.png`, `chapter-390.png` and
   `menu-open-390.png`. Optionally, try `npm run dev` on your phone or with DevTools device
   mode. Does reading and moving around feel natural on a phone?
4. **Structure.** Overall, does it match the agreed structure: full-width navigation, hero and
   footer; wide listings; centred reading columns; nothing redesigned?

Reply "R3 accepted", or give the check number and what you would like changed. The owner's
acceptance is required to close R3; Claude does not record it without that reply.

## Result (2026-12-10): delegated acceptance

The owner delegated the objective functional and visual acceptance to Claude (directive
2026-12-10); subjective artistic approval is reserved for Phase 7.

- **Automated:** final runs for f9a68e5. CI 48446668901: 315 unit, 215 E2E (17 skipped). Admin auth 48446668844: 94/94.
- **Defects found and fixed during verification:**
  - note references had a zero-height hit area, because the base styles give `<sup>` line-height 0 (pre-existing; now a 24 px target, asserted at 1280 and 390 px);
  - two test faults: the Nepali note digits, and substring name matching.
- **Screenshot review** (`placeholder-screenshots`, Admin auth 48446668844), against DESIGN.md 5a and the reading-mode notes:
  1. **Full width:** header, footer and masthead run edge to edge. The series page lists across the full width. No horizontal overflow. Pass.
  2. **Reading comfort:** poem, story and chapter columns are centred at about 48 rem with comfortable lines. The verse spacing in the story is preserved exactly. The essay note sits in the right margin at 1600 px. Pass.
  3. **Mobile:** the chapter at 390 px reads in a single column. The contents menu opens as a numbered list over the page. Pass.
  4. **Structure:** matches the hybrid layout (full / wide / reading / viewport). The visual identity is unchanged. Pass.
- **Follow-ups (not blocking):**
  - The home and Poetry screenshots captured the loading notice, because the test didn't wait for the listing. The screenshot test now waits for the listing to load.
  - The footer copy "Foundation preview. No real works have been published yet." is out of date now that listings show published works. It is launch copy, to be decided with the site name (OI-13, Phase 7).
