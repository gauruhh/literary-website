# Phase 7 P7-5 F: opening pages, chapter navigation and collection links

**Status (2026-12-25): accepted by the owner within its implemented and verified scope (1335c17,
draft PR #19, not merged; section 9).** Every required check passes except Firefox, which shows only
page crashes (findings 7 and 12; section 8). The first CI run
showed two test faults of mine and no fault in the site (section 6); one approved, test-only push
corrected them (section 7). Branch
`design/p7-5-f-reading-navigation`, from `develop` 22a2a33. Fabricated placeholder works only.

## 1. Integration of P7-0 to P7-5 E (done first)

- The five stacked PRs were verified and put on `develop` as **one squash commit, 22a2a33**, by a
  plain fast-forward. Its files are identical to the accepted 330ccee. No force-push; public
  history was not rewritten; migrations 17 and 18 are files only.
- `develop` checks on that commit: CI, Database, Repository guard and Backup restore test pass.
  Admin auth: Chromium and WebKit pass; Firefox fails with finding 7 only.
- **Two things to know:**
  - I closed the PRs before noticing that the Chromium/WebKit job had been *cancelled*, not
    passed (the runner stalled while installing browsers; no test ran). A rerun of the same
    commit passed: 221 passed, 8 skipped. The order you asked for was not kept, though the result
    is the same; a correction is on PR #18.
  - You named PRs #14 to #17. I also closed #18, because its content is in the same commit. No
    branch was deleted.

## 2. What was built

**Opening pages (stories and manga in chapters)**

- **Start reading** is the first action. A returning reader sees **Continue reading: <chapter>** in
  exactly its place, with **Start from the beginning** beside or below it. Nothing moves.
- For a story, starting over keeps the saved place until the reader scrolls in chapter 1. For a
  manga the place moves as soon as chapter 1 opens (the accepted reader's own rule).
- The work's total reading time is shown when every chapter's is known.
- A manga (and a story with a cover) has its cover beside the title; on phones the cover is
  centred with a full-width button. Manga chapters are cards by part, without pictures.

**Chapter navigation**

- From 1280 px wide: all chapters beside the text, the current one with a scarlet line, a tinted
  background and `aria-current`. The text column neither moves nor narrows. Below that: one line,
  "All chapters 2 / 3", which opens the list.
- More than 12 chapters: the ten around the current one, with "Earlier chapters" and "Later
  chapters" to open. Chapters are not fetched ahead.
- "Chapter 2 of 3" and the chapter's reading time are in the opening. In manga the page still comes
  first, so the list follows the reader.
- Between manga chapters the footer has only the logo, tagline, copyright and Back to top. The last
  chapter and every other page keep the full footer.

**Collections**

- A line under a work's title: "In: <collection>", at most two by name, then "and N more".
- Collection pages: the total reading time only when every entry is a public text with a known
  time; up to two other collections (a sideways shelf on phones); **Explore all collections**.

**Protected works:** visitors see no time, chapters or membership. A reader with access gets the
navigation inside the protected address, and no reading time.

No migration, dependency, raised limit, literary change or artwork change.

## 3. JavaScript

Same data and same measurement for both builds (local):

| Page | `develop` | P7-5 F |
|---|---|---|
| Poem, essay, story and manga opening | 164,073 B | 164,029 to 164,031 B |
| Chapter (3 and 60 chapters, English and Nepali) | 162,969 B | 162,969 to 162,971 B |
| Manga chapter | 208,113 B | 208,113 to 208,115 B |
| Collection, listing | 161,693 B | 161,692 to 161,693 B |

- The rule for "Start from the beginning" first added 17 B to chapter pages; the same small file
  was simplified until it was even. The last 2 B changed between two builds that differ only in a
  style: file names, not code.
- The lists are HTML. A chapter page of the 60-chapter story is about 13 KB larger to download
  (32 KB instead of 19 KB, compressed), because the list is there for wide and narrow screens.

## 4. Local checks

- Unit tests 766 passed; type check and lint pass.
- `e2e-auth/reading-navigation.spec.ts` (new; Chromium, WebKit and Firefox in CI) was rehearsed on
  this laptop against fabricated stand-in data. The behaviour tests passed in all three browsers;
  the accessibility test (14 page states) passed in Chromium. The sign-in part and the database
  set-up run only in CI.
- Two problems showed up locally, **both also on unchanged `develop`**:
  - **WebKit on this laptop** sometimes starts the main part of a page very late or not within
    many seconds, so nothing is saved and Continue does not appear (24 of 25 rounds on `develop`
    in a bad spell; none in other runs). Likely the laptop's shortage of memory; the cause is not
    proven. Nothing in CI tested Continue reading in WebKit before; the new tests do.
  - **Firefox (finding 7):** the crash can now be reproduced every time: 12 of 12 on `develop` and
    12 of 12 on this branch, with the same steps (several page loads and accessibility scans in
    one tab). The steps are saved with the evidence for Phase 8. No fix was attempted.

## 5. Evidence

Before and after pictures (19 each: both languages, light and dark, phone and desktop) are on the
owner's laptop, in the folder "P7-5 F" of the Phase 7 design evidence. Two sheets there show the
representative ones: `representative-desktop.png` and `representative-phone.png`. The phone pictures
of the collection shelf were taken again with the final spacing. CI's own full set was not
uploaded (it would have passed the 300 MB storage limit).

## 6. First CI run (6151d71, 2026-12-25)

| Check | Result |
|---|---|
| Repository guard; type check, lint, format, unit tests, coverage | Pass |
| Build, E2E, accessibility (51663941550) | **Fails:** 510 passed, 85 skipped, 1 failed (fault B) |
| Admin auth, Chromium and WebKit (51663941574) | **Fails:** 235 passed, 8 skipped, 2 failed (fault A, once in each browser), 2 did not run |
| Admin auth, Firefox (51663941574) | **Fails:** 37 passed, 3 skipped, 2 failed (fault A and finding 7), 3 did not run |
| Design review (51663933963) | **Fails:** 200 passed, 1 failed (fault A), 1 did not run. The review itself is clean: 326 page states, none with an accessibility finding; overflow only on the six known narrow Author Studio states (P7-7) |

The Database workflow did not run: nothing under `supabase/` changed.

**Fault A: the new protected-work test expects the wrong language.** Signing in opens the page in
the reader's *saved* language (existing, intended behaviour, `reader-auth/actions.ts`). The test
reader's is Nepali, so the link is `/ne/account/read/...`; the test expects `/en/...`. The older
protected-work test accepts either language.

**Fault B: my OI-S4 correction stops one Firefox test.** The menu helper now waits with
Playwright's `waitForFunction`, which never returns in Firefox when JavaScript is off (reproduced on
the laptop on an empty page; Chromium and WebKit are not affected). The test "works without
JavaScript" therefore ran out of time in all three attempts, before it opened the menu. It passed
before that correction.

Both are corrected in section 7.

### What that run confirmed, and what it did not

- **Continue reading in WebKit: confirmed.** Start, Continue and Start from the beginning pass on
  desktop and phone in WebKit, Chromium and Firefox, each at the first attempt. This is one CI run
  per browser. The late start seen in WebKit on the laptop did not appear; its cause is still not
  proven.
- **Protected works: partly confirmed.** Passed in all three browsers: a visitor sees no time,
  chapters, membership or text of the work; and the existing journey (protect, unlock, revoke,
  change the key, make public). **Not confirmed in a browser**, because the test stopped first: that
  a reader with access sees no reading time or membership, and that the chapter list stays inside
  the protected address. The code builds those links from the protected address.
- **Accessibility: confirmed in Chromium only.** The design review found nothing on the new pages in
  both languages and themes, and the 14-state test passed in Chromium on the laptop. In CI that test
  **did not run in any browser**, because it follows the test stopped by fault A.
- **Performance: within the limits, no script added.** CI figures (limit 164,351 B): openings
  164,030 to 164,035 B (E3: 164,076); first chapter 164,055 to 164,060 B (E3: 164,057; the few bytes
  vary between builds); a middle chapter 162,970 B; listings and collections 161,692 to 161,693 B
  (E3: 161,693). The new pages show their main content in 0.90 to 0.92 s (simulated phone), with no
  layout shift.
- **OI-S4: not closed.** The phone WebKit menu tests passed without a retry, but the correction
  caused fault B.
- **Firefox finding 7: open, unchanged in kind.** This time the page crashed during the accessibility
  scan in C3 (reactions), a place already on record; C2 and C4 did not run after it. `develop`
  crashed at C2.

### Integration (checked again)

`develop` on GitHub is 22a2a33 and its files are identical to the accepted 330ccee. PRs #14 to #18
are closed, not merged individually, and their branches exist. CI, Database, Repository guard, Backup
restore test, and Chromium/WebKit pass on it; Firefox fails with finding 7 only. The first daily
Backup after the integration had not run yet (the last, on 2026-12-24, was before it).

## 7. Corrective push (approved by the owner, 2026-12-25)

Two test files and these documents; no site code. No check was removed.

- **Protected works (OI-S5).** The test reads the reader's saved language from the database, asks for
  the page in the *other* language and requires the saved one after sign-in. New: signed in without
  access, the reader gets the key form and nothing of the text. With access, every check runs in
  both languages: the text is there, no reading time in either wording, no membership, and Start,
  Continue, Start from the beginning and the chapter list all stay inside the protected address.
  (Accepting either language alone would have emptied the reading-time check: it looked for the
  English words on a Nepali page.)
- **OI-S4.** The menu helper still waits for the header to stop, but asks in a way that also works
  in Firefox without JavaScript. The mid-slide test still does not wait.
- **Accessibility test.** The same 14 states and rules. It now tries every state and names each one
  that fails, instead of stopping at the first; any failure still fails the test.

**Rehearsed on the laptop** (stand-in data and a fabricated sign-in): protected test 12 of 12
(three browsers, both saved languages); accessibility test passes in Chromium and WebKit; phone menu
14 of 14 in phone WebKit and Chromium, and "works without JavaScript" 4 of 4 in Firefox.

**Firefox, apart from finding 7:** the accessibility test crashes on one state, a work page showing
Continue reading, at both widths; the other 12 states pass. **Not caused by P7-5 F:** the same scan
under Playwright's test runner crashes in 8 of 8 runs on unchanged `develop` and 8 of 8 here. From a
plain script the same page scans clean, 48 of 48. It is treated as finding 7 (the page crashes during
a scan); that both have one cause is likely, not proven. The steps are kept with the evidence.

## 8. Final CI results (1335c17, 2026-12-25)

| Check | Result |
|---|---|
| Repository guard; type check, lint, format, unit tests, coverage | Pass |
| Build, E2E, accessibility (51682715508) | Pass: 510 passed, 85 skipped; 1 needed its retry (Firefox, finding 11) |
| Admin auth, Chromium and WebKit (51682715439) | Pass: 239 passed, 8 skipped, none left unrun |
| Admin auth, Firefox (51682715439) | **Fails:** 40 passed, 3 skipped, 2 failed, both "Page crashed" |
| Design review (51682709298) | Pass: 202 passed; 326 page states, no accessibility finding; overflow only on the six known narrow Author Studio states (P7-7) |

- **Signed-in protected work: confirmed in Chromium, WebKit and Firefox,** as described in section 7:
  the saved language, no access, access, and navigation inside the protected address.
- **Accessibility: confirmed in Chromium and WebKit,** all 14 states. In Firefox 12 of 14 pass; the
  scan crashed on the other two (a returning reader's page, at both widths). No accessibility
  problem was reported in any browser.
- **Firefox, apart from finding 7:** everything new in P7-5 F passes, Continue reading and the
  protected work included. The two failures are C2 (its usual place) and the scan above, which also
  crashes on unchanged `develop` (section 7). Finding 11 (admin sign-in scan) crashed once and
  passed on the retry. All three stay open for Phase 8.
- **OI-S4: closed.** The phone menu tests pass without a retry: in phone WebKit and Chromium including
  the one during the header's slide, and without JavaScript in Firefox too (the slide test runs only
  in the phone projects). **OI-S5: closed.**
- **Performance** (JavaScript limit 164,351 B; site code identical to the first run):

| Page | JavaScript | E3 |
|---|---|---|
| Work openings | 164,030 to 164,033 B | 164,076 B |
| First chapter | 164,055 to 164,058 B | 164,057 B |
| Middle chapter | 162,970 to 162,971 B | not measured |
| Home, listings, collections | 161,692 to 161,693 B | 161,693 B |

  The smallest headroom is 293 B. Main content appears in 0.88 to 0.96 s (simulated phone). The
  three new pages have no layout shift; their blocking time was 127 to 147 ms, against 73 to 79 ms
  in the first run on the same site code (the test machine varies).
- **Backups after the integration:** the backup scripts and workflow were not changed by it, and the
  Backup restore test (back up, detect tampering, restore, compare) passed on 22a2a33. Every
  Backup since 2026-12-17 has succeeded; the latest (51474765745, 2026-12-24 00:37 UTC) was before the
  integration. **Not yet confirmed:** the first scheduled Backup after it had not started by 23:53 UTC
  on 2026-12-24 (GitHub usually starts it between 23:45 and 02:20 UTC).

**Still open:** Firefox findings 7 and 11, OI-28, OI-S1, OI-S2, device and screen-reader checks,
hosted verification, AUTH-01 and AUTH-03 (start of P7-6 B), and every release gate. Migrations 17
and 18 are not applied. PR #19 is not merged; P7-6 has not begun.

## 9. Backup after the integration, and acceptance (2026-12-25)

**The first scheduled Backup after the integration succeeded:** run 51694443719, 2026-12-25 00:31
UTC, on `develop` 22a2a33.

- **Complete:** roles, schema, data and the 4 storage policies: 4 files, sealed. The script stops if
  the schema, data or policies are empty. Kept until 2027-01-24.
- **Intact:** the encrypted file was downloaded; its size (176,223 bytes) and SHA-256 (`6f491504…d862`)
  equal the run's record, and it is encrypted, not readable.
- **Restorable procedure:** the restore test passed on 22a2a33 with the same scripts. The backup key
  setting has not changed since 2026-12-03, before the hosted restore rehearsal of 2026-12-13.
- **Not checked:** this particular file was not opened or restored; only the owner's private key can.
- **Original media** are backed up weekly, not nightly. The latest (run 50697019302, 2026-12-20) holds
  all 51 files, verified; no media has been added since 2026-12-14. The next is due on 2026-12-27 (UTC).

**Accepted by the owner 2026-12-25,** subject to that Backup, within the implemented and verified
scope; the visual direction is approved. For P7-8, not now: long Continue reading labels, the phone
footer's link distribution, excessive vertical spacing, and the chapter sidebar's readability at 100%
zoom (checklist VIS-01 to VIS-04).

**Firefox:** the crash on a work page showing Continue reading is now tracked separately as
**finding 12**. Where sections 7 and 8 treat it as finding 7, read finding 12: a relationship is not
established. Findings 7, 11 and 12, the two Firefox accessibility scans that could not finish, and
every release gate stay open.
