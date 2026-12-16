# Phase 7 P7-4: home, catalogues, Collections & Series, search and favourites (report)

Date: 2026-12-16; updated 2026-12-17 for the owner's final acceptance preparation (the
Recently published page, the migration 17 security review, the backup and storage check, and
the Firefox record).
- **Branch:** `design/p7-4-pages`, draft PR #17, stacked on #16 (P7-3, accepted). Not merged.
- **Authorisation:** P7-4, granted by the owner on 2026-12-16 with the P7-3 acceptance. P7-5
  waits for its own authorisation.
- **Unchanged:** no new dependency, no paid service, no deployment. No literary content or artwork
  changed. One migration file is prepared (migration 17, D3). **It is not applied to any hosted
  project** (section 4).

## 1. Pages and features

| Page | What it does now |
|---|---|
| **Home** | Compact masthead (temporary name and tagline, accent rule). **Recently published**: the four newest listed works of any form as tiles with cover art or a typographic cover, form, title, reading time and a day-month-year date. On phones it is a swipe row with the next card partly visible and previous/next buttons (hidden when the row does not scroll; reduced motion respected); no page overflow. **The author's favourites** (D3): up to three works in the author's order, scarlet accent, shown only when the author has chosen some (no substitution). **Browse by form**: feather, book-open, pen-line and panels icons with both languages. **Collections & Series**: cards in their cover tones, linking to the new index. The old bookshelf is gone. Option C footer |
| **Poetry, Stories, Writings, Manga** | Icon, heading and the other language's name; introduction; accent rule. **One latest-published feature** (art on the start or end side, none for poetry; manga portrait). Poetry's feature shows the opening as authored (up to four lines, white space and line breaks kept). Then the form's listing: numbered index rows (poetry), books (stories), entries with a two-line opening (writings), an artwork-led cover grid (manga, two columns on phones; one or two covers never fill the phone width). Then the form's collections. Empty forms say so and offer the other forms. No reactions or comments on cards |
| **Recently published** (`/latest`, added 2026-12-17) | The home page's "View all" leads here (it led to search). Every listed work across the forms, newest first, as the shared tiles with real covers or typographic covers. A filter row (All, Poetry, Stories, Writings, Manga: links with `?show=`, allow-listed; unknown values read as All). Empty states for nothing published and for an empty form (with "Show all works"). Two columns on phones, three from 768 px, four from 1024 px. In the sitemap (both languages, hreflang); filtered views point their canonical address to the page. Search stays a separate page |
| **Collections & Series** (`/collections`, D9) | New, in both languages. Grouped by form; groups and collections without a listed work are hidden; kind indicator, two-line description, work count; each card links to its detail page. In the sitemap (both languages, hreflang), the home page and the footer |
| **Search** (D10) | "Find something to read." heading; field with icon, clear link and Search button; **Show** chips (All, Poetry, Stories, Writings, Manga, Collections) and **language** chips (Any, Nepali, English); search tips. Without a query: recently published works (filtered) and browse by form. With one: a plain count, a filter summary, readable result rows, and a friendly no-results state. Relevance order kept |
| **Author Studio** | Dashboard panel **Home favourites**: add a published work, move it up or down, remove it; at most three |

**Card details:**
- **Dates:** day-month-year in both languages ("16 Dec 2026", "१६ डिसेम्बर २०२६"). The ICU
  year-first Nepali order is gone.
- **Separators:** a separator appears only between two parts that exist (the stray "·" is gone).
- **Protected works:** only their catalogue fields and the lock. No artwork, no reading time,
  no opening text, on every card and in search (C7).

### 1.1 Decisions made during implementation (accepted by the owner, 2026-12-17)

- **D10, two parameters instead of three.** The proposal named `form`, `lang` and `type` but
  showed two controls. The page has the two chip rows of the specimen, so it uses two validated
  parameters: `show` (all, poetry, stories, writings, manga, collections) and `lang` (all, ne,
  en). Unknown values read as "all". Only non-default values appear in the address.
- **Empty collections are not browsed.** A published collection with no listed work was filed
  under Poetry ("0 works"). Home, the index and the form pages now list a collection only when at
  least one of its works is listed. It stays reachable by its address and by search (FR-22
  unchanged).
- **Real cover images without a migration.** Cards reuse the existing per-work media lookup
  (`work_served_media`, migrations 12 and 14) through the cached `getWorkMedia` and the
  RLS-checked `/media/[id]` route (section 3).
- **Recently published (2026-12-17):**
  - its filter uses the same `show` parameter as search, without Collections;
  - it lists every listed work on one page (the catalogue read is capped at 500, as everywhere
    else). Paging can follow if the catalogue grows; covers load lazily;
  - the icon is the existing outline list icon. No new artwork.

## 2. Verification

