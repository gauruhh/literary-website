# Phase 7 P7-5 E2: corrections report (K1, K2, exit code 127)

**Date:** 2026-12-18. **Branch:** `design/p7-5-reading` (PR #18, draft).
**Pushed:** one corrective push, 8a45741..8c6a405. It contained:
- 4313a55: the K2 Firefox fix;
- 2c8a45b: the E2 report;
- 0a7559c: K1;
- 41d8316: the K2 follow-ups;
- 8c6a405: docs.

**Status:** done for the owner's review and E2 acceptance. E3 is not started.

## 1. K1: theme changes were not instantly readable

**Cause:**
- E1 gave the header tools, buttons, the search clear control and reactions a 150 ms
  `color`/`background-color` transition for hover.
- The same transition ran when the theme changed, so these controls faded into the new theme.
- CI on 8a45741 caught it: axe measured 3.26:1 on the About page's search label straight after
  switching to dark (runs 50262367112 and 50262360577). Locally it reproduced 9 of 12 times.

**Correction (owner's option B):**
- Those controls change their hover colour and background at once (`src/styles/interaction.css`).
  Only the press scale keeps a 100 ms transition.
- The underline fade, card, arrow and footer movements, the reaction animation, the returning
  header's slide and the focus indicators are unchanged.

**Found while verifying, and corrected:**
- With reduced motion, the site-wide rule in `globals.css` (since Phase 1) applied
  `transition-duration: 0.01ms` to every element and property.
- On a theme change this kept the page itself in the old colours for about two frames, while the
  corrected controls had already switched. The result was light text (239,233,222) on the
  still-light page (247,244,236) for up to 36 ms.
- Reduced-motion transitions are now `0s`; nothing moves, as before. Nothing in the code or tests
  listens for transition events, and animations keep 0.01 ms.

**Verification:**
- **New regression tests:** `e2e/interaction.spec.ts` "K1", and the reaction check in
  `e2e-auth/site-browsing.spec.ts`.
  - They sample every animation frame for 200 ms from the moment the theme attribute changes.
  - They require no colour or background transition at any frame, and the page (html, body,
    header, heading) and the controls at their final colours from 0 ms.
  - axe then runs immediately (no added wait); the original accessibility assertions are kept.
- **Coverage:** light → dark and dark → light; the toggle hovered with mouse press, or tapped;
  keyboard focus and Enter; the device preference with no stored choice; English and Nepali;
  desktop and phone; normal and reduced motion; a reaction under the pointer on a real work page.
- **On the unfixed build:** 8 of 8 failed. With option B alone, 4 of 4 reduced-motion cases still
  failed (the global rule).
- **On the final build:** all pass in Chromium, Firefox and WebKit locally, and in CI.
- **Frame sampling evidence:** 12 scenarios; 0 transitions and 0 colour changes after the change.

## 2. K2: Back to top

- **4313a55 (approved):**
  - the click goes to the very top at once (Firefox had made its fragment jump after the header's
    restore and stopped at 2,848 px);
  - the native link stays (`href="#top"`, history entry, focus on the header, no-JS fallback).
- **Additions found by the requested verification (41d8316):**
  - Modified clicks (Ctrl/Cmd, Shift, Alt) and non-primary buttons are left to the browser. The
    current page does not move; a new tab or window opens.
  - If the header itself receives focus (the native `#top` navigation, for example WebKit
    following a middle click in the same tab, which had stopped at 1,925 px), the page goes to
    the very top.
- **Verified in Chromium, Firefox and WebKit:**

| Activation | Result |
|---|---|
| Mouse, keyboard (Enter), touch tap (phone) | y = 0, header shown and focused, `#top` in the URL, one history entry, the preview line at the top |
| Ctrl/Cmd and Shift clicks; middle click where a new tab opens | Page unchanged (y and header state), new tab opened |

- **New test 10b** in `e2e/returning-header.spec.ts`: mouse or tap, the history entry, the
  preview line, Ctrl/Cmd, Shift and middle clicks.

## 3. Exit code 127

- The "server failed with exit code 127" notifications came from background `npx next start`
  commands that were stopped from outside with `Stop-Process -Force`.
- **Reproduced on purpose:** "Ready", HTTP 200, stopped, then `npx` reported 127.
- No test ran without first waiting for HTTP 200.
- **The K2 check ran on the corrected build:**
  - the source was edited at 20:33:24 and the build written at 20:33:49;
  - the built chunk contained the new handler;
  - the checks ran at about 20:36; the 127 arrived at 20:39:45, when the server was stopped;
  - Firefox went from 2,094 px to 0.
- All checks were repeated on the final build.

## 4. JavaScript (CI, 8c6a405)

- **Method:** unchanged (load + 1.5 s, compressed, prefetched chunks included).
- **Limit:** unchanged (160 KB, passing up to 164,351 B).

| Page | Total | Listing chunks with the loader | Behaviour | Headroom | 8a45741 |
|---|---|---|---|---|---|
| Work | 164,085 B | 2,659 B | 0 B | 266 B | 164,091 B |
| Chapter | 164,066 B | 2,659 B | 0 B | 285 B | 164,072 B |
| Listing (home, catalogues) | 161,711 B | 2,659 B | 951 B | 2,640 B | 161,637 B |
| Search | 161,986 B | 2,934 B | 951 B | — | 161,910 B |
| Manga chapter | 208,126 B | 1,576 B | 0 B | — | 208,128 B |
| Cover + PDF | 349,615 B | 2,659 B | 0 B | — | 349,620 B |

- The behaviour module grew by 74 B (the two K2 additions). It is downloaded on listing pages
  only.
- Work and chapter pages shrank by 6 B (CSS-only changes elsewhere).
- The E2 exception is not extended.
- **E3 constraint:** 266 B (work) and 285 B (chapter).

## 5. CI results (8c6a405)

| Run | Result |
|---|---|
| Repository guard 50282033953 | success |
| Database 50282033954 | success |
| CI 50282033959 | success: unit; E2E in four browser projects **457 passed, 59 skipped, 0 failed, 0 flaky** |
| Admin auth 50282033947 | Chromium and WebKit **221 passed**; Firefox: **finding 7 only** (`reader-account.spec.ts:87`), the second Firefox step 18/18 |
| Design review 50282025516 | success: 310 page states, all axe-clean; no overflow on reader pages, but six narrow Author Studio states overflow (P7-7; corrected 2026-12-25, this report first said "no overflow"); manga chapter clean in all four variants (**OI-S3 closed**) |

**Local runs:**
- 746 unit tests;
- returning-header + interaction specs: Chromium 59, Firefox 29, WebKit 27 passed;
- accessibility + foundation: 156.
- **One local-only result:** test 11–12 failed under Windows WebKit, where the first Tab lands on
  a `<summary>`. It passes in CI's WebKit and is recorded, not counted as a pass.

## 6. Remaining known failures and issues

- Firefox findings 7 and 11; OI-28; OI-S1; OI-S2; PDF TBT (PDF-07).
- AUTH-01, AUTH-03 and every release gate.
- Migrations 17 and 18 remain unapplied.
- No new issue was found, apart from the reduced-motion rule corrected under K1.

## 7. Evidence

The evidence is under `..\Phase 7 design evidence\P7 Interaction Review\E2\`. Each folder has
SOURCE notes and SHA-256 checksums.
- `corrections K1 K2 (2026-12-18)\`: the first corrected build, the unfixed-state record
  (`K1 theme switching\BEFORE (unfixed build).txt`) and the WebKit middle-click case that led to
  the header-focus addition.
- `corrections K1 K2 final build (2026-12-18)\`: the final build. Theme-switch frame samples and
  pictures; Back to top activations in three engines.
- `CI design review (8c6a405, run 50282025516)\`.

## 8. Boundaries kept

- No dependency, migration, raised limit, weakened test, suppressed accessibility finding,
  deployment, merge, deletion or force-push.
- `.codex/` untouched; the local-only branch not pushed.
