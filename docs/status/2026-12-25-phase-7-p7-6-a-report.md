# Phase 7 P7-6 A: manga and PDF refinements

**Status (2026-12-25): built and pushed once (fa2eaf7, draft PR #20). CI is not green: two failures
of this milestone's own (section 6). A correction is prepared as a local commit (00d4ccc) and waits
for the owner's approval to push.** Branch `design/p7-6-a-manga-pdf`, from `develop` edd1aaf. Decisions OD-07 and OD-08 as approved. No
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

Pushed fa2eaf7.

| Check | Run | Result |
|---|---|---|
| CI (build, E2E, accessibility, types, lint, unit) | 51724785749 | Pass: 511 passed, 85 skipped |
| Repository guard | 51724785641 | Pass |
| Admin auth, Chromium and WebKit | 51724785687 | **Fails:** 245 passed, 2 failed (faults A and B), 8 skipped, 6 did not run |
| Admin auth, Firefox | 51724785687 | **Fails:** fault A, and findings 7 and 12 at their documented places. 8 did not run |
| Design review | 51724762318 | **Fails:** faults A and B; 201 passed, 6 did not run. The review itself: 322 page states, no accessibility finding, overflow only on the six known narrow Author Studio states |

**Fault A, a real fault in protected manga and PDFs, older than this milestone.** The new test of a
protected chapter reported that the private page's strict policy refuses two of the reader's own
styles. My check meant to look only for refused *scripts*; it matched by accident. What it showed is
real. Reproduced locally, with the same style rule, on `develop`'s build and on this one:

- **A finger's swipe does not turn the page** in one-page layout (public pages: it does).
  The rule that gives the swipe to the reader was refused. The older tests swipe with a mouse, which
  never shows this.
- Until the reader's code has arrived, the page stands as wide as the screen (1280 instead of 416 px),
  then shrinks. Seen in WebKit on slow starts: 3 of 40 on `develop`, 4 of 60 here.

**Fault B, in my test only.** The 1:4 cover is shown correctly; the test measured it with its 1 px
border (192 / 49.5 = 3.88 instead of 190 / 47.5 = 4).

**The correction (00d4ccc, local, not pushed).** The touch rule moves into the style sheet; the first
width goes into a style element with the request's nonce. The policy is not loosened. Checked
locally in Chromium, WebKit and Firefox under the same style rule: nothing refused, swipes turn the page
(Chromium, real touch input), the size is right before the reader starts (WebKit 40 of 40). Reader
tests: 18 of 18 and 10 of 10; unit tests 804. About 0.7 KB more script in the manga and PDF reader. The
protected-manga test now requires that nothing at all is refused, swipes by touch and checks the early
size. It needs the CI stack, so **only CI can confirm it**.

**Not measured or run on fa2eaf7,** because an earlier step of the same test files failed: the PDF
blocking time in CI (PDF-07) and six tests in `media.spec.ts` (covers on cards, PDF downloads, original
downloads, the unused bucket, the media panel, Trash). They must pass before acceptance.

**CI figures:** manga chapter script 179,447–179,452 B, blocking time 109 and 73 ms (137 ms before),
layout shift 0.001 (0.08 before). Work pages 164,027–164,032 B, chapters 164,051–164,056 B (limit
164,351 B): no script added. The oldest reports still hold 367 MB, above the 300 MB limit, so the design
review's pictures were not uploaded; the local pictures stand in for them.

## 7. For the owner to know

- **A new layout choice in one chapter now changes the whole manga.** That is the approved
  behaviour, but readers who used different layouts per chapter will notice it.
- The reading direction is still kept per chapter, as before; you did not ask for a change.
- In the administrator's preview, the same layout rules apply, with their own saved settings.

**Still open:** Firefox findings 7, 11 and 12; OI-28; OI-S1; physical phones and tablets, screen
readers; hosted protected PDFs; the owner's real PDF; every release gate.
