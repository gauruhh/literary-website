# P7-6 A: manga and PDF refinements (proposal)

**Status (2026-12-25): approved by the owner and built** (OD-07 and OD-08 as recommended; report
`docs/status/2026-12-25-phase-7-p7-6-a-report.md`). Kept as the proposal it was. Requirements: checklist 3.6 (MANGA-02,
MANGA-03, PDF-08, reader verification). Everything in MANGA-00 and PDF-00 stays as accepted. No
migration or dependency is needed. The reader is loaded only where it is shown, so text pages
should gain no script (to be measured).

"Read in the code" below means found by reading the current reader, not yet reproduced in a browser.

## 1. OD-07: default layout (MANGA-02)

**Recommendation:** computers and tablets keep one page at a time. Phones (below 48rem) open image
and HTML manga in the scroll layout. PDFs stay one page at a time everywhere. A layout the reader
chose always wins. The reading direction is settled and not affected.

**Why:** on a 390 px phone the arrows beside the page leave it 278 px (Batch C picture); the scroll
layout gives it the whole 374 px column, about a third wider.

**Needed first** (all read in the code):
- The layout is saved on every visit, whether or not the reader chose it, so a new default would
  not reach chapters already opened. Save it only when chosen, as the direction already is.
- Settings are saved per chapter, so a chosen layout or theme does not follow the reader to the
  next chapter. Keep the settings once for all manga; keep the place and "finished" per chapter.
- The scroll layout shows no page number, and its controls stay at the top of the chapter. Add a
  small page indicator that stays in view and leads back to the controls.
- The server sends the one-page layout. Switching after loading must not move the page: the manga
  chapter's layout shift is already 0.08 (limit 0.1). If that cannot be met, phones keep one page.

## 2. OD-08: when a chapter is finished (MANGA-03)

**Today:** one and two pages: as soon as the last page (or pair) is shown. Scroll: when the last
page reaches the middle of the screen.

**Recommendation:** one rule for every layout: **finished when the bottom of the last page has been
on screen, after that page has loaded.**

| Case | Result |
|---|---|
| The whole last page fits | Counts as soon as it is shown |
| Taller than the screen, or zoomed in | Counts when its bottom is reached; leaving halfway stays unfinished |
| Two pages | The bottom of the taller of the last pair |
| Scroll | The bottom of the last page |

- **Also corrected (read in the code):** in full screen with the scroll layout, a short last page may
  never reach the middle of the screen, so the chapter may never count as finished.
- **Unchanged:** direct page links, Continue reading, refresh, saved settings, and finished chapters
  reopening at page 1.
- **Analytics:** "estimated reads" uses the same moment, so tall chapters would count slightly fewer
  and truer reads. Analytics is not active yet, so no figures are affected.
- One existing test finishes a tall chapter with the End key; it would scroll to the bottom instead.
  New tests cover each row above.

## 3. PDF responsiveness

All four points are read in the code; the effect of each is measured before and after.

| Today | Proposed |
|---|---|
| In the scroll layout every page of the PDF is drawn at once (up to 500 pages) | Draw only pages near the screen and free the distant ones |
| The next page is drawn only after turning to it (images and HTML pages are fetched ahead) | Draw the next page ahead when the browser is idle |
| Changing the zoom clears the page before redrawing it | Keep the old picture until the new one is ready |
| At the highest zoom the drawing can exceed the size some iPhones are believed to allow, leaving a blank page | Limit the drawing size; confirm on a real iPhone in Phase 8 D |

**Blocking time (PDF-07):** 132 to 300 ms in the last eight measured runs, above the reported 200 ms
target in three. Cause not known. Measure where it goes during this work, fix it only if the fix is
small, and keep the investigation in Phase 8 D. The target is not raised.

## 4. Other items

- **PDF-08:** add a fabricated 1:4 cover to the test (test only).
- **Reader verification:** image, HTML and PDF pages, three layouts, both directions, phone and
  computer, both languages and themes, keyboard and touch, accessibility, performance.
- **Not here:** chapter pictures (migration), protected manga and PDFs (P7-6 B and 8 B), real devices
  (8 D), the owner's real PDF (8 F). The J/j letters and grey band stay excluded.

## 5. Order

1. Finished rule. 2. Saved settings. 3. PDF drawing. 4. Phone scroll layout and page indicator.
5. Tests, one push, one report, then stop for review.

The phone default comes last because it depends on steps 2 and 3. It can be left out without affecting
the rest.
