# Phase 7 P7-5 Batch B: browsing pages

**Date:** 2026-12-17 · **Branch:** `design/p7-5-reading`, draft PR #18 (stacked on #17) ·
**Code head:** 51884bf; the tests' head is c95ae02 · **Status:** done for the owner's review,
not accepted. Batch C has not started.

Authorised by the owner's acceptance of Batch A and authorisation of Batch B (2026-12-17;
`docs/plans/phase-7-plan.md`, section 9b). Not done: no merge, deployment, hosted migration,
dependency change, paid service or Author Studio change. Migrations 17 and 18 stay unapplied.

## 1. Compared with P7-4 first

| Item | Already built in P7-4 | Added in Batch B |
|---|---|---|
| Poetry list | The latest poem as a feature with up to four opening lines; the other poems as numbered rows with title and facts only | One or two lines under each row's title; the feature's opening now also stops at the first stanza's end |
| Collection and series pages | Kind, title, description if written, and a numbered list of links. No cover, no count, no Start reading. Protected works were not listed at all | The approved specimen's opening (cover, kind, title, description, count, Start reading); the works as index rows with their facts; protected works listed with the lock |
| Cards | Real covers on home tiles, Recently published tiles, story books and manga covers, through the existing `work_served_media` lookup | Unchanged. Without a cover, the card no longer repeats its title |
| Search filters | Two chip groups (show, language) that wrap onto several lines | Each group is one row that scrolls sideways, with a hint; the selected filter is kept in view |

