# Phase 7 P7-5 Batch C: manga and PDF readers, the owner's reader fixes, About

**Date:** 2026-12-18 · **Branch:** `design/p7-5-reading`, draft PR #18 · **Pushed head:** 39cd2b1
(code and tests f21feb9; 39cd2b1 is CLAUDE.md only) · **Held:** this report (local commit).

**Status:** **accepted by the owner on 2026-12-18** within its authorised scope (code 39cd2b1;
report commit 7f84aa6). The owner's decisions on the open items are in section 8.

**Authorised:**

- Batch C (plan section 9b, items 13 and 14, 2026-12-17);
- the owner's manga reader fixes and final reader changes (plan section 9b, "Manga reader fixes
  before the push" and "Final reader changes");
- the owner's reconciliation message (2026-12-17), section 4: verify the independent review's
  concerns A–F within Batch C.

**Not done:** no merge, deployment, migration, dependency, raised limit, paid service or
deletion. No Author Studio redesign. No script on text work or chapter pages. Migrations 17 and
18 stay unapplied. Left to right stays the default reading direction
(`reading_direction default 'ltr'`, migration 20261207120000, unchanged); no saved work or
setting was changed. The project-wide reconciliation and master checklist wait for the owner's
acceptance of Batch C.

## 1. What changed

### 1.1 Manga and PDF readers: page first (items 13)

- **One compact toolbar row.** On narrow screens the page selector stays; layout, direction,
  theme, zoom and full screen sit behind "Reading options" (a disclosure). From 48rem they are
  inline. Every function is kept.
- **Pages fit the screen.** In the one-page and two-page layouts, image and PDF pages fit the
  screen's height at 100%; a spread meets in the middle; the scroll layout keeps the full width.
- **Dark speech-bubble finding:** an imported page now gets an unstyled document's defaults
  (black text on white, light scheme) at zero specificity, so text the file leaves uncoloured no
  longer takes the site's dark-theme colour. The file's own rules still win; the artwork is not
  changed.
