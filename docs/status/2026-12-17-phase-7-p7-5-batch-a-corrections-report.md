# Phase 7 P7-5 Batch A: final review corrections

**Date:** 2026-12-17 · **Branch:** `design/p7-5-reading`, draft PR #18 (stacked on #17) ·
**Code head:** dd1e92f · **Status:** corrections done; Batch A awaits the owner's final
acceptance. Batches B and C have not started.

Authorised by the owner's final review of Batch A (2026-12-17) and its additions; the
decisions are recorded in `docs/plans/phase-7-plan.md` (section 9b). Not done: no merge,
deployment, hosted migration, dependency change, paid service or backup deletion.

## 1. Changes

| Commit | What |
|---|---|
| a72c370 | The facts line under the title: balanced spacing around "·" (the old local fed3994, brought in from `p75-local-fix`). A space is kept for screen readers. |
| 75d0af0 | **Read next:** each work offered once when it is next (or previous) in several series or collections, and each keeps its "All works in …" link (`uniqueNeighbours`). The "Next in …" label is no longer in small capitals, so names keep the author's case. **Comments:** the visitors' field and the readers' form come before the comments, with a placeholder holding the space while the reader's state loads. **Tests** for both, and for Read next (section 3). |
| 08a8c60 | **Docs:** the owner's decisions, the answers on migration 18, and finding 11. |
| dd1e92f | **Test fix:** the new ordering check now waits for the readers' form. |

**Files changed since 7127edd:**

- **Code:**
  - `src/features/comments/CommentThread.tsx`, `Comments.tsx`;
  - `src/features/reading/ReadingHeader.tsx`, `WorkEnding.tsx`, `read-next.ts`,
    `read-next.test.ts`;
  - `src/styles/reading.css`.
- **Tests:** `e2e-auth/reading.spec.ts`, `e2e-auth/reader-account.spec.ts`.
- **Docs:** `CLAUDE.md`, `docs/plans/phase-7-plan.md`, `docs/security/migration-18-review.md`,
  `docs/security/phase-5-review.md`.

**Dates (decision C):** every reader-facing date already goes through one helper
(`shortDate`): titles, cards, Read next and comments. The remaining `dateStyle: "medium"`
formats are on admin pages only. Nothing changed.

## 2. The ending, in the owner's order

1. literary ending;
2. closing mark;
3. Read next;
4. reactions;
5. write a comment;
6. the comments.

The end-to-end tests check each step. The guest prompt still opens only when a visitor tries to
react or comment. Readers' comment form, posting, editing, replying, reporting and deleting
pass in Chromium, WebKit and Firefox (C4).

## 3. Read next, verified

| Rule | Evidence |
|---|---|
| Next chapter first | Chapter two links to chapter three (`rel=next`); the last chapter has no next link (`reading.spec`) |
| Next in the series or collection, in its own order | A **collection** lists A, a draft, B, a trashed poem, C and an unreleased poem, in that order. From B, Read next offers C; from C, it offers no next work. |
| Each work once | A's next is B in both the series and the collection: B appears once, under the collection, and both "All works in …" links remain. On B's page, no link repeats. Unit tests cover shared next, shared previous and next-versus-previous. |
| The current work excluded | A is never in its own Read next; the other works skip it |
| No drafts, unpublished works or Trash | Never linked, and their slugs are not anywhere in the page's HTML or data |
| Protected works | Title, date and the lock only. No image, no reading time, no excerpt; the HTML and data carry no text of the work |
| Intermediate chapters | Navigation only: no Read next, reactions or comments |
| Never "unread" | The page text is checked for "unread" and "not read" |
| Author's letter case | The label reads "Next in Placeholder reading Collection …" (checked with `innerText`, which applies CSS) |

## 4. JavaScript

- **Method:** the existing `measure()` (`e2e/support/performance.ts`): Chromium, 412 px, Slow
  4G, 4× CPU, no session. It sums the compressed bytes (`encodedBodySize`) of every `.js`
  resource.
- **Builds:** equivalent production builds of the accepted P7-4 code (49a96db) and Batch A
  (08a8c60, the same application code as dd1e92f).
