# Phase 7: feature proposals D3, D5, D9 and D10 (assessment only)

Date: 2026-12-16. Status: **for the owner's review. Nothing here is authorised for
implementation, and no migration is written or applied.** On 2026-12-16 the owner approved
assessing and planning these four features. That approval does not cover a migration or any
production change.

Every proposal follows the standing rules:
- RLS is the boundary; new policies or functions come with positive and negative pgTAP tests.
- Admin writes require `is_admin()` and `aal2`, through the existing `private.require_admin_aal2()`.
- Every input is validated with zod.
- Readers' public pages stay cacheable, invalidated with the `catalogue` tag.
- Protected works never expose their text.
- Interface strings live in `messages/{ne,en}.json`, and Nepali wording goes to the owner's
  review.
- No new dependency.

Each migration is applied only by the owner, after review and a Backup with originals, and is
followed by a post-migration Backup.

## Summary

| # | Feature | Migration? | Reuses | Size (rough) | Owner questions |
|---|---|---|---|---|---|
| D3 | Home favourites: author selects and orders | **Yes, one function** (the column already exists) | `works.featured_rank`, `catalogue.selected`, `ReorderList`, the setting-function pattern | Small–medium | Q1–Q4 |
| D5 | Completed / ongoing status | **Yes**: one column, one function and a change to the catalogue function | The setting-function pattern, the work settings panel, the catalogue | Medium | Q5–Q8 |
| D9 | Collections & Series index | **No** | `getCatalogue().collections`, `CollectionCard`, the existing `/collections/[slug]` route | Small | Q9–Q10 |
| D10 | Search filters | **No** | The FR-22 index (kind and language are already in it), zod parsing of `q` | Small | Q11–Q12 |

## D3: home favourites

**What exists already:**
- `public.works.featured_rank smallint check (1..100)` has been in the schema since migration 3.
- `private.catalogue_works()` returns it.
- `src/features/catalogue/queries.ts` builds `catalogue.selected` with `selectedWorks()`: the
  ranked works in rank order, or, when nothing is ranked, the three newest works.
- The home page shows these under "Selected".
- **No one can set the rank.** M6-4 removed direct updates of work settings that had no
  interface (pgTAP `090_m6_hardening`: "settings without an interface are locked"), so the
  column is always null today.

**Minimal proposal:**
1. **Migration (one function, no table change):**
   - `public.set_featured_works(p_work_ids uuid[])`, `security invoker`, calling
     `private.require_admin_aal2()` and then a `security definer` apply function. This is the
     same pattern as `set_work_pdf_download`.
   - In one statement, it clears every rank and sets ranks 1…n in the given order.
   - It rejects:
     - more than a fixed maximum (proposed 3, matching the reference);
     - duplicates;
     - unknown, unpublished or deleted works.
   - It writes one `audit_log` row.
   - Privileges are revoked and then granted only to `authenticated` and `service_role`.
2. **pgTAP:**
   - an aal2 admin sets, reorders and clears the selection;
   - an aal1 admin, a reader and anon are refused;
   - over the limit, duplicates, drafts and Trash are refused;
   - the direct column update stays refused (the M6-4 test is kept);
   - the catalogue shows the order.
3. **Author Studio:**
   - a small "Home favourites" panel on the dashboard (or a settings page), built from
     `ReorderList` (↑ / ↓, one request at a time, focus kept);
   - an "Add" control that lists published works;
   - a server action with zod (an array of UUIDs, at most 3) and `revalidateTag("catalogue")`.
4. **Reader side:**
   - The home section renders only ranked works.
   - **Behaviour change for the owner to confirm (Q2):** today an empty selection falls back to
     the newest works, which repeats "Recently published". The reference suggests hiding the
     section instead.
   - The heading and the one-line introduction are the owner's own words (Q3).
   - Protected works appear with their lock, as in every listing, and their text never appears.

**Owner questions:**
- **Q1** Maximum number of favourites: 3, as in the reference?
- **Q2** When none are chosen: hide the section (proposed), or keep today's fallback to the newest
  works?
- **Q3** Heading and introduction: fixed interface text in `messages/*.json` (proposed, simplest),
  or editable in Author Studio (needs a settings table, a larger change)?
- **Q4** May a protected work be a favourite? Proposed yes, shown with its lock.

## D5: completed / ongoing status

**What exists:**
- Chaptered stories (`work_sections`) and manga chapters already publish chapter by chapter.
- No completion field exists anywhere in the schema.
- The specimens show "The story ends here." after the last chapter of a completed work
  (`chapter-final`, `manga-final`).

