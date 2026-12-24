# Phase 7: feature proposals D3, D5, D9 and D10 (assessment only)

Date: 2026-12-16 (revision 2, with recommended answers, security implications, migration
requirements and acceptance tests).

Status:
- **For the owner's review. Nothing here is authorised for implementation, and no migration is
  written or applied.**
- The owner confirmed D3, D5, D9 and D10 as desired features and asked for them to be assessed
  and planned. That approval covers neither a migration nor any production change.
- The owner asked to reuse the existing `featured_rank` column, the catalogue and the search
  infrastructure wherever appropriate.

## 0. Rules every proposal follows

**Security and data:**
- RLS is the boundary.
- Every new function or policy comes with positive and negative pgTAP tests and passes
  `010_schema_guards`.
- Admin writes require `is_admin()` and `aal2`, through `private.require_admin_aal2()`.
- Work settings are changed only through a controlled function, never by a direct column update
  (M6-4). The direct update stays refused and keeps its test.
- No service-role key is used in reader-reachable code.
- Protected works never expose their text.
- Every input is validated with zod. Errors are typed and never contain a stack trace.

**Reader pages:**
- Public pages stay cacheable and are invalidated with the existing tags
  (`updateTag(cacheTags.catalogue)`, as in `src/features/access/admin-actions.ts`).
- Interface strings live in `messages/{ne,en}.json` and go to the owner's Nepali wording review
  (D11).

**Process:**
- No new dependency, paid service or account.
- Migrations are written as files, reviewed, and applied **only by the owner** after a
  pre-migration Backup with originals, followed by a post-migration Backup. Types are
  regenerated from the `database.yml` artifact.
- Each feature gets its own PR and its own acceptance evidence.
- Firefox finding 7 and the manga sandbox finding stay open, and no release gate is waived.

## 1. Summary

| # | Feature | Migration | Reuses | Size | New attack surface |
|---|---|---|---|---|---|
| D3 | Home favourites, chosen and ordered by the author | **Yes**: one function, plus the audit trigger extended | `works.featured_rank`, `private.catalogue_works()`, `selectedWorks()`, `ReorderList`, the setting-function pattern | Small–medium | One admin-only RPC |
| D5 | Completed / ongoing status | **Yes**: one column, one function, the audit trigger extended, the catalogue function recreated | The setting-function pattern, the work settings panel, the catalogue | Medium | One admin-only RPC and one new public catalogue field |
| D9 | Collections & Series index | **No** | `getCatalogue().collections`, the collection card, `/collections/[slug]`, the sitemap | Small | One public page, with the same data as the home page |
| D10 | Search filters | **No** | The FR-22 index (`kind` and `lang` already in it), zod parsing, the catalogue cards | Small | Two GET parameters, validated against allow-lists |

## 2. The twelve owner questions: decided (owner, 2026-12-16)

**D3, D5, D9 and D10 are approved in functional scope with these answers.** Migration files are
prepared and tested in their milestones. Running a migration on the hosted database needs
separate owner approval, reviewed SQL, security verification and a verified Backup.

| # | Owner's decision |
|---|---|
| Q1 | At most **three** home favourites, chosen and ordered by the author |
| Q2 | **Hide** the favourites section when no eligible works are selected |
| Q3 | A **fixed bilingual heading and introduction in `messages/*.json`** for V1; the final wording goes to the owner's review |
| Q4 | **Protected published works may be favourites.** Only authorised public metadata and the lock are shown; protected content never is |
| Q5 | **Ongoing, Complete and Not set.** Existing works are never classified as complete automatically |
| Q6 | Changes take effect **immediately**, with cache invalidation |
| Q7 | Protected works **may show their completion status**; their chapter counts and content stay hidden |
| Q8 | **Complete, Ongoing** and the matching story or manga completion wording are accepted; the Nepali wording goes to review |
| Q9 | The Collections index is **grouped by literary form**; empty groups are hidden |
| Q10 | Collection descriptions appear as **two-line excerpts** |
| Q11 | **Form and language filters, and an explicit Collections option**, as in the search reference, reusing the existing search architecture. This **differs from the recommendation**: section 6 gains a `type` parameter (`all`, `works` or `collections`) |
| Q12 | **Relevance** sorting stays for V1 |

