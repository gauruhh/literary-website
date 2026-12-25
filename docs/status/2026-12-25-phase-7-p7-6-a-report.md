# Phase 7 P7-6 A: manga and PDF refinements

**Status (2026-12-25): complete, for the owner's acceptance.** On the final push (81ed6e6, draft PR #20)
every required check passes except Firefox, which shows findings 7 and 12 only (section 6c). Branch `design/p7-6-a-manga-pdf`, from `develop` edd1aaf. Decisions OD-07 and OD-08 as approved. No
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

## 6a. The corrective push (8c41204)

| Check | Run | Result |
|---|---|---|
| CI | 51733215928 | Pass: 511 passed, 85 skipped |
| Repository guard | 51733216032 | Pass |
| Admin auth, Chromium and WebKit | 51733215922 | **Fails:** 252 passed, 8 skipped, 1 failed (fault C) |
| Admin auth, Firefox | 51733215922 | **Fails:** findings 7 and 12 only, at their documented places. 39 passed, 3 skipped, 8 did not run |
| Design review | 51733212245 | **Fails:** fault C; 208 passed. The review itself is clean: 326 page states, no accessibility finding, overflow only on the six known Author Studio states |

**Fault C, in my test only.** The private page has wider margins: its page area ends at x = 315, and the
test's finger started at 330, on the arrow beside it. Given the same area locally, a swipe from 330
does nothing and one on the page turns it, for manga and for a PDF. The correction (03f0b2d) starts
the finger on the page.

**What the owner asked to have confirmed**

1. **Touch on protected pages: confirmed in part.** On the real private page in CI, under the
   unchanged policy, nothing is refused and the touch rule is active (Chromium, WebKit, Firefox). The
   swipe itself turns the page in Chromium under the same style rule locally, manga and PDF. The swipe
   on the real private page has **not** yet passed in CI: that is what fault C stopped. A protected PDF
   has no test of its own there; it uses the same reader.
2. **Width before and after the reader starts: confirmed.** Before: checked on the private page in CI
   in WebKit and Firefox (in Chromium the test had stopped by then; correct locally). After: locally in
   all three browsers.
3. **Tall PDF cover: confirmed.** 1:4 kept, at most 192 px tall, the reader on the first screen.
4. **The six blocked media tests: all pass** (covers on cards, PDF downloads, original downloads, the
   unused bucket, the media panel, Trash), in both runs.
5. **Performance** (CI, Admin auth and design review):

   | Page | Script | Layout shift | Blocking time |
   |---|---|---|---|
   | Work | 164,028 B (limit 164,351) | 0 | 78 ms |
   | Story chapter | 164,052 B (limit 164,351) | 0 | 77 ms |
   | Lists | 161,692 B | 0–0.009 | 76–126 ms |
   | Manga chapter | 180,071 B | 0.001 (0.08 before) | 100 and 127 ms (137 before) |
   | PDF work | 321,912 B, and pdf.js's worker | 0 | **170 and 270 ms** |

   **The PDF target of 200 ms is not reliably met:** one of two runs passes. Before this milestone CI
   gave 132 to 307 ms, so two runs do not show an improvement either; the laptop comparison (12% less)
   is the better evidence. What remains is the framework's start and pdf.js's own (Phase 8 D).
6. **Firefox:** no new failure. Finding 12 crashed at 1440 px only this time.
7. **OI-S2:** the corrected test passed in all four runs since; proposed as closed with this milestone.
   **OI-S6:** passes in CI's WebKit in every run; stays open as seen only on this laptop.

**Known limitation, for further verification (PDF-11):** a very fast fling through a long PDF can show
an undrawn page for a moment (WebKit 15 of 150 steps, Chromium 0). It is drawn when the movement ends.

## 6c. The final push (81ed6e6): test, CI storage and documents only

No site code changed since 8c41204.