**Minimal proposal:**
1. **Migration:**
   - A column `works.completion text check (completion in ('ongoing','complete'))`, nullable.
     Null means "not shown", which is the value for poems, essays, PDFs and image-only works.
     Existing works stay null, so nothing changes until the author sets it.
   - A setting function `public.set_work_completion(p_work_id, p_state)`, following the
     setting-function pattern:
     - aal2 admin only;
     - only for story and manga works that have chapters;
     - one audit row;
     - direct column updates stay revoked.
   - `private.catalogue_works()` gains the column. Its return type changes, so the function must
     be dropped and recreated inside the migration, with its grants restored.
2. **Live effect:** the setting takes effect immediately, like the other work settings, and is
   not tied to publishing a chapter (Q6).
3. **pgTAP:** set and clear as aal2; refused for aal1, readers and anon; refused for poems and
   chapterless works; the catalogue returns it; protected works follow Q7.
4. **Author Studio:** one select (Ongoing / Complete / Not shown) in the work's settings panel,
   with a zod action and `revalidateTag("catalogue")`.
5. **Reader side:**
   - a small label on the story or manga landing page and on its cards ("Complete" /
     "Ongoing", in text, not colour alone);
   - "The story ends here." after the last published chapter only when the work is
     complete;
   - an ongoing work's last chapter ends with the ordinary chapter navigation.

**Owner questions:**
- **Q5** Two states only (ongoing, complete), or also "on hiatus"? Proposed: two.
- **Q6** Immediate setting (proposed), or applied when the next chapter is published?
- **Q7** Show the status for protected works? Chapter counts are hidden for them today. Proposed:
  show it, since it reveals nothing of the text. This needs the owner's agreement.
- **Q8** Wording of the labels and of "The story ends here." in both languages (ux-copy pass, then
  the owner's Nepali review).

## D9: Collections & Series index

**What exists:**
- `getCatalogue()` already returns every published collection and series as `CollectionSummary`:
  kind, form, language, title, work count and colour tone.
- It reads them under RLS as anon and is cached under the `catalogue` tag.
- `CollectionCard` and `CollectionShelf` render them on the home page.
- `/collections/[slug]` exists. The sitemap lists each collection.
- **There is no `/collections` page.**

**Minimal proposal (no migration, no new data path):**
1. A route `src/app/[locale]/collections/page.tsx`:
   - reads `getCatalogue()`;
   - groups the cards by form (Poetry, Stories, Writings, Manga), with the series and collection
     kind shown on each card;
   - renders the cards with the component the Phase 7 redesign settles on (the specimens'
     full-width coloured card, R2);
   - hides empty groups, never filling them with placeholders.
2. Metadata and alternates like the form pages. Add the page to the sitemap and give it a link
   in the footer ("Collections") and the home "Explore collections" action.
3. Strings in `messages/*.json`; E2E with axe in both themes and languages; one sitemap test.
4. Performance: the same catalogue read as the home page, with no extra query and no client
   JavaScript.

**Owner questions:**
- **Q9** Group by form (proposed) or by kind (collections, then series)?
- **Q10** Show each collection's description on the index? It is not in `CollectionSummary`
  today. Adding it is a small query change and needs no migration.

## D10: search filters

**What exists (FR-22, accepted 2026-12-13):**
- The search index covers works and collections, and its entries already carry `kind` and `lang`.
- `?q=` is parsed with zod.
- Results are the catalogue's own cards.
- No client JavaScript; `noindex`; the canonical URL has no query.

**Minimal proposal (no migration):**
1. Two optional GET parameters, both validated against allow-lists with zod. Anything else reads
   as "all".
   - `form` = poetry | stories | writings | manga
   - `lang` = ne | en
2. **Filtering runs before scoring**, on the same index (`index.works.filter(...)`):
   - The form maps to kinds with the existing form mapping, so writings covers essays and PDFs,
     and manga covers illustrated works.
   - Collections are filtered by their form.
   - The result counts reflect the filters.
3. **Form:** two native `<select>` elements, or radio groups in a `<fieldset>`, inside the existing
   GET form. A submit button, no JavaScript, and the chosen filters are kept in the result links.
4. **Unchanged:**
   - The security review findings S1–S9 hold: no new column is read, and protected text stays
     out.
   - `noindex` and the canonical URL stay as they are.
   - The access-log gate (search URLs) is extended to the new parameters.
5. **Tests:** unit tests for the parsing and the filter; E2E for each filter, a combined filter,
   an invalid value read as "all", and axe.

**Owner questions:**
- **Q11** Filters: form and language (proposed). Add a "works / collections" type filter too?
- **Q12** Sort options (relevance or newest)? Proposed: none in V1, to keep the scope small.

## Order and acceptance

If the owner approves:
1. D9 and D10 first. They need no migration, can be implemented with the Phase 7 components, and
   keep the existing acceptance evidence valid.
2. D3 and D5 next. Each needs its own migration file, a review, the owner's Backups and the
   owner's own application, before any code that depends on it is merged.

Each feature gets its own PR and its own acceptance checks. The release gates stay open.