## 2a. The questions as presented, with the recommendations

| # | Question | Recommended answer | Why |
|---|---|---|---|
| Q1 | D3: how many favourites? | **3** | The reference shows three. The function enforces the maximum, so it can be raised later without a schema change |
| Q2 | D3: what shows when none are chosen? | **Hide the section** | Today's fallback (the newest works) repeats "Recently published" directly above it. An empty section is never filled with placeholders |
| Q3 | D3: where do the heading and introduction live? | **Fixed interface text in `messages/*.json`**, in the owner's own words | No settings table or migration for text. The owner edits it through a normal reviewed change. An editable version can come after V1 |
| Q4 | D3: may a protected work be a favourite? | **Yes**, shown with its lock and description only | It is already listed in every catalogue in the same way. The text is never fetched for listings |
| Q5 | D5: which states? | **Two: ongoing and complete**, plus "not set" (null) | Small and unambiguous. "On hiatus" can be added later by widening the check constraint |
| Q6 | D5: when does a change take effect? | **Immediately**, like the other work settings | Tying it to publishing a chapter would add to the publish function, the most sensitive write path, for little benefit |
| Q7 | D5: show the status for protected works? | **Yes** | It reveals nothing of the text. Chapter counts stay hidden for protected works as today. *Needs the owner's explicit agreement* |
| Q8 | D5: label wording? | **"Complete" / "Ongoing"** and **"The story ends here."** in English. The Nepali wording is drafted by the ux-copy pass and decided by the owner's review | The owner decides all interface wording (D11) |
| Q9 | D9: how is the index grouped? | **By form** (Poetry, Stories, Writings, Manga); each card names its kind (collection or series) | This matches the site's navigation and the home "Browse by form". Empty groups are hidden |
| Q10 | D9: show each collection's description? | **Yes, its first two lines** | The description is published, collection-level text, already allowed in search. Adding it to `CollectionSummary` is a query change only |
| Q11 | D10: which filters? | **Form and language.** No separate works/collections filter: both result groups are already shown under their own headings | Fewest controls that answer the common need. Each one maps to fields already in the index |
| Q12 | D10: sort options? | **None in V1** (relevance, as today) | Keeps the accepted FR-22 ranking and its tests unchanged |

## 3. D3: home favourites

**What exists:**
- `public.works.featured_rank smallint check (featured_rank between 1 and 100)`, since migration 3.
- `private.catalogue_works()` returns it, and `src/features/catalogue/queries.ts` turns it into
  `catalogue.selected` through `selectedWorks()`. The home page shows "Selected".
- **No one can set it.** M6-4 removed direct updates of settings that had no interface
  (`090_m6_hardening`: "settings without an interface are locked"), so the column is always null
  and the home page falls back to the newest works.
- The settings audit trigger (`works_settings_audit`) covers `cover_media_id`, `pdf_media_id`,
  `pdf_download_allowed` and `reading_direction`, not `featured_rank`.

**Migration requirements (one file, no table change):**
1. **The apply function** `private.set_featured_works_apply(p_work_ids uuid[])`:
   - `security definer`, `search_path = ''`, and its own `require_admin_aal2()` check;
   - it locks the rows it changes;
   - it rejects:
     - more than 3 IDs (Q1);
     - duplicates;
     - nulls;
     - works that are unpublished, scheduled, deleted, or unknown;
   - it clears every other rank and sets ranks 1…n in the given order, in one transaction;
   - an empty array clears the selection.
2. **The public wrapper** `public.set_featured_works(p_work_ids uuid[])`, `security invoker`.
3. **Privileges:** revoke all, then grant execute on both functions to `authenticated` and
   `service_role` only, never `anon`. Direct `update (featured_rank)` stays revoked.
4. **Audit:** `works_settings_audit` and `private.audit_work_settings()` are extended to
   `featured_rank`, so each change writes one `audit_log` row for each changed work.
5. **Unpublishing or moving a work to Trash clears its rank,** either by a trigger or inside the
   existing unpublish and trash functions. The home page then never points to a hidden work.
   The catalogue already omits such works, so this is defence in depth.
