# Phase 7 P7-5 E2: the returning header (HDR-01)

**Date:** 2026-12-18 · **Branch:** `design/p7-5-reading`, draft PR #18 · **Pushed:** 8a45741 (one
authorised push, 9d9d720..8a45741: the held E1 report, the E1 corrections, OI-S3, E2 and the
documents) · **Held locally:** 4313a55 (a Firefox fix, section K) and this report.

**Status:** stopped for the owner's decision (condition 8 of the E2 JavaScript exception). The
owner then decided (K1 option B; K2 approved) and authorised one corrective push: section O. The
final results are in `2026-12-18-phase-7-p7-5-e2-corrections-report.md`.

The JavaScript result is exactly as approved: +273 B on work and chapter pages. CI found two
failures:

- **K1, E1:** the theme fade on the header tools, caught by axe on About.
- **K2, E2:** Back to top in Firefox. Fixed locally, not pushed.

E2 is not done for review until the owner decides on both. E3 is not started.

**Not done:** no merge, deployment, migration, dependency, raised limit, weakened test, deletion,
force-push or second push. Migrations 17 and 18 stay unapplied. `.codex/` stays untracked and
untouched; the local-only private-history branch was not pushed.

## A. E1 review findings and disposition

E1 was accepted conditionally; all four conditions are met. The details are in the E1 report,
section 10:

- the hover omissions are fixed in 1c869e4: account links, the 404 link, and one mark on the
  current header link;
- OI-S3 is settled, see B and C;
- the before folder has its records;
- the one-byte variation is accepted and sets no budget.

## B. OI-S3 reproduction and measurements

The full account is in E1 report section 10.2:

- **Reproduction:** for two frames after the return from 3,440 to 1,440 px, the reader's pages
  are still sized for 3,440 px (1,993 to 2,000 px of sideways overflow). An axe run at once
  reports the row in 12 of 12 runs; after settling, 0 of 12.
- **Coverage:** 375 settled and 135 resize checks, with no problems.
- **CI on 8a45741:** the manga chapter is clean in all four variants (en/ne, light/dark).

## C. Cause or uncertainty

OI-S3 was a check-timing race in the design review (Case 1), not a reader defect. It is fixed
in the tests only (2675ce6). It is closed by this run's clean result.

## D. E1 corrections

- 1c869e4: CSS and markup for the hover findings, with tests.
- 2675ce6: tests only.
- A rebuild gave client scripts byte-identical to E1's.

## E. E2 summary

- **Pages:** the header returns on the listing pages only:
  - home;
  - Poetry, Stories, Writings, Manga;
  - Recently published;
  - the Collections & Series index, and each collection and series page;
  - Search.
- **Behaviour:**
  - hides after more than 12 px of travel downwards, below its own place in the page;
  - returns after 12 px upwards, sliding over 200 ms, instantly with reduced motion;
  - built from sticky positioning plus a translate, so nothing shifts;
  - small or alternating movements change nothing;
  - always shown at the top, with focus inside, or with the phone menu open.
- **Keyboard:** Tab or Shift+Tab into the hidden header shows it at once, and the page stays
  where it was. A defect found while taking the pictures, where the page jumped 434–462 px, was
  fixed before the push.
- **Anchors and focus:** anchors and focused elements stop below the header (scroll padding
  from its measured height). Back to top reaches the very top and moves focus to the header.
- **Without JavaScript:** the accepted static header.
- **Implementation:**
  - a few-line client component on the nine listing pages, which imports the behaviour module
    (`returning-header.ts`) dynamically;
  - one passive scroll listener and at most one frame of work per frame;
  - the attribute is written only when the state changes;
  - everything is removed when a listing page is left.

## F. Included and excluded route verification

- **Build manifests:** only the nine listing routes' chunks changed. All 30 other routes' own
  scripts are byte-identical to the pre-E2 build: work, chapter, account, About, 404, Author
  Studio.
- **The behaviour chunk** (887 B gzip) is downloaded only by listing pages. Tests check this on
  About, sign-in and 404 locally, and on a real work page in CI.
- **After client-side navigation from a listing page to an excluded page:**
  - the listeners on `window` and `document` equal a direct load's (DevTools protocol);
  - scrolling and resizing set nothing;
  - the header is static.
  - The same is checked from a real card link to a real work page in CI. The check was shown
    to detect a running behaviour: on a listing page there is one more scroll, click and
    keydown listener.

## G. Accessibility and keyboard

- **Real listing pages** (CI, 390 and 1,440 px): axe is clean with the header hidden and shown.
  The CI run's About failure is K1, not an E2 page.
- **Keyboard:** the skip link works; Tab and Shift+Tab into the hidden header; focus inside
  keeps it shown; Back to top then Tab continues in the header; anchors and focused links stop
  below it.
- **Other:** reduced motion has no movement; no layout shift (CLS 0 from the header).

## H. Browsers and devices

Locally, Chromium desktop and phone projects passed:

