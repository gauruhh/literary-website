# Phase 3 M4 live check (dev project)

Run on **literary-website-dev** after migration 9 is applied (done 2026-12-03) and the M4 code
is CI-green. Use **placeholder text only** (no real literature until backups are verified).
Sign in at `http://localhost:3000/admin/login` with `npm run dev`; use a second, private
browser window as the "visitor" (never signed in). Note the time of each step; Claude then
checks the database read-only and compares.

Since 2026-12-03 (OI-27): pasting text with indentation, tabs or blank lines **outside** Verse
asks first: **Keep the formatting (Verse)**, **Paste as prose** or **Cancel**. With Verse already
on, nothing is asked. Text is shown exactly as stored in the editor, the preview and the
public pages.

Suggested placeholder text (paste it, don't retype it):

```
नमुना पङ्क्ति १ (placeholder)
    नमुना पङ्क्ति २ — चार खाली ठाउँ
	नमुना पङ्क्ति ३ — ट्याब ॥

placeholder line four
```

## A. Outstanding M3 step: two tabs editing at once

1. Open any placeholder work in **tab A** and wait until it shows "Saved at …".
2. Open the **same work in tab B** (a second tab of the same window) *now*, before changing
   anything.
3. In tab A type "placeholder A", wait for "Saved at …".
4. In tab B (which still shows the old text) type "placeholder B" and wait 3 seconds.
   **Expected:** tab B shows "This draft was changed somewhere else".
5. Choose **Keep the text in this window**. **Expected:** "Saved at …"; History lists a
   "Replaced by another window's text" entry holding tab A's text.
6. Repeat 3–4 once more and choose **Use the saved version**. **Expected:** tab B shows tab A's
   text; History lists an "Unsaved text from another window" entry holding tab B's text.

## B. Preview and publish

7. Works → New work → Form *Story*, language *Nepali*, a placeholder title, web address
   `live-m4-story`. In the editor choose **Verse**, paste the text above, **Save**.
8. The Publication box shows "Draft (not public)". In the visitor window open
   `/ne/works/live-m4-story`. **Expected:** "not found".
9. Click **Preview and publish**. **Expected:** the verse looks exactly as pasted (spaces, tab,
   blank line). Note the draft version shown. Click **Publish this version**.
10. Visitor window, reload `/ne/works/live-m4-story` and open `/en/works/live-m4-story`.
    **Expected:** both show the verse exactly; the interface language differs, the text does not.

## C. Drafts stay private; stale previews cannot publish

11. In the editor add a line "placeholder edit one", **Save**. The Publication box now says
    the draft has unpublished changes. **Expected:** the visitor page is unchanged.
12. Open **Preview and publish** in a new tab (tab P) but do not publish. In the editor add
    "placeholder edit two", **Save**. In tab P click **Publish this version**.
    **Expected:** "The draft changed after this preview, so nothing was published." Visitor
    page still unchanged.
13. Reload tab P (it now shows both edits) and publish. **Expected:** visitor page shows both.

## D. Chapters

14. On the work page, Chapters: add `live-chapter-one` and `live-chapter-two`, each with a
    placeholder line, saved.
15. Publish chapter one only (open it → **Preview and publish** → publish). Visitor:
    `/ne/works/live-m4-story/live-chapter-one` works; `…/live-chapter-two` is "not found"; the
    work page lists only chapter one.
16. Work page → **Unpublish**. **Expected:** the visitor gets "not found" for the work **and**
    chapter one. Then publish the work again from its preview: both return.
17. Publish chapter two. On the work page press **Tab** to chapter one's **↓** button and press
    **Enter**. **Expected:** the order changes in the admin list and on the visitor's work page.

## E. Series

18. Collections → New: kind *Series*, language *Nepali*, placeholder title, address
    `live-m4-series`. Add the story. Create a second placeholder work (*Poem*,
    `live-m4-poem`, one line saved, not published) and add it too.
19. **Publish** the series. Visitor `/ne/collections/live-m4-series`: only the story is listed.
    Publish the poem: it appears. Move it **↑**: the visitor order changes.

## F. Trash, restore, permanent deletion

20. Open the poem → **Move to Trash**. **Expected:** it is gone for the visitor (work page and
    series). Trash lists it. **Restore as draft**: it returns as a draft (still not public).
21. Move the poem to Trash again. In Trash, the **Delete permanently** button stays disabled
    until the exact web address `live-m4-poem` is typed; a final confirmation follows.
    **Expected:** the poem is gone; the story, its chapters and the series are untouched.

## G. Export

22. Open the story → **Export (ZIP)**. Open the file with Windows Explorer (right-click →
    Extract All). **Expected:** `README.txt`, `manifest.json`, `draft/`, `published/` and a
    folder per chapter; `published/work.txt` shows the verse exactly (open it in Notepad).

## H. Privacy

23. In the visitor window open `/admin/works/<id>/preview` and `/admin/works/<id>/export`
    (copy the id from the admin address bar). **Expected:** the sign-in page, never the text.

## Rules for every live check (OI-31, 2026-12-03)

- **Restart the development server** (Ctrl+C in its terminal, then `npm run dev`) after any change
  to the application code and before starting or resuming a live check.
- **Do not change application code** while a manual check sequence is in progress.
- Check public visibility with **ordinary requests**: a normal page load in the private window,
  or a plain request with no session and no cache headers. Never use requests that send
  `Cache-Control: no-cache` (a hard refresh, DevTools "Disable cache", a `no-store` fetch): the
  development server then skips its caches and shows fresh data, hiding caching problems.

Report "all steps matched" or the step numbers that differed. Clean-up is optional: the
placeholder works can be moved to Trash and deleted permanently.

## Results log
| Date | Step | Result |
|---|---|---|
| 2026-12-03 | 1 (part B, steps 7–10) on `live-m4-story` | First attempt: publication worked but the text was stored as paragraphs and the reader collapsed indentation (OI-27). After the fixes, the owner's repeat passed all 10 checks plus the optional direct Verse paste. Read-only check: one Verse block, exact bytes (4 spaces, tab, blank line), NFC, published version 20, current draft identical to it. **Passed** |
| 2026-12-03 | 2 (part A, two tabs), first attempt | Owner reported all checks matched. Read-only check: the test ran on the existing draft work `testzip` (never published), not on `live-m4-story` (unchanged; its published verse still exact). Recorded: one "Keep the text in this window" resolution at 12:08:09 UTC (a `replaced` entry with "placeholder A"; the kept text has "placeholder B2"). Not recorded anywhere: the "Use the saved version" resolution (no `unsaved_copy` entry, no "placeholder A2"). No other work changed. `testzip`'s earlier state is in its History; nothing reverted (owner's decision). **Not passed: repeat on `live-m4-story`** |
| 2026-12-03 | 2 (part A), repeat on `live-m4-story` | Owner: all 9 checks matched. Read-only check: `replaced` entry with "placeholder A" (12:16:26 UTC); `unsaved_copy` entry with "placeholder B2" (12:17:58 UTC); draft version 27 ends "placeholder B placeholder A2"; published verse unchanged and exact; no other work, chapter, collection or audit change since 12:10 UTC. `testzip` left unchanged (owner decision). **Passed** |
| 2026-12-03 | 3 (part C), first attempt on `live-m4-story` | Owner: all 8 checks matched (refusal message seen; refusals leave no database record). Read-only check: **two** publications (12:38:25 and 12:42:16 UTC), each equal to the draft saved just before it (no out-of-date version published); the first came before "edit two" existed. Published = draft (version 32); original verse exact; nothing else changed. Discrepancies: "placeholder edit one" stored as "placeholder edit " ("one" removed between 12:33 and 12:38), and **no line breaks** before the added lines (Enter in Verse should insert one; CI covers it). **Not passed**: questions to the owner, then repeat |
| 2026-12-03 | 3 (part C), repeat on `live-m4-story`, one action at a time | Restored published version 32 from History (a `before_restore` entry kept the previous draft, which had lost text between 12:43 and 12:48 UTC: cause **unexplained**, owner does not remember deleting it; the earlier loss of "one" is likewise unexplained). Added "placeholder edit one" and "placeholder edit two" on new lines (Enter in Verse stores `
`, verified). **Version 46 was published at 13:09:03 UTC (18:54:03 Nepal time), a publication the owner's report did not describe; cause unconfirmed** (most consistent with Publish clicked in a then-current preview; it was not an out-of-date publish). Then "placeholder stale test" added (draft 48); the out-of-date preview's Publish was **refused** ("The draft changed after this preview, so nothing was published…") and no publication followed; the public page showed version 46 without the draft-only line. After reloading the preview, version 48 was published at 13:55:19 UTC (19:40:19 Nepal time): exactly one publication, equal to the draft byte for byte, original verse exact, NFC. `/ne` and `/en` fetched without a session: status 200, text exact. No other work, chapter or collection changed. **Passed** |
| 2026-12-03 | 4 (part D), actions 1–5 on `live-m4-story` | Chapter one and two created as drafts at positions 1 and 2; chapter one published alone (two not public, not listed); unpublishing the work hid both pages while chapter one kept its status; republished once (version 48, text identical); chapter two published; `/ne` and `/en` pages and previous/next links verified without a session. Each action verified read-only. **Actions 1–5 passed** |
| 2026-12-03 | 4 (part D), action 6 (keyboard reordering) | Reordering worked (final order one, two; both published; text unchanged; nothing else changed), but the owner found unstable controls, stale and duplicate messages and confusing repeated moves (OI-29). The number of moves cannot be confirmed read-only: moves write no audit entry (OI-30). **Not passed**: fix, CI, then repeat action 6 |
| 2026-12-03 | 4 (part D), action 6 repeat after the OI-29 fix (CI: runs 47134434909, 47134434776) | Owner: controls stable and aligned, reordering works both ways, keyboard focus correct, final order one, two on the admin and public pages. Read-only check: positions 1 and 2, no gaps, nothing in Trash; both chapters published with published text = draft (unchanged since creation); work version 48 unchanged; the only changes since chapter two was published are the two chapter rows at 15:15:39 UTC (the last swap). The **number** of moves cannot be confirmed (OI-30: moves are not audited). `/ne` and `/en` work and chapter pages and previous/next links verified without a session. Narrow-width layout and the dimmed end arrows were not reported separately by the owner; they are covered by `e2e-auth/reorder.spec.ts` at 390 px. OI-29 closed. **Step 4 passed** |
| 2026-12-03 | 5 (part E), action 1 | Series `live-m4-series` created (draft). First "Add" of the story never reached the database (no request in the API log; cause **unconfirmed**); repeated: one entry, story at position 1, `collection.item_added` audit. **Passed** |
| 2026-12-03 | 5 (part E), action 2 | Poem `live-m4-poem` (poem, ne, one paragraph "placeholder poem line", draft) created and added at position 2; `work.created` and `collection.item_added` audit entries. **Passed** |
| 2026-12-03 | 5 (part E), action 3 | Series published once (`collection.status` draft → published); both series pages list only the story; the poem's page is not found. **Passed** (Claude's checks used cache-bypassing requests, see OI-31; the owner's own visitor checks agreed) |
| 2026-12-03 | 5 (part E), action 4 | Poem published: History holds **four** publish entries (15:41:29, 15:43:05, 15:43:43, 15:48:17 UTC; one `work.status` audit entry). Database and RLS correct, but the development server kept serving the cached "not published" pages (OI-31). **Open**: restart the development server, re-check with plain requests, production regression tests in CI |
| 2026-12-04 | 5 (part E), action 4, after restarting the development server | First report of correct pages came while the old server (process 27764, 12:36:25 UTC) was still running; plain requests then still showed `/ne` and `/en` series without the poem and `/ne/works/live-m4-poem` not found (`/en` poem page correct: never cached before publication). After the restart (process 23360, 00:56:21 UTC), plain requests (no session, no cache headers): both series pages list the story, then the poem; both poem pages show its title and "placeholder poem line". Database unchanged: poem published version 2 = draft, the **four** publish entries (15:41:29, 15:43:05, 15:43:43, 15:48:17 UTC) kept; series published, story at 1, poem at 2; story version 48; no record changed since 15:48:18 UTC. Production cache tests: Admin auth run 47144743237 (7 new, 62 passed). **Passed** (OI-31 root cause unconfirmed) |
| 2026-12-04 | 5 (part E), action 5 (move the poem ↑ in the series) | Owner: both series pages first showed story, poem (cached by normal reloads); ends dimmed; Enter moved the poem to position 1 with focus on its ↓; controls stable; one message; after normal reloads `/ne` and `/en` show poem, story. Read-only: positions poem 1, story 2 (no gaps or duplicates); series published; poem version 2 and story version 48 published and unchanged; no other record changed (moves are not audited, OI-30, so the number of moves is not established). Plain requests on server process 23360: poem, then story, in both languages (OI-29 collections and OI-31 cache update confirmed). **Passed** |
| 2026-12-04 | 5 (part F), checkpoint 6A (poem to Trash) | Owner: 10 checks matched (pages cached by normal reloads first; confirmation asked; Trash lists the poem with Restore and the permanent-deletion field: 0 chapters, 5 saved versions, 0 comments, 1 collection entry). Read-only: moved to Trash 01:10:00 UTC, status draft, published version 2 and its text kept (= draft), all 5 History entries kept (autosave + 4 publish); series entry kept at position 1 (story 2) but hidden; series and story version 48 unchanged; audit `work.status` published → draft (version 2) and `work.deleted` (the Trash marker) at the same moment; nothing else changed. Plain requests on server process 23360: both poem pages not found with no poem title, text or link; both series pages list only the story. **Passed** |
| 2026-12-04 | 5 (part F), checkpoint 6B (restore as draft) | Owner: 9 checks matched (restored, out of Trash, listed under Works as Draft (not public), content kept; both poem pages not found; both series pages list only the story); a restore message was not noted. Read-only: restored 01:14:03 UTC, not in Trash, status draft, draft version 2 and published snapshot version 2 kept and identical but not public; all 5 History entries kept; series entry kept (poem 1, story 2), series published; story version 48 and both chapters unchanged; audit `work.restored`; nothing else changed. Plain requests on server process 23360: both poem pages not found with no poem title, text or link; both series pages list only the story. **Passed**: action 6 complete |
| 2026-12-04 | 5 (part F), checkpoint 7A (poem back to Trash) | Owner: 10 checks matched (confirmation asked, wording not noted; Trash row: 0 chapters, 5 saved versions, 0 comments, 1 collection entry; deletion field empty; both poem pages not found; both series pages list only the story). Read-only: moved to Trash 01:19:04 UTC, status draft, draft and published snapshot version 2 kept and identical; all 5 History entries kept; series entry kept (poem 1, story 2); series, story version 48 and both chapters unchanged; exactly one new audit entry (`work.deleted`); nothing else changed. Trash also holds one **existing, non-placeholder work**, moved there 2026-12-03 02:35 UTC (before this live check) and unchanged since: it is not part of the check and must not be touched (Claude's guide for step 4 wrongly expected one Trash item). Plain requests on server process 23360: both poem pages not found, no poem title, text or link; both series pages list only the story. **Passed** |
| 2026-12-04 | 5 (part F), checkpoint 7B (deletion safeguards, nothing deleted) | Owner: 7 checks matched in the `live-m4-poem` row (button disabled when empty and for `live-m4-poe`, `LIVE-M4-POEM`, `live-m4-story`; enabled for `live-m4-poem`; final question appeared, wording not noted; Cancel deleted nothing; poem and the other Trash item still listed). Read-only: both trashed works exist; poem draft and published snapshot version 2 identical, 5 History entries, series entry kept (poem 1, story 2); the existing non-placeholder Trash item unchanged since 2026-12-03 02:35 UTC (content not read); series, story version 48 and both chapters unchanged; no audit entry and no record change since 7A. Server-side refusal of wrong text is covered by `supabase/tests/070_publishing_workflow.test.sql`. **Passed** |
| 2026-12-04 | 5 (part F), checkpoint 7C (permanent deletion of `live-m4-poem`, by the owner) | Owner: 12 checks matched (only the approved poem, id `a3bded50-…ee34`, deleted after typing its address and confirming; gone from Trash and Works; the other Trash item and the story remain; both poem pages not found; both series pages list only the story); the deletion message was not noted. Read-only: no poem row, draft, History entries (5), series entry, chapters, comments, reactions or engagement left; new audit entries at 01:32:42 UTC `work.purged` (address `live-m4-poem`) and `collection.item_removed`; the poem's earlier audit entries (created, two status changes, two Trash moves, restore) and all 58 earlier entries kept; **9** works remain; the existing non-placeholder Trash item unchanged since 2026-12-03 02:35 UTC (content not read); series published, story version 48 and both chapters unchanged; no other record changed. Plain requests on server process 23360: both poem pages not found, no title, text or link; both series pages list only the story; the story page loads. The story keeps stored position 2 (positions are not renumbered after a permanent deletion): not a defect, since readers and the admin number entries by order (1.), adding takes the highest position + 1, and moves go to the nearest neighbour (pgTAP `070_publishing_workflow`: moving across the gap a deleted work left). **Passed: action 7 and step 5 complete** |
| 2026-12-04 | 6 (part G), action 1: export of `live-m4-story` (automation-first; owner clicked Export only) | `live-m4-story-20261204.zip` (7,917 bytes, owner's Downloads, inspected in place by Python `zipfile`, not extracted, not copied). Valid archive (CRC test clean), 14 entries, all paths relative and safe, UTF-8 names, no extra files: `README.txt`, `manifest.json`, `draft/` and `published/` (`work.json`, `work.txt`), `chapters/001-live-chapter-one/` and `chapters/002-live-chapter-two/` (draft and published `.json`/`.txt`, in position order). Manifest: format `literary-website-export/1`, work id/slug/kind/lang/status/first-published time, draft and published version 48, both chapters (published, not in Trash) and the 12 files, all matching the database. All six `.json` documents equal the stored documents byte for byte (MD5 of Postgres' own serialisation). `published/work.txt`: Nepali text, four-space indent, one tab, blank line, `॥` and `—` exact; NFC, no BOM, no CR, no curly quotes; the chapter files hold their placeholder lines. Draft = published at version 48, so no draft-only text existed to leak (limitation, see below). README accurate and readable. No credentials, keys, e-mail addresses or other works' addresses. No database change between 01:37:45 and 01:42:14 UTC. **Passed** |
| 2026-12-04 | 6 (part H), action 2: privacy (automated, no session) | Plain requests to `/admin/works/<story id>/preview`, `/export`, the editor, `/admin/trash` and `/admin`: each `303` to `/admin/login`, `no-store`, 12-byte body, no title, text or ZIP; following the redirect ends on the sign-in page. Same with a forged auth cookie. `/ne/admin/...`, `/en/admin/...`: not found (only the requested address echoed); `/%61dmin/...` and a trailing slash redirect to those, never to content. No database change. **Passed: step 6 complete** |
| 2026-12-04 | Export regression test (owner-approved after step 6) | `e2e-auth/export-draft.spec.ts`: a fabricated published work and a published chapter, each with a later draft-only marker; the real export route builds the ZIP; markers only in `draft/` files, never in `published/`, README or manifest; `published/` JSON equals the stored published snapshot and `draft/` the stored draft (Postgres jsonb comparison, work and chapter); published verse (Nepali, indent, tab, blank line) byte for byte; manifest draft version > published version; no source record, History or audit change from exporting. No defect found; no application code changed. CI at `76e33bf`: Admin auth run 47246303922 (63 passed, including the new test; 0 failed, 0 skipped); Repository guard 47246303933 passed; CI run 47246303912: attempt 1 **cancelled** by the 30-minute job limit while installing browser packages from a very slow Ubuntu mirror (no test had run), attempt 2 reported success but GitHub's step records and log were incomplete, attempt 3 complete and green (170 unit tests in attempt 1's unit job; E2E 206 passed, 2 skipped, the usual two). **Passed** |
| 2026-12-04 | Final read-only verification of steps 1–6 | `live-m4-story`: published version 48 = draft, one Verse block, NFC, indent, tab and blank line intact (MD5 `f12f6bb7…` unchanged since the export check); chapters one and two published at positions 1 and 2, published = draft; `live-m4-series` published, listing the story only; `live-m4-poem` permanently deleted; `testzip` unchanged since step 2; the one non-placeholder Trash item unchanged since 2026-12-03 02:35 UTC (content not read); 9 works; no record, History or audit change between 01:37:45 and 02:29:21 UTC. Plain requests (server process 23360): `/ne` and `/en` story pages show the verse with its indent; chapter pages and series pages load; the poem address is not found. **M4 live check complete** |