- **Where:** temporary diagnostic branches, `diag/p75-baseline-49a96db` and
  `diag/p75-batch-a-08a8c60`. Their workflow exists only there, runs nothing else and uploads
  nothing (runs 49932102096 and 49932116402; two passes each, identical bytes).
- **Budget:** `Math.round(bytes / 1024) ≤ 160`, so at most 164,351 bytes.

| Page | P7-4 (49a96db) | Batch A | Change | Headroom |
|---|---|---|---|---|
| Home (`/ne`, `/en`) | 160,493 B | 160,493 B | 0 | 3,858 B |
| Work (poem, essay, story; both languages) | 162,873 B | 163,821 B | +948 | **530 B** |
| Chapter (`/ne/…/chapter-one`) | 163,541 B | 163,802 B | +261 | **549 B** |

**Within budget; nothing changed.** The source of the increase:

- **Work pages, +948 B:** one new 949-byte chunk, the Phase 6 `AnalyticsBeacon` and its helper
  (run 49933794838 printed it). Their code and their place on the page are unchanged.
  - The same chunk already loaded on chapter pages in the P7-4 build (runs 49934533166 and
    49934543704).
  - After Batch A, the bundler (Turbopack) also loads it on work pages, presumably because
    Batch A changed which client components the page uses.
  - Analytics code also appears in two other loaded chunks in both builds. So the new chunk is
    probably a duplicate copy, but that is not proven from the minified code.
  - The other two changed chunks were renamed only (identical sizes, ±1 byte).
- **Chapter pages, +261 B:** one chunk grew from 5 to 8 modules and now includes the session
  hint. Chapter pages can now carry the ending (D5), whose reaction and comment islands use it.
- **Not done:** removing the duplicate would mean reorganising client imports for the bundler.
  That is speculative, not needed within the budget, and left alone. With 530 B left, Batch B
  must not add script to reading pages.

## 5. Firefox

**Finding 7 (open):**

| Run | Code | Where it crashed |
|---|---|---|
| Admin auth 49927804288 | 08a8c60 | `:87`, the first account page; 8 tests did not run |
| Admin auth 49934579169 | dd1e92f | C2 (`:565`), the preferences redirect; 26 passed, 1 failed, 3 skipped |

**Finding 11: crash in the admin sign-in accessibility scan (open, separate):**

- **Established:**
  - **The crash.** Firefox "Page crashed" inside axe's `frame.evaluate`, after the sign-in
    form is ready. This is the same kind of crash finding 7 had in accessibility scans.
  - **A bounded reproduction.** The test alone, 40 times without retries:
    - accepted P7-4 build (run 49932102096): **2 of 40 crashed**;
    - Batch A build (run 49932116402): **2 of 40 crashed**.
  - **The full suite.** The CI end-to-end suite once on each build without retries: 341
    passed, no crash (runs 49927803580 and 49927815545).
  - **CI on the PR:**

    | Run | Code | Result |
    |---|---|---|
    | 49885743603 | 9b30b95 | Crash, retry passed (flaky) |
    | 49893761965 | 7127edd | No crash |
    | 49927804319 | 08a8c60 | No crash |
    | 49934579088 | dd1e92f | No crash |

  - **Conclusion:** the crash exists in the accepted P7-4 build at the same rate, so **Batch A
    did not introduce it**. It is intermittent, about 1 in 20 scans of that page. It went
    unseen before only because CI retries.