- the 18 checks plus wheel steps, without JavaScript, and listener clean-up: 30 tests, 28
  passed, 2 skipped by design;
- the existing accessibility, foundation and interaction specs: 175 passed;
- the pictures at 320, 390, 487, 820, 1,440 and 3,440 px, short (1,440×480), landscape
  (844×390) and 200% zoom, in en/ne and light/dark.

CI on 8a45741:

| Check | Result |
|---|---|
| Repository guard 50262367124 | ✅ |
| Database 50262367142 | ✅ |
| CI 50262367109, unit | ✅ |
| CI 50262367109, E2E | ❌ 436 passed, **1 failed: K2**, the returning-header test 10 in desktop Firefox; WebKit and the phone projects passed every E2 test |
| Admin auth 50262367112, Chromium/WebKit | ❌ 219 passed, 8 skipped, **1 failed: K1** (About, ne dark, `color-contrast`) |
| Admin auth, Firefox | ❌ finding 7 at `reader-account.spec.ts:87`, as before (24 passed, 3 skipped, 8 did not run) |
| Design review 50262360577 | ❌ 191 passed, **1 failed: K1** again |

## I. Exact JavaScript and performance

The measurement method is unchanged (CI, 412 px, Slow 4G, 4× CPU, load plus 1.5 s, compressed
bytes, prefetched scripts included). The split is reported by content, and the limit is
164,351 B (`V1_LIMITS.jsKb`).

| Page (CI) | E1 total | E2 total | Change | Other | Listing chunks carrying the loader | Behaviour | Headroom |
|---|---|---|---|---|---|---|---|
| Work, text (several) | 163,818 | **164,091** | **+273** | 161,428 | 2,663 | 0 | **260** |
| Chapter | 163,799 | **164,072** | **+273** | 161,409 | 2,663 | 0 | **279** |
| Manga chapter (reader) | 207,995 | 208,128 | +133 | 206,550 | 1,578 | 0 | (reader limit unchanged) |
| PDF work (reader) | 349,351 | 349,620 | +269 | 346,957 | 2,663 | 0 | (reader limit unchanged) |
| Home, poetry, stories | 160,492 | 161,637 | +1,145 | 158,102 | 2,663 | 872 | 2,714 |
| Search | 160,778 | 161,910 | +1,132 | 158,102 | 2,663 | 872 | 2,441 |

Notes on the table:

- **The listing chunks** (2,663 B) are two whole listing-page chunks, those of home and of the
  catalogues. They have been prefetched since before E2. Locally, they are the only two files
  whose size changed on an excluded page, together +273 B: the loader.
- **The +273 B** matches the local About measurement exactly (160,492 → 160,765 B). The
  manga chapter prefetches only one listing chunk, so it gains less.
- **No limit was raised** and nothing was removed. LCP, CLS and fonts are as before (TBT is
  reported only).
- **E3 constraint (owner):** the work page has 260 B of headroom and the chapter 279 B. E3's
  plan must show how the phone menu and the search panel stay within this. The exception
  authorises no further increase.

## J. Evidence locations (`..\Phase 7 design evidence\P7 Interaction Review\E2\`)

| Folder | Contents |
|---|---|
| `before (2675ce6)` | 200 pictures and 2 movement videos of the accepted static header (with a labelled test spacer) |
| `after (E2 working tree)` | The same 200 states and videos with E2, plus 4 corrected keyboard pictures. Two capture problems are kept and labelled in `SOURCE.txt`: a script step error, and the evidence of the 434–462 px keyboard jump fixed afterwards |
| `after (keyboard fix)` | 8 pictures: Tab and Shift+Tab into the hidden header, in en/ne, light/dark, 390 and 1,440 px; page still at y=800 |
| `CI design review (8a45741, run 50262360577)` | Findings (`summary.md` with the JS split) and the CI batch pictures |
| `comparison.html` | Before and after for every state, the videos, and the keyboard pictures |

