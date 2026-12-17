# Phase 7 P7-5: the new ending order and newest-first comments

**Date:** 2026-12-17 · **Branch:** `design/p7-5-reading`, draft PR #18 · **Code:** 17e3525 ·
**Final head:** 88bc36f (formatting of a test file only).

**Status:** done for the owner's review. Batch C has not started.

**Authorised:** the owner's acceptance of Batch B and the "one small change before Batch C"
(`docs/plans/phase-7-plan.md`, section 9b, 2026-12-17).

**Not done:** no merge, deployment, migration, dependency or paid service. No change to
moderation, sign-in or protected-work rules. Migrations 17 and 18 stay unapplied.

## 1. What changed

**Ending order**, on poems and other single works, a chaptered story's main page, and a complete
story's final chapter:

1. the text or the chapter list, with the closing mark where it exists;
2. reactions;
3. comments;
4. Read next: each series' or collection's next and previous work, and "All works in …";
5. more of the same form;
6. all of this form, and Search all works.

One component (`WorkEnding.tsx`) serves every page type, so the order is the same everywhere.

**Unchanged:**

- **D5:** a complete story's ending still follows its final chapter. Chapters that are not
  final, and the main page of a complete story, carry no ending.
- **Chapter navigation.**
- **Reactions, Read next and explore links:** only their position changed.

**Comments:**

- **Order:** the writing box, then the comments, newest first.
- **Newest 3:** the three newest comments are shown, each with its replies. Replies stay under
  their comment, oldest first, and do not count towards the three.
- **The rest:** behind a native `<details>` labelled "Show all comments (N)". N is the total
  number of public comments, including replies, the same figure as in the heading. The control
  is not shown at 3 or fewer.
  - **Works without JavaScript:** it is plain HTML, so visitors get no script for it.
  - **Keyboard:** Enter and Space toggle it.
  - **Screen readers:** browsers announce it as a disclosure with its expanded state.
  - **Visible:** a chevron and a visible focus ring; the target is at least 24 px.
- **A reader's own actions** show at once. Every action already refreshes the comments (the
  existing `updateTag`):
  - **a new comment** appears first;
  - **a reply or an edit** behind the disclosure appears with the disclosure still open, because
    the page never closes it.
- **The same arrangement for everyone:** visitors' server-rendered list and readers' island share
  `thread.tsx`.

**Loading (`queries.ts`):**

- **The newest 300:** the 300 newest public comments are read (before: the oldest 300), with an
  exact count of all public comments.
- **No reply loses its comment.** A reply is always newer than its comment, so every reply of a
  comment within the 300 is also within them. A reply inside the 300 whose comment is older is
  the only case left: that comment is read separately, by id, in requests of up to 100 ids.
- **Hidden comments:** RLS still decides what is public. As before, a reply to a hidden comment
  is shown on its own.
- **More than 300 comments:** a note says "Only the newest N comments are shown here." Older
  comments are not read.

## 2. JavaScript, exact

- **Method:** the same as Batch B (`measure()`, Chromium, 412 px, Slow 4G, 4× CPU, no session).
- **Build:** a temporary diagnostics branch on 6c70139, which has the same application code as
  17e3525 except the empty-list fix in `thread.tsx`, a server-and-island file that visitors do
  not download. Run 49972261837; two passes, identical.
  - The first attempt of that job failed before building: the runner could not start a Supabase
    container. Only that job was re-run.

| Page | Batch B (accepted) | Now | Change |
|---|---|---|---|
| Work (poem ne/en, essay, story) | 163,819 | **163,816** | −3 |
| Chapter | 163,799 | **163,796** | −3 |
| Home, poetry list, collection | 160,491 | 160,490 | −1 |
| Search, no filters | 160,777 | 160,776 | −1 |
| Search, filtered | 161,726 | 161,725 | −1 |

- **No script was added.** Compared chunk by chunk, every difference is a renamed chunk with an
  **identical decoded size** (work 8,997 and 20,282 bytes; chapter 9,140 and 20,282). Content
  hashes in the names compress slightly differently. The limit is unchanged.
