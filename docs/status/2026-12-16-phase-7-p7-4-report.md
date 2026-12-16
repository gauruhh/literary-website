# Phase 7 P7-4: home, catalogues, Collections & Series, search and favourites (report)

Date: 2026-12-16.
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
| **Collections & Series** (`/collections`, D9) | New, in both languages. Grouped by form; groups and collections without a listed work are hidden; kind indicator, two-line description, work count; each card links to its detail page. In the sitemap (both languages, hreflang), the home page and the footer |
| **Search** (D10) | "Find something to read." heading; field with icon, clear link and Search button; **Show** chips (All, Poetry, Stories, Writings, Manga, Collections) and **language** chips (Any, Nepali, English); search tips. Without a query: recently published works (filtered) and browse by form. With one: a plain count, a filter summary, readable result rows, and a friendly no-results state. Relevance order kept |
| **Author Studio** | Dashboard panel **Home favourites**: add a published work, move it up or down, remove it; at most three |

**Card details:**
- **Dates:** day-month-year in both languages ("16 Dec 2026", "१६ डिसेम्बर २०२६"). The ICU
  year-first Nepali order is gone.
- **Separators:** a separator appears only between two parts that exist (the stray "·" is gone).
- **Protected works:** only their catalogue fields and the lock. No artwork, no reading time,
  no opening text, on every card and in search (C7).

### 1.1 Decisions made during implementation (small, reversible)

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
  design review only (section 6.2).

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
- `site-pages.spec.ts`: a protected favourite shows no `img`.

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
so the new constraint cannot fail there. No existing row changes.

**pgTAP 170:**

| Kind | Cases |
|---|---|
| Positive | Set three (one protected) in order; the catalogue returns that order; reorder; replace and shorten; one; clear with an empty list |
| Refused callers | `anon`, a reader, and the administrator without MFA (aal1): each refused (42501), nothing set |
| Refused input | Four; a duplicate; a null; a missing list; a nested list; a draft; a scheduled work; a work in Trash; a work not yet released; an unknown id together with a valid one: each refused (22023), ranks unchanged |
| Other checks | Direct update refused; audit rows exact (values only, the administrator as actor); `unpublish_work` and `trash_work` clear the rank; the catalogue then lists no favourite; a duplicate rank fails at commit (23P01); the schema guards pass (no new `anon` function, definer pinned) |

CI database run 49782134207: 17 files, 974 tests, all passing. The generated types are
identical to the committed `database.types.ts`.

**Until migration 17 is applied:**
- the home page shows no favourites section (every rank is null);
- the panel lists the published works, but saving is refused with the generic "could not be
  made" message, because the function does not exist;
- no other page changes.

**Requirements before the hosted migration (owner only):**
1. Review the SQL above.
2. Take a pre-migration Backup with originals, and verify it.
3. Apply migration 17.
4. Run a read-only verification. Claude can do it on request with the read-only MCP:
   - the function, constraint and triggers exist;
   - `anon` cannot execute the function;
   - every rank is still null.
5. Take a post-migration Backup.
6. Optionally, a live check of the panel: choose a placeholder work, see it on the home page,
   then remove it.

## 5. Changed files and commits

**Commits on `design/p7-4-pages`:**

| Commit | Change |
|---|---|
| 938c53f | Pages, search and filters |
| cd78c99 | Migration 17, the favourites panel, the new tests |
| 7f89560 | Browse only collections with a listed work |
| 0bc7683 | Compact form list gap |
| 8ac6de7, efa2008, 234b5d0 | Test corrections |
| (this report) | Report and status |

**Files (65 changed):**

