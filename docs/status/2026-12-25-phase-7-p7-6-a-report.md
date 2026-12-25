# Phase 7 P7-6 A: manga and PDF refinements

**Status (2026-12-25): built, waiting for the CI results and the owner's review.** Branch
`design/p7-6-a-manga-pdf`, from `develop` edd1aaf. Decisions OD-07 and OD-08 as approved. No
migration, dependency, raised limit, weakened check, deployment or branch deletion; no change to
literary content or artwork. Fabricated placeholder pages only. Migrations 17 and 18 stay
unapplied; analytics stays inactive.

## 1. Integration of P7-5 F (done first)

- The two documentation commits were pushed (97f1efd). Required checks: CI, Repository guard, and
  Chromium and WebKit pass. Firefox fails with **findings 7 and 12 only**, at their documented
  places (`reader-account.spec.ts:87`; the scan of a work page showing Continue reading).
- **One new failure, investigated before the merge:** `manga.spec.ts:669` in Chromium, `read
  ECONNRESET` on a visitor's `GET /media/<page>`. The trace shows a connection that had been idle for
  5,414 ms when it was reused; the server closes idle connections at about that age. The same fault
  as OI-S2 (Batch B, idle 5,994 ms), in the test's own request, on a commit that changes documents
  only. The job passed when run again on the same commit (239 passed). The test now opens its own
  connection for each such check; what it checks is unchanged.
- PR #19 was squash-merged as **edd1aaf**. Its files are identical to 97f1efd and the branch is
  kept. On `develop`: CI, Repository guard, and Chromium and WebKit pass; Firefox fails with findings
  7 and 12 only.

## 2. What changed for readers

**Layouts (OD-07)**

- Phones open image and HTML manga in the scroll layout. Tablets, computers and every PDF open one
  page at a time.
- A layout or theme the reader chooses is kept for the whole manga. Only a choice is kept; opening
  a chapter no longer saves one. Choices made before today still count.
- The layout is decided before the first paint, so nothing moves on opening: layout shift 0 in the
  local measurements (0.022 before, on HTML pages).

**When a chapter is finished (OD-08)**

- When the bottom of its last page has been on screen: in every layout, zoomed or not, in full
  screen too, and only once that page has loaded and the layout has been still for a moment.
- It is the reader's own progress, kept in their browser. The author's "complete" status of a work
  is separate and untouched.

**While scrolling**

- A small page number ("3 / 12") appears in the corner while the pages move and goes two seconds
  later. Tapping it brings the existing controls to where the reader is; the pages do not move.
  Escape, or a tap on the page, puts them away.

**PDFs**

- The page stays on screen while a sharper drawing is made after zooming.
- The next page is drawn ahead. In the scroll layout only the pages near the screen are drawn, and
  distant ones give their memory back.

## 3. Faults reproduced first, then corrected

| Fault (reproduced on the unchanged site) | Now |
|---|---|
| Scroll: a tall last page counted as finished with 6% of it seen | Its bottom must be seen |
| Full screen, scroll: a short last page never counted | Counts at its bottom |
| **Safari's engine: a fast scroll through 160 short pages stopped the reader** (more than 100 address changes in 10 seconds) | The address follows after a pause: under 40 changes, no error |
| **"Next chapter" opened the next chapter as far down as the last one had been read** | Opens at its top. Found late, by an existing test; with the scroll layout it could have marked a chapter finished on opening |
| The saved place moved on by one page at each reopening (short pages) | Stays |
| Opening HTML pages at a remembered page moved by about 210 px while others loaded | Stays |
| Turning the phone changed the page | Same page, same point |
| Layout and theme were lost at the next chapter | Kept |
| One-page chapter: the estimated read was not sent in Chromium | Sent once |
| PDF zoom: page incomplete for up to 829 ms | Never |

**Not reproducible here:** the blank page some iPhones may show at high zoom. The drawing is now
kept to 16.7 million pixels on phones, the size believed to be their limit. It needs a real iPhone
(Phase 8 D).

## 4. Measurements, before and after

Local, fabricated files; "heavy" is a PDF with 12,000 lines drawn on each page.

| | Before | After |
|---|---|---|
| Turn to the next PDF page, ordinary: Chromium / WebKit | 33–46 / 77–93 ms | 8–19 / 30–47 ms |
| The same, heavy | 291–453 / 658–737 ms | 8–17 / 29–31 ms |
| Three quick zoom steps, page incomplete (longest) | 605 / 829 ms | none |
| 40-page PDF in the scroll layout: pages drawn at once | 40 (334 MB) | at most 4 (36 MB) |
| Phone, A2 pages at 400%: largest drawing, total | 28.5 million pixels, 441 MB | 16.8 million, 134 MB |
| Script on a manga chapter / a PDF work | 207,833 / 729,361 B | 179,097 / 701,070 B |
| Script on a poem / a story chapter | 163,795 / 162,735 B | 163,791 / 162,731 B |

- The next-page times depend on the page having been drawn ahead, after about a third of a second
  on the current one.
- A very fast fling through a long PDF can still show an undrawn page for a moment (WebKit: 15 of
  150 steps).
- **Blocking time (PDF-07), target 200 ms, not raised.** On this laptop, slowed four times, the PDF
  work went from a median of about 1,060 ms to about 935 ms (12% less), a manga chapter from about
  580 to 540 ms. The cause is now known: the framework's own start (the same on every page), the
  start of pdf.js itself, and validation code the reader never used. Only the last could be removed.
  A pause before opening the file was tried, gained nothing and was taken out. CI figures: section 6.

## 5. Checks before the push

- Typecheck, lint, formatting: pass. Unit tests: 804 pass, including the new ones.
- **New tests, `manga-layouts.spec.ts`** (Chromium, WebKit and Firefox): opening layouts, every
  completion case, the place, the next chapter, the page number, PDF drawing: 18 of 18 pass locally.
  A seventh, a protected manga under the private page's strict script policy, needs the sign-in
  of the CI stack and has not run yet.
- **Existing reader tests**, run locally in Chromium on the real importer's output: 10 of 10 pass.
  Three things in them follow the approved decisions: phone tests about one page at a time now choose
  that layout first; "read to the end" now scrolls to the bottom, and checks that the last page's top
  alone is not enough; the 1:4 cover was added (PDF-08).
- **An older intermittent fault, not from this work (OI-S6):** choosing a chapter in the manga
  chapter list sometimes hangs in WebKit under the test runner on this Windows laptop. Unchanged
  site: 5 of 16 runs; this build: 4 of 16, at the same step. A plain script never fails (24 of 24
  on each). CI's WebKit has passed this test in every run so far. Cause not established.
- Both languages, both themes, phone, phone on its side, tablet, computer, keyboard, touch and
  reduced motion were covered locally. Pictures and figures:
  `..\Phase 7 design evidence\P7-6 A`.

## 6. CI results

To be added after the push.

## 7. For the owner to know

- **A new layout choice in one chapter now changes the whole manga.** That is the approved
  behaviour, but readers who used different layouts per chapter will notice it.
- The reading direction is still kept per chapter, as before; you did not ask for a change.
- In the administrator's preview, the same layout rules apply, with their own saved settings.

**Still open:** Firefox findings 7, 11 and 12; OI-28; OI-S1; physical phones and tablets, screen
readers; hosted protected PDFs; the owner's real PDF; every release gate.