**Reused unchanged:** `IndexRow`, `VerseBlock`, `TypeCover`, `SectionHead`, the catalogue query
(`catalogue_works`, C7's allow-list) and the cover lookup.

## 2. Changes

| Commit | What |
|---|---|
| 38af043 | **The four items** (sections 3–6), the new string `Reading.startReading`, unit tests |
| 3c751cc | **Tests:** `e2e-auth/site-browsing.spec.ts`; design-review's batch upload now selects the browsing pages |
| 5c30ef9 | **Fix:** no collection-cover lookup (section 4) |
| 271bcfb | **Test:** the card check gets its own covered placeholder poem |
| 50f9f2a | **Fix:** static fade on the filter rows (section 6; the owner's Firefox report) |
| 51884bf | **Fix:** the selected filter stays in view when a row changes width (section 6) |
| c95ae02 | **Test fix:** manga revocation checked from a new visitor (section 8b) |

**Files:**

- **Code:**
  - `src/features/catalogue/catalogue.ts` (`firstStanza`, `poemPreview`) and
    `collection-page.ts` (new);
  - `FormPage.tsx`;
  - `src/components/literary/IndexRow.tsx`, `VerseBlock.tsx`, `FeatureWork.tsx`,
    `TypeCover.tsx`, `WorkTile.tsx`, `CoverCard.tsx`, `BookCard.tsx`, `CollectionCard.tsx`;
  - `src/app/[locale]/collections/[slug]/page.tsx`;
  - `src/features/reading/queries.ts`;
  - `src/features/search/SearchPage.tsx` and `KeepFilterInView.tsx` (new);
  - `src/styles/pages.css`, `chrome.css`.
- **Messages:** `messages/en.json`, `ne.json`.
- **Tests:**
  - `preview.test.ts`, `collection-page.test.ts` (new);
  - `cards.test.ts`;
  - `e2e-auth/site-browsing.spec.ts` (new).
- **Workflow:** `.github/workflows/design-review.yml` (batch list only).

## 3. Poetry list

- **Which lines:**
  - the first one or two lines of the excerpt, if the author wrote one;
  - otherwise the first one or two lines of the first stanza.
- **Exactly as written:**
  - indentation and inner spaces are kept (rendered `pre-wrap` by `VerseBlock`);
  - blank lines before the poem are skipped, and a line of spaces counts as blank;
  - a one-line stanza shows one line and is never joined to the next stanza;
  - nothing is added: no ellipsis, no punctuation;
  - a long line wraps with the existing hanging indent.
- **Protected poems:** the catalogue carries no text of the work (C7), so there is no preview,
  only the author's public description if one was written. **Owner's decision (2026-12-17):**
  keep showing the public description when written; never any of the poem.
- **Tested:**
  - **unit:** indentation, tabs, blank lines, one-line stanzas, short and long poems, mixed
    Nepali and English, excerpts with Windows line ends, protected poems;
  - **browser:** the same cases on the real page in both languages, plus axe and no sideways
    scroll at 320 px.

## 4. Collection and series pages

- **Opening (the approved specimen):**
  - cover;
  - kind;
  - title;
  - the author's description, only when written (never invented);
  - the number of works;
  - **Start reading**;
  - then the works in the author's order as numbered rows with their facts.
- **Empty parts are hidden:**
  - with no works, the empty note shows and there is no count and no button;
  - with no description, there is no description element.
- **Start reading** opens the first entry, in the author's order, that every visitor can open:
  - a protected work is skipped (it needs its key);
  - drafts, Trash and unreleased works are never listed (RLS);
  - if only protected works remain, there is no button.
- **Protected works** are listed with their catalogue fields and the lock only: title, date, form.
  - Before Batch B they were silently missing from the page, although the collection's card
    already counted them.
  - Their access behaviour is unchanged: the link opens the existing protected landing page.

**The cover is typographic, in the collection's tone. Owner's decision (2026-12-17): option (c),
keep the designed typographic covers for now. Option (a) is recorded as a later idea.**

- **No lookup without a migration.** The database has a `collections.cover_media_id`, and the
  media policy already allows a public collection cover's derived copies to be served. But
  visitors cannot find which copies belong to a cover: `media.original_id` is not readable by
  them (column grants, migration 7). No existing function returns a collection's cover, unlike
  `work_served_media` for works.
- **Nothing can set one yet.** Author Studio has no control to choose a collection cover, so no
  real collection has one.
- **How it was found:** my first version did the lookup. The browser spec, run on a temporary
  diagnostic branch before the PR push, showed it fails for visitors. I removed it (5c30ef9)
  rather than build a migration.
- **Options:**
  - **(a)** A later migration adds a narrow `collection_served_media(p_collection_id)`, like
    `work_served_media`, plus a cover picker in the collection editor. Owner review, Backup and
    apply as usual.
  - **(b)** Show the cover of the collection's first public work instead. This needs no
    migration, but it is a design choice: the image would not be the collection's own.
  - **(c)** Keep typographic covers for collections. **Chosen by the owner (2026-12-17).**

## 5. Cards

- **Real covers:** unchanged from P7-4, used wherever a card has an artwork slot.
- **Without a cover:**
  - the large typographic covers (manga cards, the feature) and the work tiles now show the
    form's icon instead of the title a second time;
  - the small story-book cover already showed no title.
- **Each card:**
  - shows its title once, as the link;
  - the image stays decorative (`alt=""`);
  - the link's accessible name is the title.
- **Tested:**
  - **unit:** every card type;
  - **browser:** every card on home, Recently published (both languages), stories and manga,
    including a placeholder poem with a cover and one without.

## 6. Search on phones

- **Rows:**
  - each group (show, language) is one row that scrolls sideways when it does not fit;
  - only the row scrolls, never the page (checked at 320 px);
  - each row is a list named for screen readers ("Show", "Language"), its filters are links,
    and the selected one has `aria-current`;
  - Tab reaches every filter in order, and each is scrolled fully into view.
- **Hint:**
  - the cut-off filter fades out at the row's end edge;
  - the fade is static, so nothing moves (reduced motion);
  - the fade is exactly as wide as the row's end padding, so the last filter is fully readable
    once the row is scrolled to its end (checked: 32 px clear).
- **Selected filter in view:** a small island on the search page scrolls each row just enough
  to show its selected filter. It does so:
  - on first load, after a refresh, from a direct link and after back and forward;
  - whenever a row changes width, for example when a phone is turned.

  Otherwise it leaves the reader's own scrolling alone.

**Two defects found and fixed during the batch:**

1. **The animated fade never settled (50f9f2a).**
   - **What failed:** you reported Firefox `search.spec.ts:335` timing out at line 353. Run
     49950484755 showed the same failure in Chromium and WebKit, in design review
     (49950478995), and in 16 accessibility checks of the search pages in CI (49950484773).
     All of them failed at the same wait.
   - **Cause, confirmed:** a static test page with the same CSS, opened in Playwright's
     Chromium, Firefox and WebKit, lists the scroll-driven animation in
     `document.getAnimations()` as `running`, even on a row with nothing to scroll.
   - **Fix (in the page):**
     - a static fade, with zero animations in all three engines;
     - the test's wait is unchanged;
     - site-browsing now also checks that the rows have no animation and that the last filter
       is clear of the fade.
2. **The selected filter out of view after a width change (51884bf).**
   - **What failed:** the first review pictures at 390 px showed the selected "सङ्ग्रह" filter
     out of view. The capture loads at 1440 px and then narrows, and the island acted only
     after navigation.
   - **Fix:** a row whose width changes is re-checked. Confirmed in all three engines with a
     static test page; site-browsing checks a wide load narrowed to 320 px.

**Unchanged:** the Recently published page's form filter. It still wraps, as it is not a
search filter.

## 7. JavaScript, exact

- **Method:** the existing `measure()` (Chromium, 412 px, Slow 4G, 4× CPU, no session; compressed
  bytes of every `.js` resource), as for Batch A.
- **Builds:** temporary diagnostic branches; two passes each, identical:
  - Batch A, rebuilt from 08a8c60 (the same application code as dd1e92f): run 49945681078;
  - final Batch B, 51884bf: run 49956069144.

  The first attempt of 49956069144 failed before building: the runner could not start a
  Supabase container. Only that job was re-run.
- **Budget:** at most 164,351 bytes.

| Page | Accepted Batch A | Batch A rebuilt | Batch B (51884bf) | Change vs accepted | Headroom |
|---|---|---|---|---|---|
| Work (poem, essay, story; both languages) | 163,821 | 163,822 | **163,819** | −2 | 532 |
| Chapter | 163,802 | 163,803 | **163,799** | −3 | 552 |
| Home (`/ne`, `/en`) | 160,493 | 160,493 | 160,491 | −2 | 3,860 |
| Poetry list (`/ne`, `/en`) | not measured | 160,493 | 160,491 | −2 vs rebuild | 3,860 |
| Collection page | not measured | 160,493 | 160,491 | −2 vs rebuild | 3,860 |
| Search, no filter (`/ne/search`) | not measured | 160,493 | 160,777 | +284 vs rebuild | 3,574 |
| Search, filtered (`/en/search?show=collections&lang=en`) | not measured | 160,493 | 161,726 | +1,233 vs rebuild | 2,625 |

**Reading pages gain no script.**

- **What changed:** compared chunk by chunk, every difference on the work, chapter and home pages
  is a renamed chunk with an **identical decoded size**: 20,282 bytes, plus 9,140 (chapter) and
  8,997 (work). Their compressed sizes differ by 1–2 bytes.
- **Cause:** Turbopack names chunks by content hash. The hash strings inside compress slightly
  differently.
- **Rebuild variation:** the same Batch A code rebuilt measured 1 byte more than the accepted
  figure for the same reason. Nothing was optimised.

**Search** loads one new 1,235-byte chunk (2,519 decoded). It holds the filter island and,
apparently, a copy of the analytics beacon's code.

- **Without filters:** it replaces the 949-byte beacon chunk, so the net is +284.
- **With filters:** both chunks load, so +1,233. Why the beacon chunk also loads there is not
  established from the minified code.

Both are within budget; no limit was raised.

## 8. Tests

**Final head c95ae02** (the code of 51884bf plus one test change): section 8a.

**On 50f9f2a, the static-fade fix:**

| Workflow | Run | Result |
|---|---|---|
| Repository guard | 49955699855 | ✅ |
| Database | 49955699894 | ✅ |
| CI: typecheck, lint, format, unit | 49955699858 | ✅ |
| CI: build, E2E, accessibility | 49955699858 | ✅ 340 passed, 51 skipped, **1 flaky**: Firefox finding 11 (the admin sign-in scan crashed, "Page crashed"; CI's existing retry passed) |
| Admin auth, Chromium and WebKit | 49955699893 | ✅ 194 passed, 8 skipped |
| Admin auth, Firefox | 49955699893 | ❌ **finding 7** at `reader-account.spec.ts:87` ("Page crashed"); 1 failed, 8 did not run, 3 skipped |
| Design review | 49955690365 | ✅ 172 passed |

**On 271bcfb, the first push:** every failure was the animated fade.

- `search.spec.ts:335` failed in Chromium, WebKit, Firefox and design review.
- 16 accessibility cases on `/ne|en/search` failed in CI, across 4 browser projects in both
  themes.
- Firefox finding 7 failed at C2.

All passed on 50f9f2a, with no test changed.

**Before the PR push:** the Batch B spec ran on a diagnostic branch with its prerequisites, in
Chromium, with no retries.

- **First runs:** they found two defects in my seed queries (test-only) and the collection-cover
  defect (product, section 4).
- **Final run 49949748487:** 30 passed.

**Unit tests:** 72 files, 739 tests (locally; CI on 50f9f2a passed).

### 8a. Final runs (c95ae02)

| Workflow | Run | Result |
|---|---|---|
| Repository guard | 49965147327 | ✅ |
| Database (migrations 1–18, pgTAP, lint, types) | 49965147363 | ✅ |
| CI: typecheck, lint, format, unit | 49965147399 | ✅ 72 files, 739 tests |
| CI: build, E2E, accessibility | 49965147399 | ✅ 341 passed, 51 skipped, 0 flaky, 0 failed |
| Admin auth, Chromium and WebKit | 49965147352 | ✅ 194 passed, 8 skipped (includes `site-browsing` and the manga revocation test) |
| Admin auth, Firefox | 49965147352 | ❌ **finding 7** at `reader-account.spec.ts:87`, "Page crashed" in the accessibility scan: 1 failed, 8 did not run, 3 skipped; its setup step 18 passed |
| Design review | 49965141447 | ✅ 172 passed; batch screenshots uploaded |

**On 51884bf:**

| Workflow | Run | Result |
|---|---|---|
| Repository guard | 49960576298 | ✅ |
| Database | 49960576269 | ✅ |
| CI | 49960576366 | ✅ 341 passed, 51 skipped, 0 flaky; unit 72 files |
| Design review | 49960569881 | ✅ 172 passed |
| Admin auth, Chromium and WebKit | 49960576415 | ❌ `manga.spec.ts:669`, line 835: `read ECONNRESET` (section 8b); 189 passed, 1 failed, 4 did not run, 8 skipped |
| Admin auth, Firefox | 49960576415 | ❌ **finding 7** at C2 (`reader-account.spec.ts:565`) |

**Skipped tests:** the 51 skipped in CI and the 8 skipped in Admin auth are the existing skips,
unchanged: design-review-only captures and browser-specific steps. Nothing was skipped,
retried or weakened to obtain a pass. CI's existing retries (2, E2E suite only) are unchanged.

### 8b. The manga revocation failure (51884bf)

**What failed:** `manga.spec.ts:669`, at line 835. Just after the chapter was unpublished, the
visitor's `GET /media/<page file>` ended with `read ECONNRESET`, with no response. The 4 later
tests in that serial file did not run.

**Proven:**

- **The server did not crash or restart.** Playwright starts the server once and never restarts
  it. All 189 other Chromium and WebKit tests passed on it, including every spec file that runs
  after manga.
- **The request reused an idle connection at the server's closing time.**
  - **From the trace (`test.trace`):** the visitor's previous response ended 5,993.8 ms before
    the failing request started. In between, the test measured the reader page and unpublished
    the chapter as the administrator.
  - **Node 26's server:** it closes an idle keep-alive connection after `keepAliveTimeout`
    5,000 ms plus `keepAliveTimeoutBuffer` 1,000 ms, so 6,000 ms. Verified with the same Node
    version: `next start` sets no other value here.
  - So the request was sent on its pooled connection about 6 ms before the server's idle timer
    closed it.
- **The code under test is unchanged.** The media route and the revocation logic are not
  changed in Batch B. Earlier runs of the same test on this branch passed.

**Not proven:**

- No server log was uploaded, so I cannot show the server closing that particular socket.
- The keep-alive race is inferred from the timing; it was not observed directly.

**Fix (test only, c95ae02):**

- The revocation checks use a new visitor context, so a new connection is opened.
- The check is unchanged: every unpublished page file must answer 404, and Storage must refuse
  it.
- No retry was added. The administrator's draft-preview check after it is unchanged.

**Result:** c95ae02 passed this test (Admin auth 49965147352). That is one run; the fix is
supported by the timing evidence above, not by the rerun alone. Admin auth was not rerun on
51884bf. The evidence pointed to the test's connection, so I made the smallest test fix and
let the push run it.

## 9. Accessibility

- **Clean:** axe on the poetry list at 320 px, a collection page, and search at 320 px with
  filters applied (site-browsing). The CI accessibility suite's search pages are clean in
  Chromium, Firefox and WebKit, light and dark (50f9f2a).
- **Not new:** the design review's findings are the accepted P7-4 ones: manga dark-theme speech
  bubbles (Batch C) and admin overflow at 320 and 390 px (P7-7).
- **Robustness:** the filter rows hide their scrollbar; the fade and the cut-off filter are the
  hint. Keyboard focus scrolls filters into view.
- **Not done:** no screen-reader listening session. That remains the pre-launch gate.

## 10. Pictures

**Folder:** `C:\Users\deepa\Projects\Phase 7 design evidence\P7-5 Batch B review\`

| Subfolder | What |
|---|---|
| `before (P7-4 accepted 3dc40d4)` | 88 files from the accepted P7-4 evidence zip: poetry, stories, manga, Recently published, home, series, the collections index, search (start, filtered, no results, empty). Batch A changed no browsing page (`git diff 3dc40d4 dd1e92f`: reading, comments, editor and structure only; its catalogue change is the completion label, hidden until migration 18) |
| `after (271bcfb)` | 112 files: the first push, with the animated fade and before the width fix. The selected filter is out of view in the 390 px search pictures, which is the defect fixed in 51884bf |
| `after (51884bf)` | 112 files: the final product code. Design review 49960569881; c95ae02 changes a test only. The 390 px search pictures now show the selected filter in view |

**Each page** is captured in Nepali and English, light and dark, at phone (390) and desktop
(1440) widths.

**Batch B pages:**

| Folder | What |
|---|---|
| `browse-poetry-previews` | Poem previews |
| `browse-collection-cover` | Series opening: description, Start reading, a protected first entry |
| `browse-collection-plain` | Collection opening without description |
| `browse-collection-empty` | Empty collection |
| `browse-search-selected` | Scrolled filter rows with the last filters selected |

**Unchanged pages for comparison:** `series`, `poetry`, `stories`, `manga-catalogue`, `latest`,
`home-final`, `search-filtered`, `search-no-results`, `empty-search`.

**Uploads:** only design-review's existing `design-review-batch` artifact, about 13 MB each time
(same 300 MB check, 2 days). The full set was skipped by the headroom check, as before.

## 11. New Nepali wording

| Key | English | Nepali (from the approved specimen) |
|---|---|---|
| `Reading.startReading` | Start reading | पढ्न सुरु गर्नुहोस् |

It is added to `docs/i18n/ne-ui-review.md` (row 108; the rows after it are renumbered). It
awaits your review with the other pending strings.

## 12. Remaining defects and decisions

- **Decided (2026-12-17):**
  - collection covers stay typographic (option c; option a is a later idea);
  - protected poems show the author's public description, never any of the poem.
- **Firefox finding 7 and finding 11:** open, Phase 8 (option a).
  - **Finding 7:** seen at C2 (51884bf) and `:87` (50f9f2a, c95ae02).
  - **Finding 11:** flaky once in CI (50f9f2a).
  - Each time it was "Page crashed" inside an accessibility scan.
- **Migrations 17 and 18:** unapplied.
- **Nepali wording:** one new string awaits your review.
- **The manga connection reset:** fixed in the test, from timing evidence; one passing run
  (section 8b). If it recurs with a new visitor context, the server's idle timeout becomes the
  next thing to examine.
- **Temporary diagnostic branches:** `diag/p75-baseline-49a96db`, `diag/p75-batch-a-08a8c60` and
  `diag/p75-batch-b-3ad4cc1` are deleted now that their results are in this report and in the
  Batch A report.
