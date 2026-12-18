# Phase 7 P7-5 E1: small interaction feedback (CSS only)

**Date:** 2026-12-18 · **Branch:** `design/p7-5-reading`, draft PR #18 · **Pushed head:** 9d9d720
(code, tests and documents) · **Held:** this report (local commit, goes with the next authorised
push).

**Status:** **done for review, not accepted.** E2 and E3 wait for the owner.

**Authorised (owner, 2026-12-18):**

- P7-5 E approved, with OD-06 option A (thin scarlet underline) and OD-13 option S2 (the search
  introduction, E3), and the search placeholders (E3);
- the safe local publication preparation, then E1, with the prepared commits in the same push;
- one normal push for E1, then stop for review.

**Not done:** no merge, deployment, migration, dependency, raised limit, deletion or unrelated
redesign. No force-push, and no change to anything already on GitHub. Migrations 17 and 18 stay
unapplied. E2 and E3 are not started. `.codex/` stays untracked and untouched.

## 1. What changed

All of it is CSS, two server components and one new string. No client component changed (section
4).

| Entry | Change |
|---|---|
| POL-03 (OD-06 A) | Links in the header, language switch, footer, cards, chips, chapter navigation, Read next, translation links and text links show a thin (1 px) scarlet underline on hover. The text keeps its colour. 150 ms; instant with reduced motion. Focus rings and current-page marks are unchanged |
| POL-07 | Every hover rule sits behind `@media (hover: hover) and (pointer: fine)`: touch screens never keep a stuck hover. The old hover rules moved out of `chrome.css`, `pages.css` and `reading.css` into the new `src/styles/interaction.css`; their focus halves stay where they were, unchanged |
| POL-01 | Buttons and icon buttons: consistent hover, pressed 0.98, a disabled look (0.6, `not-allowed`), a busy cursor. The pressed scale covers the reader site's buttons, never links, the manga or PDF readers, or the Author Studio |
| POL-02 | Cards: the cover rises 2 px and the arrow moves 3 px; the title takes the underline. Read next: the arrow moves 3 px and the title takes the underline. No zoom and no new shadows |
| POL-04 | Footer (Option C kept): the mark tilts 4° on hover; the footer fits 320 px in both languages |
| POL-05 | "Back to top" / "माथि जानुहोस्": a plain link under the copyright line, to `#top` on the header (`tabIndex=-1`), so focus continues from the header. No floating button, no script |
| POL-06 | Reactions: the emoji of the reaction being pressed grows to 1.18 and settles over 300 ms (the recorded DESIGN.md exception). It is tied to the press (`:active`), so it never plays when the page loads or the saved reactions arrive. No change to the reactions island |
| POL-08 | No movement at all with reduced motion: every scale, rise, slide and tilt sits behind `prefers-reduced-motion: no-preference` |

**Files:** `src/styles/interaction.css` (new), `globals.css` (import), `chrome.css`, `pages.css`
and `reading.css` (hover halves removed), `SiteHeader.tsx` and `SiteFooter.tsx` (server
components), `messages/{en,ne}.json` (`Footer.backToTop`), `docs/i18n/ne-ui-review.md`
(regenerated), `DESIGN.md`, the tests and the design review batch list.

### 1.1 Deviations and choices to review

- **The underline fades in rather than drawing across.** A line that draws from left to right
  needs a background or pseudo-element underline, which breaks on titles that wrap and sits wrong
  under Devanagari. The text's own underline follows every line and script exactly, so its colour
  fades in over 150 ms instead. Pictures: `header-nav-hover-*`, `footer-link-hover-*`.
- **Back to top reaches the very top.** The header sits below the preview line, so a plain jump
  stopped 6 px down. `#top { scroll-margin-block-start: 100vh }` takes the page to the true top
  (scrollY 0, checked in every combination of section 3.2).
- **Back to top's target has no focus ring.** Focus lands on the header container without an
  outline (as the main area does for the skip link); the next Tab reaches the first header link
  with its normal ring.