| Area | Files |
|---|---|
| Pages | `src/app/[locale]/{page,search/page,collections/page}.tsx`, `src/app/sitemap.ts` |
| Features | `src/features/home/HomeCatalogue.tsx`; `src/features/catalogue/{FormPage,CollectionsIndex,CatalogueNotice}.tsx` and `{catalogue,covers,queries}.ts`; `src/features/search/{SearchPage.tsx,filters.ts,results.ts}` |
| Components | `src/components/literary/{BookCard,BrowseForms,CollectionBar,Emph,EntryCard,FeatureWork,IndexRow,RowControls,SectionHead}.tsx` (new); `PublicationMeta.tsx` and `CardArtwork.tsx` (changed); `src/components/layout/SiteFooter.tsx` |
| Removed | `CollectionShelf`, `FormLabel`, `MangaCard`, `PanelArt`, `PublicationCard`, `PublicationIndex`, `SectionHeading`, `VerseSpecimen`, `FormDoorways` |
| Author Studio | `src/app/admin/page.tsx`; `src/features/publishing/{FavouritesPanel.tsx,actions.ts,forms.tsx,queries.ts,audit-labels.ts}` |
| Database | `supabase/migrations/20261216120000_home_favourites.sql`, `supabase/tests/170_home_favourites.test.sql`, `src/lib/supabase/database.types.ts` |
| Shared code | `src/lib/i18n/dates.ts`, `src/lib/content/types.ts` |
| Styles | `src/styles/pages.css` (new), `globals.css` |
| Messages | `messages/{en,ne}.json`, `docs/i18n/ne-ui-review.md` |
| Tests | unit tests next to the code; `e2e-auth/{favourites,site-pages}.spec.ts` (new); `e2e-auth/{publishing,search,zz-design-review}.spec.ts`; `e2e/{foundation,accessibility}.spec.ts`; `tests/unit/messages.test.ts` |
| Documents | `docs/plans/phase-7-plan.md`, `CLAUDE.md` |

**New Nepali strings for the wording review** (`docs/i18n/ne-ui-review.md`):
- `Home.*`, `FormPage.*`, `CollectionsIndex.*`, `Footer.collections`;
- the new `Search.*` keys (heading, field, filters, tips, states).

## 6. Remaining defects and gates

### 6.1 Firefox finding 7, at a new point (your decision)

**What happens:**
- On P7-4, Firefox crashes ("Page crashed") during the axe scan of the first account page,
  `/ne/account/sign-in` (`reader-account.spec.ts:87`).
- This happened in three of three runs (cd78c99, efa2008, 234b5d0). A fourth attempt could not
  start its containers.
- At P7-3 the same test passed, and the crash came later, at line 527.
- The spec runs in serial mode, so its **eight later Firefox tests did not run** on P7-4. Their
  Chromium and WebKit runs pass.

**Evidence that it is finding 7, not a new mechanism:**
- **Same markers as finding 7's record** (`docs/security/phase-5-review.md`): the password
  manager active on a page with password fields (`FormHandlerChild`, `LoginRecipes`), and
  "Script terminated by timeout".
- **Same background errors:** the Juggler errors are also present in the P7-3 runs.
- **The record already says the crash point moves:** work-page axe scans crashed three times,
  the account language redirect four times.
- **Local probe:** Firefox 1572, the same build as CI, ran axe three times on a content-free page
  with the same header, footer and stylesheet, and did not crash.

**Not proven:**
- why P7-4 moves the crash to this point;
- whether a reader's released Firefox is affected. The manual released-Firefox check is
  already a pre-launch gate.

P7-4 changes nothing on the account pages except the shared stylesheet and the footer's
Collections link.

**Options (recommendation first):**
1. **Record it under finding 7** and keep it open and visible. Investigate in Phase 8 with the
   released-Firefox manual check. No further CI spend now.
2. Spend about three Firefox-only runs now to bisect: the footer link, then `pages.css`. This
   only locates the trigger; finding 7 itself stays open either way.

Firefox stays an independent job, never skipped, never reported as passed.

### 6.2 Other items

- **Intermittent:** axe `target-size` on the Author Studio editor, in the efa2008 design review
  only. In the 3 other P7-4 executions it passed, and none of the 25 previous Admin auth runs or
  the earlier design reviews had it. No P7-4 style reaches Author Studio markup: every rule in
  `pages.css` is scoped to its own classes, and no class name collides. If it recurs, it goes to
  P7-7, the Author Studio milestone.
- **P7-5 (reading pages):** D5 completion status.
- **P7-7:** the Author Studio pages at 320–390 px.
- **Collection detail page:** refinements belong to a later milestone (as authorised).
- **No fix:** the fabricated manga chapter's dark-mode contrast is test artwork.
- **Unchanged:** the manga sandbox finding, the documented test skips and every pre-launch gate.
- **New hosted step:** migration 17 (section 4).

## 7. Readiness for P7-5

**Ready for P7-5 (reading pages)**, subject to two of your decisions:
- the Firefox option in section 6.1;
- whether to apply migration 17 now or later. Until it is applied, the pages degrade to no
  favourites.

**P7-5 can reuse:**
- the tokens;
- `FeatureWork`'s verse opening;
- the short dates;
- the card components;
- the cover lookup.

Not started: P7-5, merging PRs #14–#17 and any deployment wait for your authorisation.