- **Why the comments cost visitors nothing:**
  - `Comments.tsx` is a server component.
  - The `<details>` is HTML.
  - The readers' island (`CommentThread`) loads only in a browser with a session.
- **Headroom:** work 535 bytes, chapter 555 bytes.

## 3. Tests

**New `e2e-auth/comments-order.spec.ts`:** in Chromium, WebKit and Firefox (added to the reader
journeys). Every work, account and comment is a fabricated, labelled placeholder made in the local
test database and deleted afterwards.

- **0 comments:** "No comments yet.", no count, no control.
- **1 comment:** the comment, the count, no control.
- **3 comments:** three threads newest first; one has two replies, which stay oldest first under
  it. No control. The writing box comes before the list.
- **4 comments:**
  - the newest three, then "Show all comments (5)", closed;
  - keyboard open and close;
  - axe clean closed and open, in light and dark;
  - Nepali "सबै टिप्पणी देखाउनुहोस् (५)" with Nepali digits.
- **Without JavaScript:** the disclosure opens. No sideways scroll at 320, 390 or 1280 px.
- **307 comments**, including a reply whose comment is older than the newest 300:
  - the count shows 307 and the note says 301 shown;
  - 300 threads, with the old comment last and its reply under it;
  - the 6 oldest are not read, and no reply stands alone.
- **A signed-in reader:**
  - the writing box comes first;
  - a new comment appears first at once, and the total updates;
  - a reply to a comment behind the disclosure appears at once, with the disclosure still open;
  - an edit of their own oldest comment appears at once, marked "Edited";
  - the database holds exactly their 3 comments.

**`e2e-auth/reading.spec.ts`:** the order on every page type.

- **Poem:** the order, and inside Read next, the collections before "more of the same form".
- **Essay and single story:** in English, plus the essay in Nepali.
- **Chaptered story's main page:** the chapter list, then the new order.
- **Complete story's final chapter:** the closing mark, chapter navigation, then the new order.
- **Old order:** the test that expected it was updated; nothing else was weakened.

**Unit:** `thread.test.ts` covers 0, 1, 3 and 4 threads, replies, a reply to a hidden comment,
and 400 comments, each shown exactly once.

**Pre-push check:** a temporary diagnostics branch, with no retries.

| Round | What failed | Kind | Fix |
|---|---|---|---|
| 1 | The fabricated reader lands on `/ne/account` (the default language), not `/en/account` | Test | Accept either |
| 1 | An existing check expects the empty `<ol class="comment-list">`, which my change had dropped | Change in my code | Restored the old markup; the existing check is unchanged |
| 2 | The reply check matched the words still in the reply box. The trace's screenshot shows the posted reply correctly under its comment | Test | Wait for the posted reply's own text |
| 3 | Nothing: 20 passed in Chromium, 12 in WebKit and Firefox | — | — |

### 3a. Required runs

**Final head 88bc36f** (17e3525 plus Prettier formatting of `e2e-auth/reading.spec.ts`):

| Workflow | Run | Result |
|---|---|---|
| Repository guard | 49981002124 | ✅ |
| Database (migrations, pgTAP, lint, types) | 49981002025 | ✅ |
| CI: typecheck, lint, format, unit | 49981002171 | ✅ |
| CI: build, E2E, accessibility | 49981002171 | ✅ 341 passed, 51 skipped, 0 flaky, 0 failed |
| Admin auth, Chromium and WebKit | 49981002119 | ✅ 207 passed, 8 skipped, 0 failed (includes `comments-order` in both, `reading` and `autosave`) |
| Admin auth, Firefox | 49981002119 | ❌ **finding 7** only (`reader-account.spec.ts:87`, "Page crashed"): 1 failed, 8 did not run, 3 skipped; its setup step 18 passed. `comments-order` passed in Firefox |
| Design review | 49980996037 | ✅ 179 passed; the picture batch was **not uploaded** (section 5) |

**First push, 17e3525:**