- **PDF works:** the cover is a thumbnail (at most 8rem wide on desktop, 6rem on a phone, and,
  from the review's concern E, at most 12rem tall whatever its shape), so the reader starts on
  the first screen. The reader is named "PDF reader".

### 1.2 About (item 14)

`/ne/about` and `/en/about` with clearly labelled placeholders only. No biography or wording was
invented. Noindex, not in the sitemap, no footer link.

### 1.3 The owner's manga reader fixes (long pages)

| Problem | Now |
|---|---|
| Arrows | Only the pages scroll sideways; the side arrows sit outside that area, stay in view along the whole page at every zoom and never cover the artwork. Previous page / Next page follow the page, before chapter navigation, in reading order. On the last page, "Next chapter" with its title. |
| Page turn | Every turn (arrows, buttons, keys, swipe, page selector) shows the top of the new page with the counter. Opening the reader and changing settings do not move the page. |
| Theme | Light is light and Dark is dark whatever the site's theme; "As the device" follows the device. Controls stay readable; the artwork keeps its colours. |
| Zoom | 50, 75, 100, 125, 150, 200, 300 and 400%, the same steps for buttons, keys and pinch; the percentage button returns to 100%. The whole page is scaled as one picture (a transform), so nothing reflows. The place in view is kept; smaller pages are centred; larger pages pan by mouse, touch and keyboard. |

**Measured zoom (desktop, a placeholder bubble):** text 11 / 22 / 44 px and text width
88 / 176 / 352 px at 50 / 100 / 200%: exactly proportional. An earlier version with CSS `zoom`
re-laid text about 5% narrower at 200% and was replaced.

### 1.4 The owner's final reader changes

- **Full screen:** real full screen where the browser gives it. Where it is missing, refused or
  does not start within 1 second, the reader fills the browser window instead; the page behind
  does not scroll and is inert. The same button and Escape close it; page, zoom, theme, place and
  focus are kept. If real full screen starts late, the window-filling mode ends: never both.
- **Where a chapter opens:** Previous/Next chapter links, and the one after the last page, open a
  manga chapter at page 1 (`#p-1`). A finished chapter opens at page 1 from the chapter list. An
  unfinished chapter keeps its saved place (chapter list, Continue reading, refresh); a direct
  page link still works. Text chapters open at their top, with no script added.
- **The J/j letters and grey band:** the check never finished and was removed as instructed.
  Nothing showed that the reader causes either. Not investigated further.

### 1.5 The independent review's concerns (owner's message, section 4)

| | Concern | Finding | Action |
|---|---|---|---|
| A | Full screen answered late | **Genuine.** After closing the window-filling mode (button, Escape, quick repeated taps), a late "yes" from the browser still opened full screen, and a late "no" reopened the window-filling mode. | Fixed: a cancelled request stays cancelled; a late "yes" is left at once. Tested: late yes, late no, rapid taps. |
| B | Clean-up and scroll restoration | **Genuine.** Following the next-chapter link while expanded left the old, hidden chapter in full screen; Back showed the reader still marked expanded. In React's development Strict Mode the place would not have been restored (visitors unaffected). | Fixed: leaving the page ends real full screen and the window-filling mode and resets the state; the flag resets on every mount. Tested for both kinds, forward and Back. |
| C | Scroll layout jumps | **Genuine.** Opening the scroll layout at page 1 jumped past the title; leaving it from far down could leave the window near the footer. | Fixed: no jump at page 1; leaving brings the shown page into view. A saved later page still restores. Tested. |
| D | When a chapter counts as finished | Explained, unchanged. One-page and two-page layouts: the last page (or last pair) is on screen, even before scrolling to the bottom of a long final page. Scroll layout: the last page reaches the middle of the screen. | **Owner's decision** whether to keep this rule. |
| E | Unusual PDF cover shapes | **Genuine.** A very tall cover could stand 288–384 px high and push the reader down. | Fixed: at most 12rem (192 px) tall; proportions kept, nothing cropped. Tested with the cover's fit rules and its rendered size. |
| F | PDF blocking time | Open. Reported-only target (200 ms); this run 205 ms, earlier 148–307 ms (216 ms before the zoom change). | No limit raised. For the issue register. |

## 2. Tests

**New `e2e-auth/manga-reader.spec.ts`** (Chromium; fabricated placeholder works `e2e-tall-<run>`,
3 pages of 1,200–1,600 px each with placeholder bubbles):

- arrows at the top, middle and bottom of a tall page; the page top after every kind of turn; no
  jump on opening or on changing settings: desktop 1024×487 and phone 390×664, both directions,
  100% and 200%, and 320 px;
- the three reader themes with the site light and dark and the device the other way; the artwork's
  own colours unchanged; axe;
- zoom 50–400% with measured text size, centring, kept place, reachable edges, keyboard panning of
  the focusable page area, keys and pinch;
- the two-page and scroll layouts; the next chapter at `#p-1`; the last chapter offers no way on;
- full screen: real, refused, never answers, unsupported and starts late, at desktop and phone
  sizes; a late answer after closing; rapid taps; leaving the page and Back;
- chapters: finish chapter 2, then Previous chapter opens the finished chapter 1 at page 1; an
  unfinished chapter keeps its place;
- the Author Studio preview.

**Changed:** `e2e-auth/manga.spec.ts` (finished chapters reopen at page 1; image and PDF pages at
50% and 200%, the turn buttons), `e2e-auth/media.spec.ts` (PDF thumbnail, first-screen reader,
tall covers), `e2e-auth/autosave.spec.ts` (OI-28, section 3.3). Nothing was skipped or weakened
to obtain a pass.

**Pre-push checks on the temporary branch `diag/p75-batch-c-249fffb`** (Chromium, no uploads):
13 runs; failures fixed along the way are listed in section 3.4. Final run **50063934324: 95
passed**.

**Local:** format, lint, typecheck; unit tests 73 files, 746 passed.

## 3. Required runs (head 39cd2b1)

| Workflow | Run | Result |
|---|---|---|
| Repository guard | 50211269089 | ✅ |
| Database | 50211268960 | ✅ |
| CI: typecheck, lint, format, unit | 50211269127 | ✅ |
| CI: build, E2E, accessibility | 50211269127 | ✅ 341 passed, 51 skipped, 0 failed |
| Admin auth, Chromium and WebKit, attempt 1 | 50211268979 | ❌ 214 passed, 1 failed, 3 did not run, 8 skipped. The failure is a test race unrelated to Batch C (section 3.1) |
| Admin auth, Chromium and WebKit, attempt 2 (that job only) | 50211268979 | ✅ 218 passed, 8 skipped, 0 failed (the part-order test passed) |
| Admin auth, Firefox | 50211268979 | ❌ **finding 7** only: "Page crashed" at C2 (`reader-account.spec.ts:594`); 32 passed, 3 skipped |
| Design review | 50211264424 | ✅ 190 passed; 310 page states, every one with no sideways overflow and axe clean; the picture batch uploaded (7 MB) |

The 161 "Could not load the catalogue" server messages in the CI E2E job are expected: that job
has no database (162 in the accepted run 49981002171).

### 3.1 The part-order failure (attempt 1)

- **What failed:** `manga.spec.ts:960` ("structure: parts, a chapter's part and cover, page
  order"), line 979. The test adds two parts, then reads the database at once; it found one.
- **Why:** the add-part form (`src/features/structure/forms.tsx`, `useActionState`) keeps the
  first "Part added." message while the second part is saving. The test's wait for that message
  therefore passes immediately after the second click, and the read can come before the second
  part is stored. The site behaves correctly; the test reads too early.
- **Not Batch C:** neither this test nor the admin structure code changed in Batch C
  (`git diff 88bc36f 39cd2b1`). It passed in the earlier diagnostic runs.
- **Smallest fix (proposed, not made):** wait for the stored order (`expect.poll`) instead of
  reading it once. The check itself stays. Not pushed, to keep the single push; for the owner's
  decision. It passed when only that job was re-run (attempt 2), as an intermittent race would.

### 3.2 Firefox

Finding 7 only, as expected (option a, Phase 8). Finding 11 did not appear in this run; it stays
open. No new Firefox failure.

### 3.3 OI-28 (autosave crashed-tab test)

The authorised smallest change (6319ab0): save requests are refused for the whole browser context
from the moment it goes offline and allowed again before the reopened tab must save. The check
and the editor are unchanged. It passed in both attempts. Passing does not close an intermittent
issue: OI-28 stays open, to be watched.

### 3.4 Failures fixed before the push (diagnostic runs)

| Run | Failure | Kind | Fix |
|---|---|---|---|
| 4 | Manga chapter CLS 0.106 > 0.1: pages had no width before measuring | Code | Final widths at first paint (0c69648); CLS 0.08 |
| 5 | Text 1.898× instead of 2× at 200% (CSS `zoom` re-lays text) | Code | Transform scaling (b60dd40) |
| 6 | Two readers found: Next keeps the previous page hidden after navigation | Test | Address the reader on screen (62f5942) |
| 7 | Phone, refused full screen: the page behind moved (474 → 318 px) | Code | A spacer keeps the reader's place (cbc545f) |
| 8 | axe `scrollable-region-focusable` at 125% on a phone | Code | The zoomed page area is focusable and pans by keyboard (9b4a1d4) |
| 10 | Back after leaving in full screen showed the reader still expanded | Code | Reset on leaving (c50c97d) |
| 10–12 | The tall-cover and scroll-layout checks | Test | Read the page selector; check the cover's fit rules (d964a75, f21feb9) |

## 4. JavaScript, exact

**Method:** `measure()` (Chromium, 412 px, Slow 4G, 4× CPU, no session), now printing exact bytes
(77e4032). Two builds of the same commit 39cd2b1: design review (DR) and Admin auth (AA).

| Page | Accepted (17e3525) | Now, DR | Now, AA |
|---|---|---|---|
| Work (poem ne/en, essay, image-only) | 163,816 | **163,818** | **163,819** |
| Chapter (text) | 163,796 | **163,798** | **163,799** |
| Home, poetry list | 160,490 | 160,491 | 160,493 |
| Search (with a query) | 160,776 | — | 160,779 |
| Manga chapter (reader loads on demand) | 201 KB | — | 207,994 (203 KB) |
| PDF work (reader and pdf.js on demand) | — | — | 349,350 |

- **No script was added to text-reading pages.** The only client modules Batch C changed are the
  manga reader and its media pages (`MangaReader.tsx`, `MediaPages.tsx`), loaded on demand only on
  manga chapters and PDF works. The other changes are server components (About, `ChapterView`,
  `WorkView`, `WorkCover`, the server-only `Icon` paths), messages and CSS.
- **The 1–3 byte differences are build noise:** the two builds of the same commit already differ
  by 1–2 bytes (work 163,818 vs 163,819; home 160,491 vs 160,493). A chunk-by-chunk comparison of
  decoded sizes was not repeated this time.
- **Headroom:** the check passes while the rounded figure is at most 160 KB, that is up to
  164,351 bytes. Work 532–533 bytes, chapter 552–553 bytes (accepted: 535 and 555). The limit is
  unchanged.
- **Manga chapter:** about 2 KB more than before, from the reader's new functions (full screen
  backup, zoom boxes, page turns). Not a text-reading page; the reader was already loaded on
  demand.

**Other lab figures (same method):**

- Manga chapter: LCP 856 ms, CLS 0.08 (0.068 before Batch C; the extra comes from the new
  Previous/Next row under the page), TBT 91 ms.
- PDF work: LCP 840 ms, CLS 0, TBT **205 ms** against the reported-only 200 ms target (concern F).
- Text pages: LCP 888–948 ms, CLS 0, TBT 90–106 ms.
- Nepali work pages load 226 KB of fonts in 4 files (within the approved 230 KB allowance);
  manga chapter 228 KB in 5 files.

## 5. Accessibility

- **Correction (2026-12-25):** "no sideways overflow", here and in the table above, is true of the
  reader pages. The run also recorded six narrow Author Studio states that overflow (P7-7).
- **Design review:** 310 page states (P7-0 current site 218, P7-1 specimens 92), every one axe
  clean (WCAG 2.2 AA) with no sideways overflow, including the manga chapter, manga work, manga
  catalogue, image and PDF pages, PDF work and About, in both languages and both themes.
- **Reader tests:** axe clean in the three reader themes against both site themes and at 125% on
  a phone; keyboard operation of the options disclosure, page turns, zoom and panning; full screen
  keeps focus and Escape.
- **Not done:** no screen-reader listening session (pre-launch gate); no physical-device test.

## 6. Pictures

**Folder:** `..\Phase 7 design evidence\`

| Subfolder | What |
|---|---|
| `P7-5 Batch C review\before (reader as accepted in P7-4, 3dc40d4)` | Existing before set: `manga-chapter`, `manga-work`, `manga-image-pdf-pages`, `pdf-work`. About has no before |
| `P7-5 Batch C review\after (39cd2b1)` | 40 pictures: `manga-chapter`, `manga-work`, `manga-image-pdf-pages`, `pdf-work`, `about` |
| `P7-5 ending and comments review\after (39cd2b1)` | 64 pictures, the after set held over from the ending/comments review: `reading-poem-series`, `reading-essay`, `reading-chaptered`, `reading-final-chapter`, `comments-empty`, `comments-three`, `comments-four`, `comments-open` |

Each page: both languages, both themes, phone (390) and desktop (1440). Each after folder holds
`SHA256SUMS.txt`, `SOURCE.txt` (artifact 17189893796, run 50211264424, sha256:40d0f23a…6905) and
the design review's findings summary. Nothing existing was moved or deleted.

## 7. Open items and decisions

- **Decision (D, minor):** keep the current definition of a finished chapter (section 1.5)?
- **Decision (minor):** fix the part-order test race (section 3.1) with the next push?
- **Open, Phase 8:** Firefox findings 7 and 11.
- **Open:** OI-28 (watch); PDF blocking time (concern F).
- **Unapplied:** migrations 17 and 18.
- **Nepali wording:** the new strings (reader options, full screen, next chapter, PDF reader,
  About placeholders) are on `docs/i18n/ne-ui-review.md` for the owner's review.
- **Temporary branch** `diag/p75-batch-c-249fffb`: kept (no deletion authorised); never merged,
  no uploads. It can be deleted with your approval.
- **Next:** after the owner's acceptance of Batch C, the project-wide reconciliation and the
  master checklist (`docs/plans/master-project-checklist.md`), then stop for approval of the next
  milestone.

## 8. The owner's acceptance and decisions (2026-12-18)

- **Accepted** within the authorised scope. The accepted Batch A, Batch B, ending/comments and
  Batch C behaviour is preserved; it is not rebuilt without a genuine regression or a separately
  approved requirement.
- **Concern D:** the completion rule is unchanged. A P7-6 item reviews completion on unusually
  tall final manga pages (plan section 9b); a proposal comes before any change; no change to
  analytics now.
- **Part-list test race (section 3.1):** the smallest test-only correction is authorised: the
  test waits for the stored order (`expect.poll`) with the same assertion and the same expected
  order. Made as a local commit; it goes with the next authorised code push, not on its own.
  Original failure: run 50211268979 attempt 1; successful rerun of that job: attempt 2.
- **Temporary branch** `diag/p75-batch-c-249fffb`: kept for a later housekeeping review; no
  deletion.
- **Still open:** Firefox findings 7 and 11, OI-28, concern F, physical-device verification,
  screen-reader listening, hosted verification and the other release gates. Migrations 17 and 18
  stay unapplied.
- **JavaScript:** the exact figures in section 4 stand; the chunk-by-chunk comparison was not
  repeated. No added script on text-reading pages remains a rule.