| Check | Run | Result |
|---|---|---|
| CI | 51741613168 | Pass: 511 passed, 85 skipped |
| Repository guard | 51741613229 | Pass |
| Admin auth, Chromium and WebKit | 51741613295 | **Pass: 253 passed**, 8 skipped (design captures, taken in the design review) |
| Admin auth, Firefox | 51741613295 | **Fails:** findings 7 and 12 only, at their documented places. 39 passed, 3 skipped, 8 did not run |
| Design review | 51741608549 | **Pass: 209 passed.** 326 page states, no accessibility finding, overflow only on the six known Author Studio states |

- **Protected touch: confirmed.** A signed-in reader on the real private page: a finger's swipe turns the
  page forwards and back, in a manga and in a PDF (Chromium, real touch input). The touch rule is active and the
  policy refuses nothing in Chromium, WebKit and Firefox. The policy itself was not changed. The width
  before the reader starts is now checked there in all three browsers.
- **The six media tests** pass in both runs.
- **OI-S2 closed** (owner, 2026-12-25): the corrected test has passed in all six runs since.
- **Performance:** work 164,027–164,030 B, chapter 164,052–164,054 B (limit 164,351 B); manga chapter
  180,071 B, layout shift 0.001, blocking time 67 and 107 ms. **PDF blocking time 147 and 229 ms;** with the
  push before (170 and 270 ms), two of four runs meet the 200 ms target. Not reliably met; PDF-07 stays open.
- **Storage safeguards seen working:** the Firefox report (23 MB) would have taken storage to 412 MB, so it
  was skipped and a 1.6 MB bundle kept instead; the picture batch (7 MB) was skipped too. Every test ran.
- **Storage:** 388.4 MB before, **390.8 MB after**; a Backup adds about 0.2 MB (refused above 400 MB).
  About 250 MB expires by itself on 2026-12-26 (UTC). The latest Backup is still 51694443719; the next is
  due around 00:30 UTC on 2026-12-26 and is the first real proof.

## 6b. Storage and Backups

- **Backups are healthy:** 29 of the last 30 runs succeeded, the latest 51694443719 (2026-12-25 00:31
  UTC). The one failure (2026-12-16) was a refusal because test reports had filled the storage.
  Originals are copied weekly, last on 2026-12-20.
- **Storage is 388 MB; a Backup refuses to upload above 400 MB.** Tonight's fits (about 0.2 MB) if
  nothing else is uploaded first. One more CI run adds about 20 MB and would probably block it. 110 MB
  expires on 2026-12-26 at 14:42 UTC, and another 110 MB at 16:23. **So the next push should wait until
  tonight's Backup has succeeded.**
- **Why it fills up:** two full picture sets (221 MB) and nine Firefox reports (107 MB in all, about
  20 MB each now, mostly for the known findings). The Admin auth reports are the only large uploads
  that do not check the 300 MB limit first.

**Strategy (approved by the owner 2026-12-25; built, workflow files and CI scripts only):**

1. The full picture set (110–170 MB) is uploaded only when asked for, for an acceptance run. Routine
   runs keep the small set (7 MB) and the findings.
2. Both Admin auth reports get the same 300 MB check as the others. When one does not fit, a bundle of at
   most 2 MB for each job keeps the failures' own details, pictures and smallest recordings.
3. The Firefox report is kept one day while findings 7 and 12 are open; a new failure is read the same day.
4. Accepted evidence is still saved on the laptop before it expires, as now.

No limit is raised and nothing is deleted. At the current pace this should keep reports near or below 100 MB.

## 7. For the owner to know

- **A new layout choice in one chapter now changes the whole manga.** That is the approved
  behaviour, but readers who used different layouts per chapter will notice it.
- The reading direction is still kept per chapter, as before; you did not ask for a change.
- In the administrator's preview, the same layout rules apply, with their own saved settings.

**Still open:** Firefox findings 7, 11 and 12; OI-28; OI-S1; physical phones and tablets, screen
readers; hosted protected PDFs; the owner's real PDF; every release gate.