Each folder has `SOURCE.txt` and `SHA256SUMS.txt`. The E1 OI-S3 investigation is in `..\E1\`.

## K. New or unresolved findings

**K1 (E1, found by this run): the header tools fade into a new theme.**

- **What happens:** E1 gave `.site-tool` (and `.search-clear`, `.button`, `.reaction`) colour
  and background transitions of 150 ms. A theme change therefore fades those colours while the
  rest of the page switches at once. With the theme toggle, the header tool colour moves from
  rgb(41,38,32) to rgb(239,233,222) over about 150 ms; with reduced motion it is instant.
- **Why CI failed:** axe, run straight after the About test switches to dark, caught the
  midpoint: `.site-tool-text` (the search label) at #6c6861 on #161616, 3.26:1. Locally this
  happened in 9 of 12 runs.
- **The settled page passes.** E1's CI run passed by timing.
- **The rule it breaks:** a theme fade, which POL-08 forbids ("no page-wide theme fade").
- **Not fixed:** the owner decides. Options:
  - **(a)** keep the colour transitions only while hovered, by moving them into `:hover`. Theme
    changes are then instant, except on the control under the pointer. Fading out on leaving
    becomes instant for those controls; link underlines are unaffected.
  - **(b)** remove the colour and background transitions from icons, buttons and reactions
    (instant hover colour); keep the underline fades, press, rise and arrow movements.
  - **(c)** change only the test, waiting for transitions to end before axe. Not recommended:
    it would hide the visible fade.
  - **Recommended: (a).** It is CSS only and adds no script.

**K2 (E2): Back to top in Firefox.**

- **What happens:** on a listing page, Firefox moves only one window up. It makes the fragment
  jump after the next frame, when the header is already sticky again (CI desktop-firefox, test
  10; reproduced locally: 2,994 → 2,094 px).
- **Fix, local commit 4313a55, not pushed:** the click handler goes to the top itself, at once.
  Checked 5 of 5 in Firefox, WebKit and Chromium: the true top, header shown, focus on the
  header, the next Tab in the header.
- **What it needs:** the owner's approval and a push.

**Unchanged:**

- Firefox findings 7 and 11;
- OI-28;
- concern F (PDF blocking time);
- physical devices and screen-reader listening;
- hosted verification and the other release gates.

Migrations 17 and 18 remain unapplied.

## L. Process cleanup

- The local production servers on port 3100 were stopped after each use; the last one was
  stopped at the end, and the port is free.
- Temporary browser sessions were closed by their scripts.
- Downloaded CI reports are in the session scratchpad; the CI evidence is saved under J.
- No unrelated process was touched.

## M. Checklist

Updated in 8a45741: status, P7-5 E, HDR-01 (built, CI pending, the exception and the E3
constraint), POL-01 to POL-07 accepted, and OI-S3. After the owner's decision: HDR-01 becomes
done for review, OI-S3 closes, and K1 is recorded under POL-08.

## N. Recommended next step and owner decisions

1. **K1:** choose (a), (b) or (c). (a) is recommended.
2. **K2:** approve pushing 4313a55 with the K1 correction and this report, in one push. CI and
   the design review then run again, and the run is reported.
3. Then E2 can be reviewed as a whole. E3 waits for its own authorisation, and its plan must
   start from the 260 B and 279 B of headroom.

## O. Owner's decisions and the corrections (2026-12-18, added after the review)

The owner decided K1 and K2 and authorised one corrective push. The independent reviewer
(Codex) took part in that review.

- **K1, option B:**
  - The header tools, buttons, the search clear control and reactions change their hover
    colour and background at once; only their press scale keeps a transition.
  - Option A was rejected because the control under the pointer could still fade during a
    theme change.
  - Kept: the underline fade, press scale, card, arrow and footer movements, the reaction
    animation, the returning header's slide, reduced motion and focus indicators.
- **K1, found while verifying:** with reduced motion, option B alone was not enough.
  - The site-wide reduced-motion rule (`transition-duration: 0.01ms` on every element and
    property, since Phase 1) kept the page in the old colours for about two frames while those
    controls had already switched.
  - The result was light text (239,233,222) on the still-light page (247,244,236) for up to
    36 ms.
  - Reduced-motion transitions are now `0s`, and nothing moves, as before. Nothing listens for
    transition events; animations keep their 0.01 ms.
  - This is within the owner's requirement that theme changes stay readable throughout, in
    normal and reduced motion.
- **K1 regression test** (`e2e/interaction.spec.ts`, and `e2e-auth/site-browsing.spec.ts` for
  the reactions):
  - It samples every frame for 200 ms from the moment the theme attribute changes.
  - It requires no colour or background transition, and the page and controls at their final
    colours from 0 ms. Then axe runs at once, with no wait.
  - It failed 8 of 8 on the unfixed build and passes on the corrected one.
- **K2:** 4313a55 kept, with two additions found by the requested verification:
  - Modified clicks (Ctrl/Cmd, Shift, Alt) and non-primary buttons no longer move this page;
    they open a new tab or window.
  - When the header itself receives focus (the native `#top` navigation, for example a WebKit
    middle click that navigates this tab), the page goes to the very top.
  - Tests cover mouse, tap, keyboard, the history entry, the preview line, and modified and
    middle clicks.
- **Exit code 127:** the "Start the server" background commands reported 127 whenever the
  server was stopped from outside with `Stop-Process -Force`.
  - **Reproduced on purpose:** "Ready", HTTP 200, stopped, then `npx` reported 127.
  - **Not a startup failure:** every test run went through a wait for HTTP 200 first.
  - **The K2 check ran on the corrected build:**
    - the source was edited at 20:33:24 and the build written at 20:33:49;
    - the built chunk contains the new handler;
    - the checks ran at about 20:36, and the 127 came at 20:39:45, when the server was stopped;
    - Firefox went from 2,094 px before the fix to 0 after.
  - The checks were repeated on the final build.