| Workflow | Run | Result |
|---|---|---|
| Repository guard, Database | 49976128990, 49976129033 | ✅ |
| CI | 49976128838 | ❌ **format check:** `e2e-auth/reading.spec.ts` was not formatted after my last edit. Unit tests and Build/E2E did not run |
| Admin auth, Chromium and WebKit | 49976128851 | ❌ `autosave.spec.ts:190` failed (section 3b); 195 passed, 11 did not run, 8 skipped |
| Admin auth, Firefox | 49976128851 | ❌ finding 7 only |
| Design review | 49976123115 | ✅ 179 passed; batch not uploaded (storage) |

**Local checks before the second push:**

- **Format check:** passed on the committed files. Two unit test files show Windows line endings in
  this checkout only; their committed copies are formatted correctly.
- **Typecheck, lint:** passed.
- **Unit tests:** 73 files, 746 tests passed.

**Skipped tests:** the existing skips, unchanged. Nothing was skipped, retried or weakened to obtain
a pass.

### 3b. The autosave "crashed tab" failure (17e3525)

**What failed:** `autosave.spec.ts:190`, at line 212. The test types a line while the browser is
offline, blocks the work page's POST requests, then leaves the page, simulating a crash. It
expects the server draft **not** to contain that line yet; the next step restores it from the
local copy. The server draft already held the line. The 11 later tests in that serial file did
not run.

**Timeline,** from the browser trace (wall-clock, UTC):