### 2.1 Runs

Final runs on 234b5d0, the head of the branch:

| Workflow | Run | Result |
|---|---|---|
| CI | 49797045790 | ✅ Unit: 704 passed (66 files); 80 % line target met in the requirement scope (85.6 %). End-to-end and accessibility: 313 passed (289 at P7-3), 51 skipped (unchanged documented skips) |
| Database | 49797045615 | ✅ pgTAP: 17 files, 974 tests (pgTAP 170 new); lint; generated types identical to the committed file |
| Admin auth, Chromium and WebKit | 49797045582 | ✅ 179 passed, 8 skipped. Includes the favourites panel, the site pages, search, publishing and the reader journeys |
| Admin auth, Firefox | 49797045582 | ❌ **Firefox finding 7**, at a new point (section 6.1). 18 passed, 1 failed, 3 skipped. Not skipped, not reported as passed |
| Design review (full scope) | 49797029876 | ✅ 157 passed. Artifact `design-review`, kept 14 days |

**Final runs on 3dc40d4** (2026-12-17, with the Recently published page, the cover tests and the
retention commit):

| Workflow | Run | Result |
|---|---|---|
| CI | 49807741774 | ✅ Typecheck, lint, format and unit tests; end-to-end and accessibility: 341 passed (313 before; the additions are the new page's axe, overflow and site checks), 51 skipped (the same documented skips) |
| Database | 49807741844 | ✅ 17 files, 974 tests; types identical |
| Admin auth, Chromium and WebKit | 49807741907 | ✅ 181 passed (179 before, plus the Recently published test and the card-cover access test), 8 skipped |
| Admin auth, Firefox | 49807741907 | ❌ **Firefox finding 7**, at `reader-account.spec.ts:87` again (18 passed, 1 failed, 3 skipped). Not skipped, not reported as passed (section 6.1) |
| Design review (full scope) | 49807727036 | ✅ 159 passed. Specimens 0 findings, coverage 92 of 92; baseline unchanged (the same 2 known axe and 6 known overflow states). The new `latest` and `latest-filtered` states: 8 of 8 captured with status 200, no axe finding and no overflow at 390, 820, 1440 or 3440 px. Home JS 157 KB, fonts 198 KB, LCP 868–896 ms, CLS ≤ 0.009 |

**Design-review screenshots:**
- They were uploaded: the headroom step counted 175 MB in use plus 109 MB new, 286 MB in total,
  under the 300 MB limit.
- The artifact (`design-review`, 83 MB) expires on 2026-12-18. I saved it in the evidence folder
  as `P7-4 acceptance candidate 3dc40d4.zip`, before acceptance, so it cannot expire before your
  decision:
  - SHA-256 `953e639d23911f74de5052ad84749cfd72c34b410b70a854602d4df73044de1d`, equal to
    GitHub's digest;
  - the archive tests without error and holds 1016 images.
- **Comparison:** the shared tiles, a 2/3/4-column grid, the chip row and the compact heading
  with the list icon, in both languages and themes. The filtered manga view at 390 px shows one
  bounded tile. The locked tile shows "Protected" and no reading time.
- **Two subjective notes for P7-7 polish:** both are existing tile behaviour and not new.
  - on phones, a wrapped meta line can begin with its "·" separator;
  - long single-token placeholder titles are clipped inside their decorative typographic cover;
    the full title is shown below it.

**Earlier runs on this branch** (all superseded; nothing was skipped or retried to hide a result):
- **938c53f** (pages without favourites): the design review passed.
- **cd78c99:** four of my new end-to-end checks were wrong:
  - the favourite titles stream in after load;
  - the kicker is upper-cased by CSS;
  - the sitemap lists English as an alternate;
  - the protected-favourite test met leftover favourites.

  The app behaved correctly in each case; the fixes are in 8ac6de7.
- **8ac6de7:** stopped at the build, because of a TypeScript error in one test file. Fixed in
  efa2008.
- **efa2008:** one wrong expectation (a poetry filter may list poetry collections; fixed in
  234b5d0). One intermittent axe `target-size` finding on the Author Studio editor, in the
  design review (section 6.3).
- **8e45bda (documents only):** Admin auth, Chromium failed at `editor.spec.ts:100` on that
  same `target-size` finding: the stored-text checks before it passed, and one later test did
  not run. **The fix is in section 6.3.**

### 2.2 Design review and specimen comparison

**Totals (run 49797029876):**

| Group | Result |
|---|---|
| P7-1 specimens | 0 axe findings, 0 overflow, coverage complete (92 of 92) |
| P7-0 baseline | 2 states with axe findings and 6 with overflow, all known and assigned: the fabricated manga chapter in dark mode (test artwork, no fix), and the Author Studio pages at 320–390 px (P7-7). Down from 10 and 6 at P7-3: the bookshelf's label findings are gone with the bookshelf |
| New P7-4 pages | Axe-clean, with no overflow, in both languages and themes and at every captured width: home, poetry, stories, writings, manga, Collections & Series, search (empty, results, filtered, no results) |

**Screenshots compared with the specimens** (artifact `baseline/`):
- **`home-final/en-light-1440`, `ne-light-1440`:**
  - masthead;
  - four recent tiles with typographic covers;
  - the favourites panel with the scarlet rule and two works chosen through the Author Studio
    panel;
  - a protected tile with the lock and no reading time;
  - browse by form in a four-column row;
  - collection bars in their tones;
  - Option C footer with the Collections link.
- **`home-final/ne-dark-390`:** swipe row with the next card partly visible and the two arrow
  buttons; Nepali day-month-year dates; the form list in two columns.
- **`poetry/en-light-1440`:** heading with the other language's name; the latest-poem feature
  with its scarlet rule; numbered index rows; the form's collections.
- **`manga-catalogue/ne-light-390`:** one cover at book width, not the full phone width.
- **`collections-index/ne-light-1440`:** groups by form with icons; descriptions in two lines.
- **`search-start/en-light-1440`:** the specimen's heading, field, chip rows, tips, recent works
  and browse.

**Found and fixed during the comparison:**
- empty collections filed under Poetry (section 1.1);
- the compact form list's arrow touching "Writings" in the reading column.

**Subjective notes for P7-7 polish (not defects):**
- with placeholder data, the poetry feature box is wide for a one-line opening;
- titles that are long single tokens wrap at hyphens in typographic covers.

### 2.3 Accessibility

- **axe (WCAG 2.0, 2.1 and 2.2 A/AA):** clean on every new page and state, and on the
  favourites panel.
- **Reading order:** each page has one `h1`; section headings are `h2`; card titles are `h3`.
- **Language:** titles and openings carry their work's `lang`; the other-language names are
  marked.
- **Controls:**
  - the row's previous and next buttons have spoken names, are disabled at the ends, and
    appear only when the row scrolls;
  - the search chips are links with `aria-current`;
  - the result count is a polite status;
  - the field has a label (visually hidden) and a description from the tips.
- **Targets:** the header keeps its 44 px targets; the search chips are 36 px high, above the
  24 px minimum (WCAG 2.5.8, checked by axe); the browse cells are full-width links.
- **Favourites panel:** the existing accessible reorder list (focus follows the moved item, one
  live message).

### 2.4 Performance

Lab measurements from the design review (mobile 412 px, Slow 4G, 4× CPU):

| Measure | Result |
|---|---|
| JavaScript | Home 157 KB (155 at P7-3; the row buttons are the only new client code); catalogues and search 157 KB; reading pages 159–160 KB. Limit 160 KB |
| Fonts | 198 KB in 3 files; Nepali poem 226 KB. Limits 205 / 230 KB. No new font |
| LCP | 844–916 ms on the measured pages |
| CLS | Home 0.008–0.009, poetry 0.001, others 0. Well under 0.1 |
| TBT | 126–166 ms |

**Caching:** cover lookups are cached per work and expired by the existing tags. Favourites
expire the catalogue tag. Search filters read the same cached index, with no new request.

### 2.5 Tests added or changed

None was weakened.

- **Unit (Vitest):**
  - dates;
  - page cards: Nepali date order, verse opening limited to four lines with indentation kept,
    protected feature, srcset, fallback covers, image-only "Illustrated", index numbers in
    Nepali digits, collection bar;
  - catalogue: favourites only when ranked, in rank order, at most three; collection
    descriptions; browsable collections;
  - search filters: allow-list parsing, filtering before scoring, collections and language,
    the address builder;
  - favourites actions: authorisation, limit, duplicates, malformed ids, move and remove, and
    which database messages may reach the page.
- **pgTAP 170:** listed in section 4.
- **End-to-end (`e2e-auth`):**
  - `favourites.spec.ts`: no section when none is chosen; add three; the fourth is impossible;
    keyboard move; remove; the home page follows in order; eight audit rows; Trash clears the
    rank; axe on the panel; nothing left behind;
  - `site-pages.spec.ts`: no sideways scroll on ten pages at seven widths (320 to 1920 px); home
    tiles with art or a typographic cover; one feature per form; verse keeps `pre-wrap`; Nepali
    dates never year-first; a protected favourite (created by the test) without art, reading
    time or text on the home page, the poetry page and in search, with or without filters; the
    collections index, footer link and sitemap; search filters, unknown values and axe.
- **Changed to the new pages (not weakened):**
  - `publishing.spec.ts` finds the published story among the home tiles;
  - `search.spec.ts` expects the new heading and still checks the page title;
  - `foundation.spec.ts` no longer checks the removed poetry typesetting specimen; verse
    fidelity stays covered where readers meet verse (`verse-paste.spec.ts`, `site-pages.spec.ts`);
  - the overflow and axe lists gain `/ne/collections` and `/en/collections`.

## 3. Real cover images: assessment and security evidence

**What was needed:**
- **The goal:** a card shows the work's cover from data the server is already allowed to read.
- **Existing support:** the per-work lookup `public.work_served_media` (an invoker wrapper over
  a private definer function) returns only the derived WebP variants of a listed work's cover.
- **What it never returns:** the original, a storage path, a file name or a signed URL.
- **The image route:** `/media/[id]` checks RLS on every request and answers
  `private, no-cache`.
- **Result:** no migration was needed.

**How cards use it (`src/features/catalogue/covers.ts`, server-only):**
- **Lookups:** only for the works a page shows (the home page's four tiles, or a catalogue's
  feature or listing). Each lookup goes through the existing cached `getWorkMedia`, tagged with
  the work's id.
- **Invalidation:** publish, unpublish, Trash and cover changes already expire that tag.
- **Protected and placeholder works:** never looked up. Their cards always use a typographic
  cover.
- **Image markup:** `src` is the smallest copy at least 640 px wide; `srcset` lists the copies
  with their widths; `sizes` fits the layout. Alternative text stays empty on cards (decorative:
  the title is the link).
- **Failures:** any lookup error gives the typographic cover; the page never fails.

**Evidence:**
- pgTAP 100 and 120 (unchanged, passing): the lookup refuses drafts, scheduled works, Trash and
  protected works, and returns no original.
- `site-pages.spec.ts`: a protected favourite shows no `img`; on Recently published, every
  locked tile has no `img` and no reading time, and no protected text is in the page.
- **Added 2026-12-17:**
  - `covers.test.ts` (unit): a card uses only the served copies, as `/media/<id>` addresses. A
    protected work's cover is never looked up at all. Without a cover, or on any failure, the
    card falls back to the typographic cover.
  - `media.spec.ts`, "cards show the cover through the media route only…" (end to end, with a
    fabricated cover):
    - the work's tile on Recently published (all forms, and its own form) shows one image;
      `src` and every `srcset` entry are served copies, and the image loads;
    - the original's id is in no page, and `/media/<original>` is refused (404);
    - after **unpublishing**, the tile is gone at once and **every copy it showed is
      refused** (404);
    - after publishing again, the tile and its cover return.
  - The existing media tests still cover revocation by unpublishing on the work page and the
    PDF route, and no original ever served to visitors.

## 4. Migration 17 (D3 favourites): proposal and security evidence

**File:** `supabase/migrations/20261216120000_home_favourites.sql`, with
`supabase/tests/170_home_favourites.test.sql`.

**What it adds:**

| Part | Detail |
|---|---|
| Write path | `public.set_featured_works(uuid[])`, an invoker wrapper over a private definer function. It replaces the selection with the given ordered list (empty to clear) and returns the count |
| Checks, before any change | Administrator with MFA (aal2); a one-dimensional list; at most three; no null; no duplicate; every work listed (published, released, not in Trash). Protected works are allowed (Q4) |
| Concurrency | A transaction-level advisory lock serialises calls; the rows involved are locked in id order; a deferred exclusion constraint `works_featured_rank_distinct` keeps ranks unique |
| Audit | `featured_rank` joins the `work.settings_changed` trigger: one row per changed work, values only |
| Clean-up | A `before update of status, deleted_at` trigger clears the rank when a work is unpublished or moved to Trash, in the same update |

**What it does not change:**
- no table, no column and no grant for `anon` or readers;
- the direct column update stays revoked (M6-4);
- the catalogue function is unchanged (it already returned `featured_rank` to everyone, for
  listed works only).

**Existing data:** a read-only count on the dev project found no ranked work,
so the new constraint cannot fail there. No existing row changes. Re-checked read-only on
2026-12-17: no ranked work and no duplicate rank; none of the new names exists yet; the five
helpers it calls are present; `featured_rank` is `smallint`; `authenticated` cannot update the
column; the last applied migration is 16.

**pgTAP 170:**

| Kind | Cases |
|---|---|
| Positive | Set three (one protected) in order; the catalogue returns that order; reorder; replace and shorten; one; clear with an empty list |
| Refused callers | `anon`, a reader, and the administrator without MFA (aal1): each refused (42501), nothing set |
| Refused input | Four; a duplicate; a null; a missing list; a nested list; a draft; a scheduled work; a work in Trash; a work not yet released; an unknown id together with a valid one: each refused (22023), ranks unchanged |
| Other checks | Direct update refused; audit rows exact (values only, the administrator as actor); `unpublish_work` and `trash_work` clear the rank; the catalogue then lists no favourite; a duplicate rank fails at commit (23P01); the schema guards pass (no new `anon` function, definer pinned) |

CI database run 49782134207: 17 files, 974 tests, all passing. The generated types are
identical to the committed `database.types.ts`.

### 4.1 Security review (2026-12-17)

**File:** SHA-256 `bbb7f23b2e8e65459c063c6f103849fdc864fb612505813f2dc5bbb1ebc399ca`.
Unchanged since commit cd78c99, and tested in CI at that content.

| Requirement | Verdict | Where it is enforced, and the evidence |
|---|---|---|
| Administrator with MFA | **Met** | `private.require_admin_aal2()` runs first, both in the invoker wrapper and again in the definer function. pgTAP: `anon`, a reader with aal2, and the administrator at aal1 are each refused (42501); nothing is set |
| At most three | **Met** | Checked before any lock or change ("At most three favourites.", 22023). pgTAP: four refused, ranks unchanged |
| Atomic, concurrency-safe ordering | **Met by construction** | One function call is one transaction. A transaction advisory lock serialises calls; the chosen and current rows are locked `for update` in id order (no deadlock between calls); ranks are written by ordinality. A deferred exclusion constraint makes two equal ranks impossible at commit. pgTAP: the reorder moves ranks between works in one statement; a forced duplicate fails (23P01). Not tested with two simultaneous sessions (pgTAP runs in one); the lock and the constraint are the guarantee |
| Clearing with an empty array | **Met** | `'{}'` passes every check and clears all ranks. pgTAP: returns 0, none left |
| Invalid input changes nothing | **Met** | All checks raise before the first `update`, and an exception rolls back the whole call. pgTAP: ten refusals (four, duplicate, null, missing list, nested list, draft, scheduled, Trash, not yet released, unknown with a valid one), then `set_eq`: no rank changed |
| Direct column update stays prohibited | **Met** | The migration grants no column privilege. pgTAP: `authenticated` and `anon` have no `update` on `featured_rank`; a direct update as the aal2 administrator is refused (42501). Confirmed read-only on the dev project |
| Audit logging | **Met, one gap noted** | `featured_rank` joins the `work.settings_changed` trigger: one row per changed work, old and new values only, the administrator as actor (pgTAP checks the rows exactly; the end-to-end panel test counts 8). Gap: a rank cleared by unpublishing or Trash is not a separate audit row (a BEFORE trigger's change does not fire the column's AFTER trigger); the unpublish or Trash itself is audited |
| Removal on unpublication and Trash | **Met** | `works_featured_rank_clear` (before update of status, deleted_at) nulls the rank in the same row update, whatever path makes the change. pgTAP: `unpublish_work` and `trash_work` clear it; the catalogue then lists no favourite. End to end: Trash through SQL clears it |
| Cache invalidation | **Met** | The favourites actions call `updateTag(catalogue)` and `refresh()` after a successful change. Unpublish and Trash already expire the catalogue and the work's tags. End to end: the home page follows add, reorder and remove |
| Compatibility with existing data | **Met** | Read-only on 2026-12-17: no ranked work, no clash of names, helpers present. Forward-only; recovery steps are in the file's header |
| Function privileges and schema guards | **Met** | `revoke all … from public, anon, authenticated`, then `execute` to `authenticated` and `service_role` only. The public function is SECURITY INVOKER; the definer is in `private` with `search_path = ''`. pgTAP 010 (schema guards): the only definer in `public` is still the auth hook, and `set_featured_works` is not on the `anon` allow-list; pgTAP 170: `anon` cannot execute either function |

**Other observations (no change needed):**
- `private.set_featured_works_apply` is executable by `authenticated`, but `private` is not
  exposed through the API, and it checks aal2 itself.
- Error messages name the rule only, never a work or an id.
- A protected work may be a favourite (Q4); readers see only its catalogue fields
  (`site-pages.spec.ts`).

**Database test evidence:**
- CI Database 49782134207 (cd78c99, the migration's commit) and every later Database run on
  this branch: 17 files, 974 tests, all passing; the generated types are identical to the
  committed file.
- Database 49807741844 on 3dc40d4: the same, passing.

**Until migration 17 is applied:**
- the home page shows no favourites section (every rank is null);
- the panel lists the published works, but saving is refused with the generic "could not be
  made" message, because the function does not exist;
- no other page changes.

**Requirements before the hosted migration (owner only):**
1. Review the SQL above.
2. Take a pre-migration Backup with originals, and verify it. Backup 49803667549 may serve,
   if nothing changes before you apply (section 4.2).
3. Apply migration 17.
4. Run a read-only verification. Claude can do it on request with the read-only MCP:
   - the function, constraint and triggers exist;
   - `anon` cannot execute the function;
   - every rank is still null.
5. Take a post-migration Backup.
6. Optionally, a live check of the panel: choose a placeholder work, see it on the home page,
   then remove it.

### 4.2 Backup and storage (verified read-only, 2026-12-17)

**Backup run 49803667549:**
- Workflow `Backup` on `develop`, started by hand 2026-12-16 13:06 UTC, succeeded.
- **Database:** 4 files, sealed and checked; artifact 175,324 bytes, kept until 2027-01-15.
- **Originals:** 51 media records (11 originals, 40 derived), "all present and matching";
  52 files sealed; artifact 422,702 bytes, kept until 2026-12-31.
- The storage guard read 321 MB in use against the 400 MB cap.
- Only names, sizes, digests and summary lines were read; no backup content was opened or
  downloaded.

**Has anything changed since?** Read-only, nothing has changed on the dev project since the
Backup was taken (13:06:47 UTC). The newest change in every content and account table
(works, drafts, sections, collections, media, storage objects, audit log, profiles, accounts)
is from 2026-12-14. No comments or reactions are newer, and the last applied migration is 16.
**Backup 49803667549 can serve as the pre-migration Backup**, provided nothing is published,
uploaded or edited before you apply migration 17. Otherwise a new one is needed.

**The refused backup and the storage:**
- Run 49762036924 (2026-12-16 09:16 UTC) failed because of the storage cap.
- **Backups kept:** 51 unexpired backup artifacts (33 database, 18 originals): the 49 you kept,
  plus the two made by run 49803667549.
- **Evidence saved** in `C:\Users\deepa\Projects\Phase 7 design evidence` (outside the
  repository; not moved or changed): the three accepted sets (ae2a67b, f6f20f7, f67f0cc), and
  now `P7-4 review 234b5d0.zip`:
  - SHA-256 `b4bbc942e5c38ef19e1146f40acec4d9278c34ebbad5f31cde20579546c7915c`, equal to
    GitHub's digest;
  - the archive tests without error;
  - all 984 images in it decode.
- **Deleted after that check, exactly two artifacts:** 17003470264 (234b5d0, now saved) and
  16998790869 (efa2008, superseded). Both now answer 404; nothing else was deleted.
- **Storage now:** about 174 MB of unexpired artifacts.
- **Retention commit e8f3dc9** (`ci/artifact-retention`), reviewed and added to this branch as
  a fast-forward:
  - screenshots are kept 2 days, and only uploaded while all artifacts stay under 300 MB;
  - the findings (`summary.md`, `report.jsonl`) are always uploaded, for 14 days;
  - the end-to-end report on failure follows the same rule;
  - the headroom script never fails a job or changes a test result, and if storage cannot be
    read it skips the upload with a warning;
  - the workflows gain only `actions: read`;
  - no workflow downloads these artifacts;
  - the 400 MB backup cap is unchanged.

**Local packages:**
- The dev server is stopped (its five processes), and `npm ci` completed.
- `package-lock.json` is unchanged (same checksum before and after), and `sharp` loads
  (0.35.6, libvips 8.18.8).
- `.next/dev` was left as it is. Its stale route types name the dev-only specimen route, so
  local `npm run typecheck` reports two errors there only; CI builds from a clean checkout.

## 5. Changed files and commits

**Commits on `design/p7-4-pages`:**

| Commit | Change |
|---|---|
| 938c53f | Pages, search and filters |
| cd78c99 | Migration 17, the favourites panel, the new tests |
| 7f89560 | Browse only collections with a listed work |
| 0bc7683 | Compact form list gap |
| 8ac6de7, efa2008, 234b5d0 | Test corrections |
| 146ef9a | Report and status |
| e8f3dc9 | CI retention (your commit from `ci/artifact-retention`, reviewed, fast-forward) |
| 105b160 | Recently published page, cover tests |
| 3dc40d4 | Finding 7 record |
| (this update) | Report, plan and status |

**Files (65 changed):**

| Area | Files |
|---|---|
| Pages | `src/app/[locale]/{page,search/page,collections/page,latest/page}.tsx`, `src/app/sitemap.ts` |
| Features | `src/features/home/HomeCatalogue.tsx`; `src/features/catalogue/{FormPage,CollectionsIndex,CatalogueNotice,LatestPage}.tsx` and `{catalogue,covers,queries,latest}.ts`; `src/features/search/{SearchPage.tsx,filters.ts,results.ts}` |
| Components | `src/components/literary/{BookCard,BrowseForms,CollectionBar,Emph,EntryCard,FeatureWork,IndexRow,RowControls,SectionHead}.tsx` (new); `PublicationMeta.tsx` and `CardArtwork.tsx` (changed); `src/components/layout/SiteFooter.tsx` |
| Removed | `CollectionShelf`, `FormLabel`, `MangaCard`, `PanelArt`, `PublicationCard`, `PublicationIndex`, `SectionHeading`, `VerseSpecimen`, `FormDoorways` |
| Author Studio | `src/app/admin/page.tsx`; `src/features/publishing/{FavouritesPanel.tsx,actions.ts,forms.tsx,queries.ts,audit-labels.ts}` |
| Database | `supabase/migrations/20261216120000_home_favourites.sql`, `supabase/tests/170_home_favourites.test.sql`, `src/lib/supabase/database.types.ts` |
| Shared code | `src/lib/i18n/dates.ts`, `src/lib/content/types.ts` |
| Styles | `src/styles/pages.css` (new), `globals.css` |
| Messages | `messages/{en,ne}.json`, `docs/i18n/ne-ui-review.md` |
| Tests | unit tests next to the code (new: `latest.test.ts`, `covers.test.ts`); `e2e-auth/{favourites,site-pages}.spec.ts` (new); `e2e-auth/{publishing,search,media,zz-design-review}.spec.ts`; `e2e/{foundation,accessibility}.spec.ts`; `tests/unit/messages.test.ts` |
| CI | `.github/workflows/{ci,design-review}.yml`, `scripts/ci/artifact-headroom.sh`, `docs/runbooks/backup-restore.md` (e8f3dc9) |
| Documents | `docs/plans/phase-7-plan.md`, `docs/security/phase-5-review.md` (finding 7), `CLAUDE.md` |

**New Nepali strings for the wording review** (`docs/i18n/ne-ui-review.md`):
- `Home.*`, `FormPage.*`, `CollectionsIndex.*`, `Latest.*` (7 strings), `Footer.collections`;
- the new `Search.*` keys (heading, field, filters, tips, states).

## 6. Remaining defects and gates

### 6.1 Firefox finding 7 (owner decision 2026-12-17: option 1, provisional)

**Recorded under finding 7** in `docs/security/phase-5-review.md`, section 2, with the run
numbers:
- **Three runs in a row** (cd78c99, efa2008, 234b5d0): the crash came during the axe scan of the
  first account page, `/ne/account/sign-in` (`reader-account.spec.ts:87`), instead of at C2
  (`:527`) as at P7-3. The spec runs in serial mode, so **its eight later Firefox tests did not
  run** in those runs. They pass in Chromium and WebKit.
- **Fourth run, same code (146ef9a, documents only):** `:87` passed and the crash came back to
  C2 (26 passed, 1 failed, 3 skipped, as at P7-3). The crash point moves between runs of the
  same code, as finding 7's record already describes.
- **Fifth run (3dc40d4):** at `:87` again.
- **Sixth and seventh runs (929747a and 49a96db, with the editor fix):** at C2 (26 passed,
  1 failed, 3 skipped).
- **In all:** four of seven P7-4 runs crashed at `:87` and three at C2.
- **The same markers:** the password manager active on a page with password fields, "Script
  terminated by timeout", and the compositor and Juggler errors also seen at P7-3.
- **Local check:** the same Firefox build on the laptop ran axe on the shared header, footer and
  stylesheet three times without a crash.
- **Root cause: not established.** It is not claimed. Investigation is deferred to Phase 8,
  together with the manual released-Firefox check, which stays a pre-launch gate.
- **Firefox CI** stays enabled as its own job; its failures are reported as they are.

### 6.2 Other items

- The Author Studio editor's `target-size` finding is no longer carried to P7-7: it was fixed
  on 2026-12-17 (section 6.3).
- **P7-5 (reading pages):** D5 completion status.
- **P7-7:** the Author Studio pages at 320–390 px.
- **Collection detail page:** refinements belong to a later milestone (as authorised).
- **No fix:** the fabricated manga chapter's dark-mode contrast is test artwork.
- **Unchanged:** the manga sandbox finding, the documented test skips and every pre-launch gate.
- **New hosted step:** migration 17 (section 4).

### 6.3 Author Studio editor: Save could be covered by the toolbar (fixed 2026-12-17)

**Correction.** This report first called the finding seen once, in the design review only, and
carried it to P7-7. On 2026-12-17 it also failed a required check: Admin auth 49814449302
(8e45bda), Chromium, `editor.spec.ts:100`. That makes two occurrences on this branch. The owner
authorised one small fix.

**Evidence** (the run's `admin-auth-report` artifact: the axe result recorded in the trace, and
the failure screenshot):
- **The control:** the editor's **Save** button, 63 × 40 px, in the status bar.
- **The verdict:** "partially obscured". Only 63 × 10.2 px of Save was uncovered, and its clear
  space was 19.2 px (24 required).
- **The covering element:** the formatting toolbar's 19th button (Distraction-free, at least
  36 × 36 px).
- **The screenshot:** the page scrolled so that the toolbar sits in its place at the bottom of
  the window, with the status bar's buttons showing just below it.

**Cause:**
- The toolbar is `sticky top-0 z-10` and the status bar is `sticky bottom-0`, and both had the
  same containing block, which starts at the toolbar.
- When the toolbar's own position fell within the bottom ~65 px of the window, the status bar
  stuck to the window's bottom edge, at the same height as the toolbar, and the toolbar was
  drawn over it.
- This is a real, minor defect: in that scroll band a user could not click Save.

**Why it was intermittent:**
- The axe scan runs right after `page.reload()`, and Chromium restores the previous scroll
  offset.
- Where that offset leaves the toolbar depends on how the panels and the editor have laid out
  by then.
- Only offsets inside the ~65 px band fail. The scans in the other P7-4 runs and in the earlier
  Admin auth runs passed, which is consistent with them landing outside the band (their scroll
  offsets were not recorded).
- The efa2008 design-review occurrence was the same test and the same rule. Its artifact was
  deleted as superseded, so the control is not confirmed for that run.
- It is not caused by P7-4 styles: no P7-4 rule reaches the editor.

**Fix (`src/features/editor/LiteraryEditor.tsx`, 5 lines ignoring indentation):**
- Everything below the toolbar is wrapped in one `div` (`space-y-4`, as before).
- The status bar now sticks within that box only, so it can never rise above the box's top,
  which is below the toolbar. In the old band, the status bar now stays below the window until
  the writing area appears.
- No size, colour, z-index, behaviour, saving, recovery, history or content changed.

**Focused check (`editor.spec.ts`, after the unchanged axe assertion):**
- It scrolls so that the toolbar's top is 5, 20, 40 and 60 px above the window's bottom edge
  (first checking that this band exists on the page).
- At each offset, Save, wherever it is visible, must not intersect the toolbar, the point at
  the centre of Save must be Save itself, and axe `target-size` must be clean.
- Before the fix, the geometry covers Save at 20, 40 and 60 px.

**Results:**
- **Run on 929747a** (the fix and its check):
  - the editor test and its focused check passed in Chromium;
  - one other test failed: my new Recently published test (`site-pages.spec.ts:284`). It read the
    tiles once, right after the client navigation from "View all", before the list (a Suspense
    boundary) had streamed in, and got 0;
  - the page itself was correct. The test passed on 3dc40d4 by timing.
- **Correction in 49a96db:** the test now waits for the list, and for the filtered list to
  replace the previous one. No assertion was removed or relaxed.
- **Final runs on 49a96db:**

| Workflow | Run | Result |
|---|---|---|
| CI | 49833575542 | ✅ Unit: 68 files. End-to-end and accessibility: 341 passed, 51 skipped (the same documented skips) |
| Database | 49833575600 | ✅ on its second attempt. The first could not start the database container (runner Docker networking: "failed to set up container networking"), before any migration or test ran; no `supabase/` file had changed since Database passed on 929747a. Only that failed job was re-run |
| Admin auth, Chromium and WebKit | 49833575479 | ✅ 181 passed, 8 skipped, including the editor test with its focused check and the corrected Recently published test |
| Admin auth, Firefox | 49833575479 | ❌ Firefox finding 7, at C2 (`reader-account.spec.ts:527`). Not skipped, not reported as passed (section 6.1) |
| Design review | 49833552918 | ✅ 159 passed. Specimens 0 findings, coverage 92 of 92; baseline unchanged (the same 2 known axe and 6 known overflow states) |

**Screenshots not uploaded on 929747a and 49a96db:** the headroom step counted 265 and 268 MB
in use plus 109 MB new, over the 300 MB limit, and skipped them as designed. The limit was not
raised. The findings files were uploaded. The saved `P7-4 acceptance candidate 3dc40d4.zip`
holds the public pages; the editor fix does not change them.

**Residual (not fixed, by design of two sticky bars):**
- On chaptered works, panels follow the editor, so one mirror-image band exists at the very end
  of the editor: the toolbar, stuck at the top, meets the status bar in its own place.
- No layout of two sticky bars that both span the writing area can rule out both bands.
- This is noted for P7-7; on a single-text work such as a poem the editor is the last element,
  so the band cannot be reached.

## 7. Readiness for P7-5

**Ready for P7-5 (reading pages)** once you accept P7-4. One decision remains: whether to
apply migration 17 now or later (sections 4.1 and 4.2). Until it is applied, the home page
shows no favourites and the panel cannot save. Firefox is decided (section 6.1).

**P7-5 can reuse:**
- the tokens;
- `FeatureWork`'s verse opening;
- the short dates;
- the card components;
- the cover lookup.

Not started: P7-5, merging PRs #14–#17 and any deployment wait for your authorisation.