6. **pgTAP:**
   - The aal2 admin sets 3, reorders, and clears; the catalogue returns the order.
   - aal1 admin, reader and anon are refused (42501).
   - 4 IDs, duplicates, null, a draft, a deleted work and an unknown ID are each refused, and the
     ranks are unchanged after every refusal.
   - The direct column update is still refused.
   - The audit row is written.
   - Unpublishing clears the rank.
   - Schema guards pass.

**Application:**
- **Author Studio:** a "Home favourites" panel built from `ReorderList` (↑ / ↓, one request at
  a time, focus kept), an "Add" select of published works, and "Remove".
- **Server action:** zod (`z.array(z.uuid()).max(3)`), typed errors, `updateTag(cacheTags.catalogue)`.
- **Reader side:**
  - `selectedWorks()` loses its fallback (Q2), and the section renders only when something is
    ranked.
  - The heading and introduction come from `messages/*.json` (Q3); the owner supplies the words.
  - Protected favourites show their lock (Q4).

**Security implications:**
- A new admin-only write path. It is guarded by `aal2`, audited, and validated in both the
  database and the action.
- No reader-visible data is added: the rank was already in the catalogue function.
- The only risk is pointing readers to a hidden work, which the clearing rule (5) and the
  catalogue filter prevent.

**Acceptance tests:**
- Unit: `selectedWorks()` without the fallback; the zod schema.
- pgTAP as above.
- Admin auth E2E (Chromium and WebKit): choose 3, reorder, remove one; the home page shows the
  order after the action without a hard reload; keyboard-only operation and focus kept; axe on
  the panel.
- Public E2E:
  - no favourites means no section;
  - a protected favourite shows its lock and none of its text;
  - an unpublished favourite disappears.
- Firefox runs in its own job as usual.

## 4. D5: completed / ongoing status

**What exists:**
- Chaptered stories (`work_sections`) and manga chapters publish chapter by chapter.
- There is no completion field.
- The specimens show the intended treatment (`chapter-final`, `manga-final`).

**Migration requirements (one file):**
1. **The column** `works.completion text check (completion in ('ongoing','complete'))`, nullable.
   - Null means "not shown". Existing works stay null, so nothing changes until the author sets
     it.
   - A check constraint (or the function) limits non-null values to `story` and `manga` works.
2. **Privileges:** no direct update grant (M6-4).
3. **Functions:** `private.set_work_completion_apply(p_work_id uuid, p_state text)`, `security
   definer`, with the aal2 check, plus `public.set_work_completion(...)`, `security invoker`. The
   apply function refuses:
   - other kinds;
   - deleted works;
   - values outside the allow-list.
4. **Audit:** `works_settings_audit` and `private.audit_work_settings()` are extended to
   `completion`.
5. **Catalogue function:**
   - `private.catalogue_works()` gains `completion`.
   - Its return type changes, so it is **dropped and recreated in the same migration**, with its
     `revoke`/`grant` restored exactly as in migration 14.
   - Protected works return the status (Q7), but still return null `published_doc` and
     `chapter_count`.
6. **pgTAP:**
   - aal2 set and clear;
   - aal1, reader and anon refused;
   - a poem, a PDF and a deleted work refused;
   - invalid values refused;
   - the catalogue returns the value, also for protected works, and still nulls the text and
     chapter count;
   - the function's privileges are unchanged from migration 14 (anon and authenticated may
     execute; `public` may not);
   - the audit row is written;
   - schema guards pass.

**Application:**
- **Author Studio:** one select ("Ongoing" / "Complete" / "Not shown") in the work's settings,
  with a zod action and `updateTag` for the work and the catalogue.
- **Reader side:**
  - a text label on the story or manga landing page and on its cards, never colour alone;
  - "The story ends here." after the last published chapter **only** when the work is complete;
  - an ongoing work keeps the ordinary chapter navigation;
  - the engagement placement follows the approved ending treatment.

**Security implications:**
- One admin-only write path (`aal2`, audited).
- One new public metadata field, which reveals no text and no access state.
- The catalogue function is the sensitive part. Recreating it risks altering its column
  allow-list or grants, so the pgTAP tests pin both. The C7 protected-work tests (S1-type
  assertions) must pass unchanged.

**Acceptance tests:**
- Unit: label selection and the "final chapter of a complete work" rule.
- pgTAP as above.
- Admin auth E2E: set and clear; the landing page and cards update.
- Public E2E:
  - a complete work's last chapter shows the ending;
  - an ongoing work's does not;
  - a protected work shows the label but no text;
  - axe in both languages and themes.