- **Unknown:**
  - the cause inside Firefox;
  - whether a released Firefox (not Playwright's build) is affected;
  - whether it shares a cause with finding 7.

  No crash dump or trace is available: none was uploaded, as you asked.
- **Options:**
  - **(a)** Keep it open with finding 7, and diagnose both in Phase 8 together with the
    released-Firefox manual check. This is my recommendation.
  - **(b)** Approve one diagnostic run that uploads the Playwright trace of a crash (a few MB,
    kept 2 days).
  - **(c)** Report it upstream to Playwright once it is reduced to a minimal case.

  Nothing was suppressed, retried away or disabled. CI's existing two retries are unchanged.

## 6. Screenshots

**Folder:** `C:\Users\deepa\Projects\Phase 7 design evidence\P7-5 Batch A review\`

- **`before (P7-4 accepted 3dc40d4)\`:** kept, not regenerated.
  `git diff --stat 3dc40d4 49a96db -- src` lists only `src/features/editor/LiteraryEditor.tsx`
  (Author Studio), so these are representative of the accepted baseline.
- **`after (9b30b95)\`:** the first Batch A review.
- **`after corrections (08a8c60)\`:** 68 files, 5.3 MB. Each page in Nepali and English,
  light and dark, at phone (390) and desktop (1440) widths:

  | Folder | What it shows |
  |---|---|
  | `poem` | Poem reading page |
  | `story` | Story opening |
  | `chapter` | Intermediate chapter |
  | `reading-final-chapter` | Final chapter of a complete work |
  | `reading-poem-series` | Read next (deduplicated, author's case), reactions and comments, with the field above the list |
  | `reading-guest-prompt` | Guest sign-in prompt (light theme) |
  | `figure-and-translation`, `translation-partner` | Translation links |
  | `essay` | Essay page |

**Screenshot workflow (design-review.yml, since 9b30b95):**

- **What it uploads:** one step copies only these pages' 390 and 1440 px images into a
  `design-review-batch` artifact, about 4 MB.
- **Storage check:** it passes the same `artifact-headroom.sh` check and 300 MB limit as the
  full set, and is skipped if it would not fit.
- **Retention:** 2 days.
- **The full set:** still skipped while it would not fit.
- **This review:**
  - the 08a8c60 run used 286 + 5 = 292 MB of 300;
  - the dd1e92f run (a test-only change) uploaded one more batch: 293 + 5 = **299 MB of 300**.

  Until the older batches expire (2 days), a further design-review run will skip its batch
  upload. That is the check working, not a failure.
- **Unchanged:** no other upload was added, no limit raised, nothing deleted.

## 7. Test results on dd1e92f

| Workflow | Run | Result |
|---|---|---|
| Repository guard | 49934579168 | ✅ |
| Database (migrations 1–18, pgTAP, lint, types) | 49934579109 | ✅ |
| CI: typecheck, lint, format, unit | 49934579088 | ✅ 70 files, 724 tests |
| CI: build, E2E, accessibility | 49934579088 | ✅ 341 passed, 51 skipped, 0 flaky, 0 failed |
| Admin auth, Chromium and WebKit | 49934579169 | ✅ 188 passed, 8 skipped |
| Admin auth, Firefox | 49934579169 | ❌ finding 7 at C2: 26 passed, 1 failed, 3 skipped |
| Design review | 49934570757 | ✅ 166 passed. Findings: the same 2 accepted pages only (manga dark speech bubbles; admin overflow at 320 and 390 px); every reading page clean |

**On 08a8c60, before the test fix:** the new ordering check failed in Chromium and WebKit
(Admin auth 49927804288, Design review 49927794807), because it ran before the readers' form
had loaded. It was a test defect, not a product one, and dd1e92f fixes it without weakening
the check.

**Accessibility (design review 49927794807, 08a8c60):**

- Every reading page captured is axe-clean, with no sideways scroll in either language or
  theme: poem, story, chapter, essay, both translation pages, Read next, the final chapter.
- The guest prompt is axe-clean when open (`reading.spec`).
- Remaining findings are the accepted P7-4 ones: the manga dark-theme speech bubbles (Batch C)
  and admin overflow at 320 and 390 px (P7-7).

## 8. Remaining defects and decisions

- **Firefox finding 7** (open) and **finding 11** (open; options in section 5).
- **Migrations 17 and 18:** unapplied. 17 first; the reasons and the owner steps are in
  `docs/security/migration-18-review.md`.
- **Work-page JavaScript headroom is 530 B:** Batch B must keep reading pages free of new
  script.
- **New Nepali wording** (22 strings) awaits the owner's review (`docs/i18n/ne-ui-review.md`).
- **Batch A final acceptance;** then Batch B on the owner's approval.