| Time | Event |
|---|---|
| 04:35:10.615 | offline set |
| 04:35:10.656 | typing starts |
| 04:35:11.824 | **the only save request in the trace:** a POST to the work page, failed with `ERR_INTERNET_DISCONNECTED`; the status shows "offline" at .108 the next second |
| 04:35:12.118 | `page.route` (abort the page's POSTs) becomes active |
| 04:35:12.123 | navigation to `about:blank` starts; the "leave with unsaved changes?" dialog opens at .136 and is accepted at .137 |
| about 04:35:12.21 | the check reads the draft: it holds the line |

**Proven:**

- The trace records exactly one save request, and it failed offline. **No recorded request saved
  the draft.** The request that did save it is not in the trace.
- **It was not the editor's offline retry:** that waits 10 s (`AUTOSAVE_TIMING.offlineRetryMs`).
- **It was not the editor's close path (OI-43):** a full navigation does not unmount the page's
  React tree.
- **Its timing:** the save happened between 11.824 and about 12.21. That window straddles the
  moment `page.route` became active (12.118), so I cannot say whether it was sent before or
  after.
- **It is the known intermittent failure.** Checkpoint 2, item 12 of
  `docs/plans/phase-3-m5-checkpoint-2-proposal.md` (later OI-28) had the same symptom: the
  server draft already held the line typed offline. It failed in 2 of 5 runs then, and a rerun
  passed.
  - The `page.route` block was added afterwards, for the hypothesis that Playwright lifts the
    offline emulation while the old document unloads. It made the failure rarer, not
    impossible.
  - This change touches no editor, autosave or admin code: `git diff 51884bf 17e3525` has no
    such files.
- **On 88bc36f** (equivalent code), the same test passed in the complete Admin auth run
  49981002119.

**Not proven:**

- **Which request carried the save.** The most likely path is the editor's `online` handler
  (`controller.retry()`). It would fire in the unloading document if Chromium drops the offline
  emulation for that document during navigation, and its request is then seen by neither the
  trace nor `page.route`. This matches item 12's hypothesis, but neither the event nor the
  request is visible in the evidence.
- **Server log:** no server log was uploaded, so the server-side request cannot be shown.

**No writing was lost:**

- The failure is the opposite of loss: the line reached the server **earlier** than the test
  expected.
- At the same moment, the encrypted local copy also existed (the test's check that it holds
  one copy passed first).
- **The editor behaved as designed:** it saves as soon as it believes it is online.
  - Saving rejects stale versions: `expectedVersion` makes a conflicting save fail and keeps
    both texts (`autosave.spec.ts`, "two windows").
  - So an early save cannot overwrite newer text.

**What I did and did not change:**

- **Not changed:** the editor is not at fault, so I did not touch it, and I did not change this
  test.
- **Why the test was left as it is:** I could not prove the cause from the evidence. A test change
  I cannot show to be effective would not be "the smallest fix", and a retry is not allowed.
- **If you want it hardened:** the smallest change I would propose closes both possible gaps,
  while the check stays exactly the same:
  - block POSTs for the whole browser context, rather than only the page;
  - start blocking when the browser goes offline, rather than just before leaving.
- **Status:** OI-28 stays open, intermittent.

## 4. Accessibility

- **axe:** clean on the comments area, with the disclosure closed and open, in light and dark
  (comments-order). Design review covers each new capture in both languages and themes.
- **Disclosure:** native `<details>`, so keyboard and screen-reader support come from the
  browser.
- **Not done:** no screen-reader listening session; that remains a pre-launch gate.

## 5. Pictures

**Folder:** `C:\Users\deepa\Projects\Phase 7 design evidence\P7-5 ending and comments review\`

| Subfolder | What |
|---|---|
| `before (Batch A order, pictures from 08a8c60)` | 48 files from the accepted Batch A evidence: `poem`, `essay`, `story`, `chapter`, `reading-poem-series`, `reading-final-chapter`. Reading pages are unchanged since then (`git diff 08a8c60 51884bf`: only the collection-page query) |
| `after (88bc36f)` | **Not saved yet:** artifact storage is full (section 5a) |

**After set:**

- **Endings:** `reading-poem-series`, `reading-essay`, `reading-chaptered`,
  `reading-final-chapter`.
- **Comments:** `comments-empty`, `comments-three`, `comments-four` (closed), `comments-open`
  (the disclosure opened).

Each covers both languages, both themes, phone (390) and desktop (1440).

### 5a. Why the "after" pictures are missing

- **Storage:** design review took all 64 pictures on both pushes. The upload check then found
  artifact storage at 299 of 300 MB, so it skipped the 5 MB batch, as designed. Test results are
  unaffected.
- **What fills it:** reports from 2026-12-16 with 2-day retention (about 50 MB of placeholder
  screenshots and reports, the earliest expiring 2026-12-18 00:36 UTC), and three Batch B
  design-review batches (13 MB each).
  - Two of the Batch B batches (271bcfb and 51884bf) are already saved in the Batch B evidence
    folder.
- **Options:**
  - **(a)** After the 2026-12-16 artifacts expire, re-run design review on 88bc36f; the code is
    unchanged.
  - **(b)** With your approval, delete the two Batch B batches already saved locally, after
    checking their SHA-256 against the local copies, then re-run design review.

## 6. New Nepali wording

| Key | English | Nepali |
|---|---|---|
| `Comments.showAll` | Show all comments ({count}) | सबै टिप्पणी देखाउनुहोस् ({count}) |
| `Comments.olderNotShown` | Only the newest {count} comments are shown here. | यहाँ नयाँ {count} टिप्पणी मात्र देखाइएका छन्। |

- **Wording:** "देखाउनुहोस्" follows the existing `Latest.showAll`.
- **Review list:** both strings are added to `docs/i18n/ne-ui-review.md` (rows 254 and 255).

## 7. Remaining defects and decisions

- **Firefox findings 7 and 11:** open, Phase 8.
- **Migrations 17 and 18:** unapplied.
- **Nepali wording:** awaits your review.
- **Decision (minor):**
  - **Now:** "Show all comments" keeps its label when open; the chevron turns and browsers
    announce "expanded".
  - **Alternative:** a second label, such as "Show fewer comments", would be one more string.
- **OI-28:** the autosave "crashed tab" test failed once (section 3b). Intermittent, open; no
  writing lost.
- **"After" pictures:** not saved yet (section 5a). Your choice of option (a) or (b) is needed.
- **Temporary diagnostics branch** `diag/p75-ending-6c70139`: deleted now that its results are
  here. Its 0.7 MB trace artifact expires on its own on 2026-12-18.
