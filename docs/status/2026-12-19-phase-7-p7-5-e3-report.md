# Phase 7 P7-5 E3: phone menu, search page, desktop search pill, ACCT-05

**Date:** built 2026-12-19; navigation correction and verification 2026-12-25. **Branch:** `design/p7-5-reading` (PR #18, draft).
**Authorisation:** the owner's E2 acceptance and E3 authorisation (2026-12-18), plus the owner's
decision update during E3: no desktop search popover. The navigation correction (section 1a) and
the one push were authorised on 2026-12-25.
**Status: accepted by the owner 2026-12-25** (pushed 330ccee, code 04f19c1; report d182838). All
required checks pass except Firefox finding 7 (section 4b). P7-5 F is not started.

## 1. What was built

### Phone menu (NAV-02)
- The existing header is unchanged: **Logo · Search · Menu · ने / EN · Theme · Account**
  (NAV-01). Theme and account are not in the menu. The desktop layout is unchanged apart from
  the search pill.
- **Opened, the menu fills the screen.** It shows:
  - the brand mark (a link home);
  - the close button (the same toggle, fixed top-right);
  - five large rows: Poetry कविता, Stories कथा, Writings लेखन, Manga चित्रकथा, and Collections &
    Series सङ्ग्रह र शृङ्खला.
- **Each row is one link:** scarlet outline icon, label, scarlet arrow, thin separator. The
  current form has a scarlet underline.
- **Background:** warm paper, or the dark equivalent.
- **Nothing else in it:** no nested navigation, search, theme, account or filler.
- **Behaviour comes from CSS on the native `<details>`,** so no script was added:
  - the page behind is hidden from sight, keyboard and screen readers, and cannot scroll;
  - the scroll position is kept;
  - the menu scrolls when taller than the screen.
- The existing Escape handler returns focus to the toggle.
- **Any navigation closes it:** a row (also the current page's row), Back, Forward or a refresh.
  The open state belongs to the path it was opened on, so this needs no listener.
- **Without JavaScript:** opening, closing and following a row all work.
- **With the returning header (E2):** the menu works from the top and after the header has hidden
  and returned. The header never hides while the menu is open, and the preview line is kept.
- **Widened while open:** the wide header takes over and nothing stays locked.

### Search page (option S2)
- **Kept:** "Find something to read." (italic) and the introduction.
- **Removed:** the decorative scarlet rule, and Browse by form on the landing page. Browse by form
  stays in the no-results state.
- **One rounded field:**
  - magnifier, input, a clear control while there is text, and a round scarlet arrow that submits;
  - the separate Search button is gone;
  - accessible names: "Search the works", "Clear the search", "Search".
- **Placeholders:** "Search titles and collections" and "शीर्षक वा सङ्ग्रह खोज्नुहोस्" (added to the
  wording review).
  - Both fit whole at 320 px: while the field is empty, only the arrow takes room, and below
    384 px the placeholder is 15 px.
  - Typed text stays 17 px, so iPhones do not zoom on focus.
- **Input:** Enter, touch, clear, focus, punctuation and Nepali are kept exactly. The form is a
  plain GET form, so the browser's IME handling applies; Enter while composing does not submit.
- **Filters:**
  - the category row is kept, and the selected filter stays in view;
  - the language row is removed, and both languages are always searched;
  - old `lang` links open with the parameter ignored.
- **Unchanged:** ranking, relevance, protected-work rules, privacy and translations. No query
  logging.
- **Empty query:** the six most recent eligible works.
  - "See all" appears only when there are more than six: All goes to Recently published, a form to
    its catalogue.
  - Collections are unchanged.
- **Result rows:**
  - a cover thumbnail where one is permitted, never for protected or placeholder-art works;
    otherwise the form icon;
  - title, form, and reading time or chapters where available;
  - thin separators and scarlet arrows.
  - No metadata was invented. The tips and the helpful no-results state are kept.

### Desktop search pill (SEARCH-08, owner's update)
- The first build had a native-popover panel. **The owner then decided** that desktop and phone
  search should behave the same, so the panel and its code, styles, message and tests were
  removed.
- **Now:** from 64rem the header's search link is drawn as a soft pill (magnifier and
  "Search"/"खोज", light and dark). It opens the search page directly, like the phone's icon.
- **On the search page:** the pill has a scarlet outline and magnifier; the phone icon has the
  scarlet magnifier and underline.

### ACCT-05 (phone theme persistence)
- **Reproduced.** With `next dev` opened from a phone-like browser at the laptop's network address
  (192.168.x.x):
  - the page never hydrated, so the theme tap did nothing;
  - a refresh showed the device theme.
- **Cause:** Next.js blocks its development resources (`/_next/hmr`) for any address that is not in
  `allowedDevOrigins`, which listed only 127.0.0.1. The dev log records "Blocked cross-origin
  request … from 192.168.56.1".
- **Production is not affected.** On the production build, at the same network address, the tap
  switches the theme and the choice survives a refresh.
- **Fix (development only, off by default):**
  - `DEV_ALLOWED_ORIGINS` in `.env.local` (documented in `.env.example`) lists extra addresses
    for phone testing;
  - restart `next dev` after setting it.
  - Your running dev server was not restarted.
- **Verified:** light, dark and the device preference; refresh; client navigation; menu open and
  close; search; Back; a device change after a saved choice. The signed-in case is the existing
  FR-18 tests (account preference).
- **Unchanged:** E2/K1 instant theme changes, reduced motion, saved preferences, and the reader
  themes and artwork colours of the manga and PDF readers.

## 1a. Navigation correction: the header stayed shown after Back to top

**Owner's observation (2026-12-24):** after Back to top the header stayed visible for good while
scrolling. Header links did not clear it; footer links did. No earlier report or test covered it.

**Reproduced first, on the uncorrected build,** in Chromium, Firefox and WebKit (desktop) and in
Chromium and WebKit (phone, touch):

| Step, then scroll down | Focus is on | Before | After |
|---|---|---|---|
| Normal scrolling | the page | hides | hides |
| Back to top | the header itself (it is the `#top` target) | **stays, all browsers** | hides |
| Header link, desktop | the clicked link (Chromium, Firefox); still the header (WebKit) | **stays** | hides |
| Header link, phone menu | the page | hides | hides |
| Footer link | the footer link or the page | hides | hides |

- **Cause (E2 code):** the header stays in view while focus is inside it, to protect keyboard
  users. That rule also counted the header's own focus and links focused by a mouse click, and
  scrolling never moves focus.
- **Correction:** only keyboard focus on one of the header's controls (`:focus-visible`), or the
  open menu, keeps it in view. One line in `returning-header.ts` and the two matching rules in
  `chrome.css`. The module loads on listing pages only, so reading pages gain nothing.
- **Kept:** keyboard protection (tests 7 and 8 unchanged), the menu, K1, K2 and the rest of E2.
- **By design:** someone who follows a header link *with the keyboard* keeps focus on that link,
  so the header stays in view until focus moves on. A focused control is never hidden.
- **New tests** in `e2e/returning-header.spec.ts`:
  - **10c:** normal scrolling; Back to top three times by mouse or tap and once by keyboard, each
    followed by hiding and returning; then keyboard protection.
  - **10d:** direct load, Back to top, two header links, a footer link, Back to top again, another
    footer link; then a header link by keyboard.
  - They were written after the correction and not run against the old build. The same journeys
    failed there in the reproduction script.

## 2. JavaScript (exact, same method: load + 1.5 s, compressed, prefetched chunks included)

| Page (local build) | E2 baseline (05a532d) | E3 | Change |
|---|---|---|---|
| Non-listing pages (About; same header chunk as work and chapter pages) | 160,761 B | 160,750 B | −11 B |
| Listing pages (home, catalogues, Recently published) | 161,712 B | 161,701 B | −11 B |
| Search | 163,070 B | 163,059 B | −11 B |

- No script was added anywhere. The header chunk shrank: the menu's outside-press handler and an
  unused ref were removed, and one delegated click replaced per-link handlers.
- The navigation correction and the corrections of section 4a keep this: on the final local build
  About is 160,747 B, a catalogue 161,692 B and Search 163,052 B, all below the E2 baseline.

**CI, final commit 330ccee (limit 164,351 B, unchanged):**

| Page | E2 (8c6a405) | E3 final | Change | Headroom |
|---|---|---|---|---|
| Work | 164,085 B | 164,076 B | −9 B | 275 B |
| Chapter | 164,066 B | 164,057 B | −9 B | 294 B |
| Listing (home, catalogues) | 161,711 B | 161,693 B | −18 B | 2,658 B |
| Search, several results | 161,986 B | 161,968 B | −18 B | 2,383 B |
| Search, one result (English) | 161,986 B | 163,053 B | **+1,067 B** | 1,298 B |
| Manga chapter (reader loaded) | 208,126 B | 208,116 B | −10 B | — |
| Cover and PDF (reader loaded) | 349,615 B | 349,607 B | −8 B | — |

**Other limits, same run:** every page that is measured against them passes.
- LCP at most 992 ms (limit 2,500 ms). Fonts at most 226 KB on Nepali work pages (limit 230 KB) and
  198 KB elsewhere (limit 205 KB).
- CLS at most 0.009; the manga chapter 0.08, as at E2 (limit 0.1).
- TBT is reported, not enforced (target 200 ms): 125 to 175 ms, and 280 ms on the PDF page. That is
  the known PDF-07, within its earlier range of 148 to 307 ms.

- **The one increase is not added script.** The search page is shorter now, so with a single result
  the footer links come near the screen and Next.js prefetches one more catalogue file (1,085 B).
  Checked on the first pushed build: 163,057 B with the footer near the screen, 161,972 B without. The
  short, empty search page already loaded that file at E2 (163,070 B, first table).

## 3. Tests

**Updated:**
- `e2e/foundation.spec.ts`: header at nine widths (the search link on every width); the menu's
  five rows.
- `e2e-auth/site-browsing.spec.ts`: one filter row on phones; old `lang` URL; All → `/en/search`.
- `e2e-auth/site-pages.spec.ts`: `lang` ignored, with the same results as without it; "See all"
  checked against Recently published for All and each form (0–6 → none; 7+ → link and target);
  Collections without "See all".
- `e2e-auth/search.spec.ts`: scoped to the page's own form.
- `e2e/returning-header.spec.ts`, the test without JavaScript: it looked the logo up by its class,
  which the E3 menu's own mark now shares. It uses the header logo's test id; what it checks is
  unchanged.

**New: `e2e/menu-and-search.spec.ts`:**
- **Menu:**
  - full screen, five rows, mark and close;
  - background hidden and locked, with the position kept;
  - axe;
  - Escape and focus return;
  - Tab stays in the menu;
  - landmarks hidden from assistive technology;
  - closes on a row, the current row, Back, Forward and refresh;
  - 320 px, landscape and 200% zoom in both languages;
  - widened while open;
  - returning header from the top and after scroll;
  - reduced motion;
  - no JavaScript.
- **Search page:**
  - landing (S2);
  - placeholder fit at 320, 360 and 390 px in both languages;
  - clear;
  - punctuation and Nepali kept exactly;
  - IME composition;
  - old `lang` links;
  - the phone icon's scarlet active state.
- **Pill:**
  - shape and word;
  - opens the page, with no popover anywhere;
  - scarlet active state;
  - keyboard;
  - axe in light and dark, ne and en;
  - no JavaScript.
- **Theme (ACCT-05):** the phone scenario above.
- `src/features/search/search.test.ts`: filters without language; "See all" rules (0, 1, 6, 7;
  forms; Collections).

**Local results (2026-12-25, the corrected build):**
- Typecheck, lint and formatting pass. Unit tests: 748 passed (run just before the navigation
  correction, which touches no unit-tested code; CI repeats them).
- `menu-and-search`, `foundation` and `returning-header` in Chromium, desktop and phone:
  **126 passed, 28 skipped, 0 failed (154).** Run in two parts on the same build: the owner's
  pause stopped the first after 121 results, and the 33 without a result were run afterwards.
- Firefox and WebKit: the reproduction script only (section 1a). Their suites run in CI.

**The three Playwright recording errors (first run, 2026-12-24):**
- 87 passed, 26 skipped, 3 failed, all three while Playwright saved the recording of an extra
  browser window that the test had opened itself ("file data stream has unexpected number of
  bytes", or a missing recording file).
- In the two whose failure point was recorded, every check had already passed.
- The same three tests then passed 18 of 18 repeats with recording on, and again in the full run.
- **Conclusion:** a passing fault on this laptop while writing recordings, not in the site. The
  trigger was not found. No test or setting was changed for it.

## 4. CI

**First push,** 8c6a405 to 02700c0, a plain fast-forward (2026-12-25). The final results are in
section 4b.

| Workflow (02700c0) | Result |
|---|---|
| Database (51600705111), Repository guard (51600704693) | Pass |
| Design review (51600691237) | Pass: 310 page states, no accessibility finding (section 4b) |
| Admin auth, Chromium and WebKit (51600704650) | Pass: 221 passed, 8 skipped |
| Admin auth, Firefox | **Fail: finding 7 only.** The same test, crash and counts as on 8c6a405 (`reader-account.spec.ts:87`, "Page crashed") |
| CI (51600704616): types, lint, format, unit | Pass |
| CI: build, E2E, accessibility | **Fail: 3 failed, 1 flaky**, 505 passed, 83 skipped |

**The CI failures are E3's own, not finding 7.** Section 4a has the causes and corrections.

## 4a. Corrections after the first push

Each was reproduced or measured before it was changed.

| # | CI result | Cause | Correction |
|---|---|---|---|
| 1 | The English placeholder is 3 px too wide at 320 px | Linux draws the words slightly wider than Windows, where it fitted | Placeholder 14 px instead of 15 px below 352 px; typed text unchanged |
| 2 | The menu does not fill the window (phone Chromium) | **Caused by the navigation correction of section 1a.** Tapped while the header is still sliding in, the menu was held inside the 56 px header for up to about 150 ms. The old focus rule had also stopped the slide | The slide also stops when the menu opens (one CSS selector) |
| 3 | Test 10d fails in Firefox | The test, not the site: it focused a link by script after mouse use, which Firefox does not treat as keyboard focus. With real Tab presses the header stays, as intended | The test presses Tab |
| 4 | The menu stays open after Forward (flaky) | A defect in E3's menu: opened in the same instant as the page changes (under about 50 ms), React had not recorded it as open | The native element alone holds the open state and any navigation closes it. This also removes script |

- **New or stricter tests:** the menu opened during the slide; the menu opened in the same instant
  as Back. No check was removed or loosened.
- **Why these were missed:** before the push the full specs had run in Chromium on Windows only.
- **Local results before the second push:** the menu, search and header specs in CI's four browser setups:
  112 passed, 32 skipped, 4 failed (148), all four in phone WebKit:
  - `11-12` is the known WebKit-on-Windows keyboard difference; it passes in CI.
  - The other three found the page's script not yet running after 5 s, late in a 29-minute run.
    They then passed 15 of 15 repeats, so a slow start on this laptop is the likely cause. CI
    passed all three (section 4b).
  - The menu, header and navigation tests of `foundation`: 31 passed, 29 skipped, 0 failed.
  - Types, lint, formatting and the 748 unit tests pass.

## 4b. Final CI (330ccee)

**Corrective push,** approved by the owner: 02700c0 to 330ccee, a plain fast-forward (2026-12-25).

| Workflow | Result |
|---|---|
| CI (51617283952) | **Pass:** 510 passed, 85 skipped, 0 failed, 1 passed on retry (below) |
| Database (51617283936), Repository guard (51617284296) | Pass |
| Admin auth (51617284037), Chromium and WebKit | Pass: 221 passed, 8 skipped |
| Admin auth, Firefox | **Fail: finding 7 only.** The same test and crash as at E2 |
| Design review (51617275563) | Pass: 310 page states, no accessibility finding |

**What the owner asked to have confirmed**

| Point | Result in CI |
|---|---|
| Menu during the header's movement | Fills the window from the first frame, phone Chromium and WebKit (new test) |
| Menu closing on navigation | Row, current row, Back, Forward, refresh, and opened in the same instant as Back: closes, phone Chromium and WebKit |
| Placeholders at 320 px | English and Nepali fit whole on Linux, also at 360 and 390 px (Chromium) |
| Header after Back to top | Tests 10, 10b, 10c and 10d pass in Chromium (desktop, phone), Firefox and WebKit |
| Firefox keyboard tests | 7, 8, 10, 10c and 10d pass; no Firefox failure in the CI workflow |

**WebKit: what remains**
- **`11-12` fails on Windows only** (keyboard focus after the skip link). It passes in CI. Known since
  E2; not a site fault that readers could meet.
- **The three slow starts** seen on the laptop did not happen in CI.
- **OI-S4 (new, open): one phone WebKit menu test needed its retry.** The test measures the button's
  position and then taps it. Measured at the start of the header's 200 ms slide, that position is
  above the window, so the tap misses.
  - Tried locally in WebKit, quiet and under heavy load: a tap on such an old position left the menu
    closed in 76 of 80 tries, as in CI. A tap that lands on the button opened it 240 of 240 times.
  - So the likely cause is the test, not the menu. CI's own recording was not kept, so this rests on
    the reproduction.
  - **Test-only correction (approved 2026-12-25):** the tap helper waits for the slide to end before
    it measures. No assertion changed; the menu opened during the slide keeps its own test, which
    does not wait. Local: the affected test 30 of 30 (phone WebKit and Chromium, 15 each), then the
    whole menu and search spec in both: 25 passed, 11 skipped, 0 failed. It goes with the next
    authorised implementation push, and stays open until CI has run it.

**Design review coverage: 310, not reduced**
- The first version of this report gave 218. That is only the pages of the current site; the 92
  specimen states were left out. 218 + 92 = 310.
- Compared state by state, the E1, E2 and E3 runs hold the same 310. E2 and the final E3 run are
  identical in every row: overflow, accessibility result and fonts.
- Earlier reports corrected (2026-12-25): E1 said 312, but its run also holds 310. E2 and Batch C said
  "no overflow", but their runs have the same six narrow Author Studio states as now (dashboard,
  works and collections at 320 or 390 px, both themes; P7-7).

## 5. Evidence

`..\Phase 7 design evidence\P7 Interaction Review\E3\`:
- `before (E2 accepted state)\`: six representative pictures (menu, search on phone and desktop),
  copied from the E2 captures.
- `after (E3 build)\`: ten pictures. Six match the "before" set (menu, search on phone and
  desktop); four show the header correction (after Back to top, then scrolled down again).
- **Seen in the pictures, not from E3:** on wide screens the "could not be loaded" notice on the
  search page starts left of the search column. It is the same in the accepted E2 state; noted for
  the visual review (P7-8 A).

- `CI design review 330ccee (final)\`: the final run's summary.
- `CI design review 02700c0\`: the first run's summary and nine pictures of the search page with
  fabricated works (at rest, with results, without).

Each folder has SOURCE notes and SHA-256 checksums.

## 6. Owner decisions recorded

- **Header (NAV-01):** kept as built.
- **SEARCH-08:**
  - revised: the pill opens the search page and there is no popover;
  - recorded in the checklist, plan section 9b, the proposal (superseded rows struck through) and
    CLAUDE.md.

## 7. Open and unchanged

- **Open findings and checks:**
  - Firefox findings 7 and 11; OI-28; OI-S1; OI-S2; OI-S4 (new, section 4b);
  - PDF TBT (PDF-07);
  - physical-device checks, screen-reader listening and hosted verification;
  - AUTH-01, AUTH-03 and every release gate.
- Migrations 17 and 18 remain unapplied.
- **Not performed:** manual listening with NVDA, TalkBack or VoiceOver, and real-phone IME
  testing. The IME check is automated (Chromium DevTools composition) only.

## 8. Boundaries kept

- **No:** migration, dependency, raised limit, weakened test, unrelated redesign, deletion of
  evidence, force-push, merge, deployment or paid service.
- Fabricated content only.
- `.codex/` untouched; the local-only branch not pushed; the private brief and the handover
  outside Git.

## 9. Planning only: P7-5 F implementation sequence

Not authorised, nothing built. Proposed as **one milestone, one push, one review**, in this order:

| Step | Items | What exists | Approach and risks |
|---|---|---|---|
| F1 Start and Continue reading | STORY-01 to -03, MANGA-LANDING-01/02 | Chapter links; `ResumeLink` below the list | Server-rendered "Start reading" above the list. Continue moves above it, using the existing island only. It appears after hydration, so its place must be reserved: no layout shift |
| F2 Chapter list on chapter pages | CHAPTER-01 to -04, -07 | Previous and next only | Server-rendered list: a sidebar on wide screens, a native `<details>` on phones, the current chapter marked; prose width unchanged; no script. Links must not prefetch dozens of chapters; checked with a fabricated 60-chapter work |
| F3 Reading times | CHAPTER-05, STORY-04, COL-01 | An estimate on text-work cards. `reading_minutes` columns exist, but nothing writes them | Calculated on the server from the published text with the existing estimator, so no migration. A total appears only when every part is reliable; nothing is calculated or shown for protected text |
| F4 Collections | COL-02 to -05, -07, -08 | Collection pages, index, Read next | A quiet membership line near the title, "More collections", "Explore all"; public fields only; nothing shown when empty |
| F5 Manga landing | MANGA-LANDING-03 to -06 | The shared landing | Cover beside the information, chapter cards without pictures. **Corrected 2026-12-25:** chapter pictures need a migration. A chapter cover's public copy may be served, but nothing readers may call says which copy belongs to which chapter |

- **Main constraint:** reading pages have under 300 B of JavaScript headroom, so F1 to F3 must be
  server-rendered HTML and CSS. The exact bytes are measured after F2, before going on.
- **Owner's decisions:** MANGA-LANDING-08 (quieter footer on intermediate manga chapters; a
  proposal comes first) and the new Nepali strings (wording review). OD-07 is not touched.

## 10. Planning only: merging the accepted Phase 7 stack

**Recommendation (revised 2026-12-25):** before P7-5 F starts, bring the accepted stack into
`develop` once, through PR #18 at 330ccee, as **one squashed commit**. Nothing was merged.

**Why the first version was wrong.** It recommended a merge commit and overlooked the reason
recorded on 2026-12-18 for squashing: eight earlier commits of the stack contain the laptop's folder
path (nine lines), and the repository is public. The current files are clean. A merge commit would
make those lines part of `develop` for good; a squash keeps them out. They stay visible on the
design branches either way.

**What was checked (read-only, 2026-12-25)**
- PRs #14 to #18 form one straight line; #18 contains all the others.
- `develop` has not moved since the stack began, so nothing conflicts and the merged files would be
  identical to the tested 330ccee.
- No dependency change; migrations 17 and 18 are included as files only.

**Steps**
1. Run the backup restore test by hand on the design branch: it normally runs on `develop` only, so
   it has never run with migrations 17 and 18 in the repository. Stop if it fails.
2. Change the base of #18 to `develop` and squash. The message lists the accepted milestones.
3. Compare the files of `develop` with 330ccee: they must be identical.
4. Let every check run on `develop`, then the next daily Backup.
5. Close #14 to #17 with a link to #18. Keep every branch: the reports name their commits.
6. Start P7-5 F from `develop` on a new `design/...` branch and carry over the local commits
   (reports, acceptance, OI-S4). They go out with F's own push.

**Risks**

| Risk | Handling |
|---|---|
| `develop` then holds two migrations the hosted database does not have | Nothing applies migrations automatically and nothing is deployed; the pre-migration fallbacks are in the checklist, section 7 |
| Admin auth on `develop` shows red because of Firefox finding 7 | Known and open; never reported as passed |
| The single commit hides the steps | The design branches and reports keep them |
| Dependabot #6 and #9 may need a rebase | They stay held or deferred |

**Undo:** revert the one commit; no database change is involved.
