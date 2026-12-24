# Phase 7 P7-5 E3: phone menu, search page, desktop search pill, ACCT-05

**Date:** built 2026-12-19; navigation correction and verification 2026-12-25. **Branch:** `design/p7-5-reading` (PR #18, draft).
**Authorisation:** the owner's E2 acceptance and E3 authorisation (2026-12-18), plus the owner's
decision update during E3: no desktop search popover. The navigation correction (section 1a) and
the one push were authorised on 2026-12-25.
**Status:** pushed; CI found four problems in E3 (section 4). They are corrected locally (section
4a) and wait for the owner's approval of a corrective push. P7-5 F is not started.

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

**CI, commit 02700c0 (limit 164,351 B, unchanged):**

| Page | E2 (8c6a405) | E3 pushed | Change | Headroom |
|---|---|---|---|---|
| Work | 164,085 B | 164,079 B | −6 B | 272 B |
| Chapter | 164,066 B | 164,060 B | −6 B | 291 B |
| Listing (home, catalogues) | 161,711 B | 161,697 B | −14 B | 2,654 B |
| Search, several results | 161,986 B | 161,972 B | −14 B | 2,379 B |
| Search, one result (English) | 161,986 B | 163,057 B | **+1,071 B** | 1,294 B |
| Manga chapter | 208,126 B | 208,119 B | −7 B | — |

- **The one increase is not added script.** The search page is shorter now, so with a single result
  the footer links come near the screen and Next.js prefetches one more catalogue file (1,085 B).
  Checked on the same build: 163,057 B with the footer near the screen, 161,972 B without. The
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

One push, 8c6a405 to 02700c0, a plain fast-forward (2026-12-25).

| Workflow (02700c0) | Result |
|---|---|
| Database (51600705111), Repository guard (51600704693) | Pass |
| Design review (51600691237) | Pass: 218 page states, no accessibility finding. Overflow only on the narrow admin pages (six states, P7-7) |
| Admin auth, Chromium and WebKit (51600704650) | Pass: 221 passed, 8 skipped |
| Admin auth, Firefox | **Fail: finding 7 only.** The same test, crash and counts as on 8c6a405 (`reader-account.spec.ts:87`, "Page crashed") |
| CI (51600704616): types, lint, format, unit | Pass |
| CI: build, E2E, accessibility | **Fail: 3 failed, 1 flaky**, 505 passed, 83 skipped |

**The CI failures are E3's own, not finding 7.** Section 4a has the causes and corrections.

## 4a. Corrections after CI (local, not pushed)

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
- **Local results:** the menu, search and header specs in CI's four browser setups:
  112 passed, 32 skipped, 4 failed (148), all four in phone WebKit:
  - `11-12` is the known WebKit-on-Windows keyboard difference; it passes in CI.
  - The other three found the page's script not yet running after 5 s, late in a 29-minute run.
    They then passed 15 of 15 repeats, so a slow start on this laptop is the likely cause. CI has
    to confirm it.
  - The menu, header and navigation tests of `foundation`: 31 passed, 29 skipped, 0 failed.
  - Types, lint, formatting and the 748 unit tests pass.
- **Not yet verified:** correction 1 on Linux itself. On Windows the words now take 172 of 190 px;
  scaled from CI's measurement, about 180 px on Linux.
- **A second push needs the owner's approval;** the full CI then has to run on it.

## 5. Evidence

`..\Phase 7 design evidence\P7 Interaction Review\E3\`:
- `before (E2 accepted state)\`: six representative pictures (menu, search on phone and desktop),
  copied from the E2 captures.
- `after (E3 build)\`: ten pictures. Six match the "before" set (menu, search on phone and
  desktop); four show the header correction (after Back to top, then scrolled down again).
- **Seen in the pictures, not from E3:** on wide screens the "could not be loaded" notice on the
  search page starts left of the search column. It is the same in the accepted E2 state; noted for
  the visual review (P7-8 A).

- `CI design review 02700c0\`: the run's summary and nine pictures of the search page with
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
  - Firefox findings 7 and 11; OI-28; OI-S1; OI-S2;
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
| F5 Manga landing | MANGA-LANDING-03 to -06 | The shared landing | Cover beside the information, chapter cards; pictures only from authorised public chapter covers |

- **Main constraint:** reading pages have under 300 B of JavaScript headroom, so F1 to F3 must be
  server-rendered HTML and CSS. The exact bytes are measured after F2, before going on.
- **Owner's decisions:** MANGA-LANDING-08 (quieter footer on intermediate manga chapters; a
  proposal comes first) and the new Nepali strings (wording review). OD-07 is not touched.

## 10. Planning only: merging the accepted Phase 7 stack

**Recommendation:** after E3 is accepted and before P7-5 F starts, merge the whole stack into
`develop` once, through PR #18, with a **merge commit**. Nothing was merged.

**What was checked (read-only, 2026-12-25)**
- PRs #14 to #18 form one straight line; #18 contains all the others.
- `develop` has not moved since the stack began, so there is nothing to conflict, and the merged
  files would be identical to the tested head of #18.
- 199 files changed; no dependency change; migrations 17 and 18 are included as files only.

**Steps**
1. Mark #18 ready, change its base to `develop`, merge with a merge commit. Not a squash: the
   reports and the checklist name individual commits.
2. Point #15, #16 and #17 at `develop` so that they show as merged, or close them with a link to
   #18. Keep every branch.
3. Start P7-5 F from `develop` on a `design/...` branch: the design review runs only on those.

**Risks**

| Risk | Handling |
|---|---|
| The backup restore test runs on `develop` only, so it has never run with migrations 17 and 18 in the repository | Run it by hand on the E3 branch before merging |
| `develop` then holds two migrations the hosted database does not have | Nothing applies migrations automatically and nothing is deployed. Confirm the pre-migration fallbacks (checklist section 7) before anyone relies on them |
| Admin auth on `develop` shows red because of Firefox finding 7 | Known and open; never reported as passed |
| Dependabot #6 and #9 may need a rebase | They stay held or deferred |

**Verification:** all required checks on the final #18 head; the restore test by hand; after the
merge, CI, Database, Admin auth, the repository guard and the restore test on `develop`, then the
next daily Backup. **Undo:** revert the merge commit; no database change is involved.