- The existing protected-work and search suites pass unchanged.

## 5. D9: Collections & Series index

**What exists:**
- `getCatalogue()` returns every published collection and series as `CollectionSummary`: kind,
  form, language, title, work count and tone. They are read under RLS as anon and cached under
  `catalogue`.
- The collection card and shelf render them on the home page.
- `/collections/[slug]` exists, and the sitemap lists every collection.
- **There is no `/collections` page.**

**Migration requirements: none.**

**Application:**
- A route `src/app/[locale]/collections/page.tsx`:
  - reads `getCatalogue()`;
  - groups by form (Q9) and hides empty groups;
  - uses the collection card from the Phase 7 redesign (the R2 full-width card);
  - shows the description's first two lines (Q10), with `description` added to
    `CollectionSummary` and to the catalogue query (a published column, read under the same RLS).
- **Metadata:**
  - alternates and Open Graph like the form pages;
  - `/collections` in the sitemap;
  - the footer "Collections" link and the home "Explore collections" link point to it.
  - This also resolves the specimen's placeholder link (D8 and D9: no dead links).
- Strings in `messages/*.json`.

**Security implications:**
- No new data path: it is the same anon read as the home page.
- The description is published, owner-written, collection-level text, already searchable.
- No client JavaScript.

**Acceptance tests:**
- Public E2E:
  - the page lists every published collection and no draft;
  - groups follow the forms;
  - an empty form group is absent;
  - links lead to the right collection;
  - the sitemap includes `/collections` in both languages;
  - axe in both languages and themes;
  - no sideways scrolling from 320 to 3440 px.
- Lab: JavaScript and fonts within budget.

## 6. D10: search filters

**What exists (FR-22, accepted 2026-12-13):**
- The index entries carry `kind` and `lang`.
- `?q=` is parsed with zod.
- Results are the catalogue's own cards.
- The page uses no client JavaScript, is marked `noindex`, and its canonical URL has no query.
- The security and privacy review has findings S1–S9.

**Migration requirements: none.**

**Application:**
1. **Parameters:** `form` (`poetry | stories | writings | manga`), `lang` (`ne | en`) and, per the
   owner's Q11 decision, `type` (`all | works | collections`).
   - Each is parsed with zod against an allow-list.
   - A repeated parameter uses the first value, the same rule as `q`.
   - Anything invalid reads as "all" and never as an error.
2. **Filtering before scoring,** on the same index:
   - The form maps to kinds with the existing form mapping: writings covers essays and PDFs,
     and manga covers illustrated works.
   - Collections are filtered by form and language.
   - The counts reflect the filters.
3. **Form controls:** two native `<select>` elements with visible labels in the existing GET form.
   - No JavaScript.
   - The chosen values stay selected, and the result summary names the active filters in text.
4. **Unchanged:**
   - The index columns: no text or new field is read, so S1–S9 hold.
   - `noindex` and the query-free canonical URL.
   - The cache behaviour.
   - The hosting access-log gate is extended to cover the new parameters, which contain no
     personal data.

**Security implications:** only two enumerated GET values. There is no injection path (no SQL;
in-memory filtering over allow-listed values) and no change to what can be found.

**Acceptance tests:**
- Unit:
  - parsing (valid, invalid, repeated, missing);
  - form-to-kind mapping;
  - filtering before scoring;
  - counts.
- Public E2E:
  - each filter;
  - a combined filter;
  - an invalid value read as "all";
  - a filter with no query;
  - the protected-text word still finds nothing (S1);
  - axe in both languages and themes.
- The existing 29 search unit tests and FR-22 E2E pass unchanged.

## 7. Proposed order (after authorisation)

1. **D9 and D10** inside P7-4. They need no migration and keep the existing acceptance evidence
   valid.
2. **D3**: its migration file is written and reviewed, then the owner takes a Backup and applies
   it. The admin panel and home section follow inside P7-4.
3. **D5**: the same migration process, then the reader label and ending inside P7-5. Until it is
   applied, endings keep today's placement.
4. **D8** (footer pages) only after the owner supplies the text and approves the routes. No
   invented legal content and no dead links: the items stay unlinked until then.