- **"Back to top" is 44 px tall** (the site's touch target), one line in both languages down to
  320 px.

## 2. Publication preparation (done before E1)

As approved, recorded in the master checklist, section 12:

- Each unpushed commit was inspected on its own: added lines, messages, file names and the full
  tree.
- The private markers were in 7f84aa6, 8eec16a and 7b3b450. The commits were rebuilt byte for
  byte without them. A first commit replaces the laptop paths already published on the PR branch.
- The removed lines in that first commit are the only ones carrying earlier-published material.
  Nothing newly private is added anywhere.
- The final tree equals the approved state, except that the brief is untracked.
- The original history is kept on the local-only branch `local/p7-5-d-with-brief`, and the brief
  stays on the laptop. Local pre-commit and pre-push checks refuse the brief, the markers and any
  `local/` branch; `.git/info/exclude` is not relied on alone.
- **The push:** a plain fast-forward, 39cd2b1..9d9d720, with the pre-push check passing. It
  carried 7d0abcf, 996d09b, 42b7f4d, 4e8dfad, 2bb229d, 5664a34 and 9d9d720. The scan just before
  the push found nothing: 0 hits in every commit's added lines, messages, file names and tree. No
  force-push.
- The squash-merge recommendation still needs its own approval.

## 3. Tests

### 3.1 Local (Chromium, one worker)

- **Static checks:** format, lint and typecheck pass; unit tests 73 files, 746 passed.
- **The whole public browser suite:** 194 passed and 16 skipped (the existing skips).
- **New checks:** `e2e/interaction.spec.ts`, 7 tests per browser project, all passing:
  - hover, and no hover on touch;
  - reduced motion;
  - pressed 0.98, and none with reduced motion;
  - Back to top, in both languages;
  - the 320 px footer, in both languages.
- **Script check:** see section 4.

### 3.2 Local matrix: 216 combinations, no problems

The combinations:

- English and Nepali;
- light, dark, device-dark and device-light;
- 320, 390, 487, 820, 1440 and 3440 px, a short 1440×480 window, a short 844×390 phone in
  landscape, and 200% zoom of a 1280×800 window;
- About, sign-in and the 404 page.

Each was checked for:

- no sideways overflow;
- every footer link inside the screen and at least 24 px;
- Back to top one line (44 px), returning to scrollY 0, with the next Tab in the header;
- the scarlet underline on hover wherever a fine pointer exists (144 combinations), with the text
  colour unchanged;
- the theme as expected.

The first scoring used a wrong 40 px limit for Back to top, which is 44 px by design. Re-scored
with the right limit, nothing failed; this is noted in `MATRIX.txt`.

### 3.3 CI on 9d9d720

| Check | Run | Result |
|---|---|---|
| Repository guard | 50229741447 | ✅ |
| Database | 50229741510 | ✅ |
| CI: typecheck, lint, format, unit | 50229741443 | ✅ |
| CI: build, E2E, accessibility (Chromium, Firefox, WebKit, phone) | 50229741443 | ✅ 369 passed, 51 skipped, 0 failed (Batch C: 341 and 51; +28 = the 7 new checks in 4 projects) |
| Admin auth, Chromium and WebKit | 50229741553 | ✅ 219 passed, 8 skipped, 0 failed (Batch C 218; +1 = the new E1 check: card hover, Read next arrow, reactions never moving on load, the pressed emoji) |
| Admin auth, Firefox | 50229741553 | ❌ **finding 7** only: "Page crashed" at `reader-account.spec.ts:87`, the location recorded since P7-4; 24 passed, 1 failed, 3 skipped, 8 did not run (the prerequisites step: 18 passed). Not new, not skipped |
| Design review | 50229736274 | ✅ 191 passed; 312 page states (as in Batch C). One new axe row on the manga chapter (section 5); the Author Studio's narrow-width overflows are unchanged since Batch C (outside this milestone) |

## 4. JavaScript, exact

**Composition (local):** builds of 5664a34 (accepted) and 9d9d720 (E1) produced the same 58
client script files, byte for byte. Every `.js` file under `.next/static` has the same SHA-256.
The source agrees:

- no `'use client'` file changed;
- `SiteHeader` and `SiteFooter` are server components;
- the `Footer` messages never reach the browser (the client provider receives only `Error`).

**Exact bytes (CI, `measure()`, Chromium, 412 px, Slow 4G, 4× CPU, no session):**

| Page | Accepted Batch C (DR / AA) | E1, design review | E1, Admin auth |
|---|---|---|---|
| Work (poem ne/en, essay, image-only, figure) | 163,818 / **163,819** | **163,818** | **163,820** |
| Chapter (text) | 163,798 / **163,799** | **163,799** | **163,800** |
| Home | 160,491 / — | 160,492 | — |
| Poetry list | — / 160,493 | 160,492 | 160,492 |
| Search (with a query) | — / 160,779 | — | 160,778 |
| Manga chapter (reader on demand) | — / 207,994 | — | 207,995 |
| PDF work (reader and pdf.js on demand) | — / 349,350 | — | 349,351 |

- **No script was added anywhere.** The scripts are identical files, so the ±1 byte differences
  are transfer noise between builds and runs. Batch C recorded the same effect: two builds of the
  same commit differed by 1–2 bytes.
- **Against the owner's figures:** the work page is 163,818–163,820 bytes against 163,819
  (−1 to +1). The chapter page is 163,799–163,800 against 163,799 (0 to +1).
- **Headroom:** the limit (164,351 bytes) is unchanged. Work has 531–533 bytes to spare, chapter
  551–552.
- **Nothing was removed to compensate.** No limit was raised and no test was weakened.

## 5. New finding OI-S3: one axe row on the manga chapter (design review)

`scrollable-region-focusable: 1 (.reader-scroller)` appeared on the manga chapter in 1 of 4
variants: English, light (`/en/works/e2e-manga-…/four`). Batch C's review showed all four clean.

**Why E1 is unlikely to be the cause:**

- the reader's scripts are byte-identical (section 4);
- E1 changed no reader CSS: the pressed scale excludes `.manga-reader *`, and nothing else targets
  the reader.

**The likely mechanism (not established):**

- The reader's scroll area becomes focusable only when zoomed (`zoom > 1`). At normal zoom, axe
  flags it only if the pages overflow sideways at that moment.
- The design review takes the 320 → 390 → 820 → 1440 → 3440 px pictures, returns to 1440 px and
  runs axe at once, without waiting (`e2e-auth/design-baseline.ts`, `shootUrl`).
- Pages measured for 3440 px can still overflow for a moment, before the reader measures again.

That points to a check-timing race, not a reader defect a visitor would meet.

**Proposal (not done, for the owner):** a test-only change that waits for the page to settle
before axe runs, as at every other width. Until then the row is recorded as **OI-S3, open
(watch)**, not hidden.

## 6. Pictures (local, `..\Phase 7 design evidence\P7 Interaction Review\E1\`)

| Folder | Contents |
|---|---|
| `before (5664a34)` | 48 pictures, the accepted state: header and footer hover, focus, the sign-in button (hover and pressed), text links, 404; en/ne, light/dark, 1440/390/320 |
| `after (E1 working tree)` | The same 48 states plus 8 new ones (Back to top hover, language-switch hover). Taken from the working tree that became 9d9d720 unchanged (`SOURCE.txt`) |
| `after (9d9d720) widths, zoom, short windows, themes` | 24 footer pictures at 487 px, 200% zoom and short windows; `MATRIX.txt` (216 combinations) |
| `CI design review (9d9d720, run 50229736274)` | `batch/e1-hover` (card hover and Read next hover at 1440 px with the E1 movement), the key pages, and the findings (`summary.md`, `report.jsonl`) |
| `comparisons.html` | Before and after side by side for every state, plus the two CI hover pictures |

Each folder has `SHA256SUMS.txt` and `SOURCE.txt`. The full CI screenshot set (150 MB) was not
uploaded, by design: the storage guard kept CI under 300 MB. Storage was 257.0 MB before the push
and 253.7 MB after.

## 7. Acceptance criteria (plan section 5)

| # | Criterion | Result |
|---|---|---|
| 1 | Scope | Only POL-01 to POL-08; nothing accepted rebuilt |
| 2 | Script | None added; identical client scripts (section 4) |
| 3 | Matrix | Local: 216 combinations (section 3.2). CI: 320/390/820/1440/3440 in both languages and themes |
| 4 | Keyboard, touch, reduced motion | Back to top by keyboard; focus rings unchanged; no hover on touch (media check in the phone project and in the matrix); reduced motion removes the transitions and every movement (tests) |
| 5 | Accessibility | axe clean on every E1 page; one new row on the manga reader, section 5. Targets of at least 24 px; no new sticky or full-screen layers |
| 6 | Without script | E1 adds no script. Back to top is a plain link and the hover states are CSS. Not separately run with JavaScript disabled |
| 7 | CI | Required checks green; Firefox finding 7 reported as it stands |
| 8 | Evidence | Section 6 |

## 8. Notes and limitations carried forward

- **Local format warnings:** a local `prettier --check` of the whole repository warns on two
  untouched files, `tests/unit/contrast.test.ts` and `tests/unit/messages.test.ts`. CI's format
  check passes, which points to line endings in the local checkout. The files were left alone.
- **Wording:** "माथि जानुहोस्" is on the Nepali review list. The search placeholders come with E3.
- **Not checked:** physical phones (no stuck hover is checked by emulation only) and
  screen-reader listening.
- **Open:**
  - Firefox findings 7 and 11;
  - OI-28;
  - concern F (PDF blocking time);
  - OI-S3 (new);
  - hosted verification and the other release gates.
- **Migrations:** 17 and 18 unapplied.

## 9. Next

The owner reviews E1. E2 (the returning header) waits for its authorisation. This report goes
with the next authorised push.
