# FR-22: basic literary search for V1 (technical plan for review)

Status: **approved by the owner 2026-12-13 and implemented** (commit 1ec72bc; verification
record in section 12). Owner decisions 2026-12-13:
- catalogue-field search in Nepali and English, as planned;
- **body-text search deferred until after V1** (levels A and B in section 10 stay later options);
- "खोज" approved as the **provisional** Nepali navigation label, subject to the wording review;
- unpublished and Trashed works must disappear from results on the next request;
- queries are never recorded in application analytics or logs; unavoidable infrastructure logging
  (hosting access logs) is reviewed separately (Phase 8, with OI-42);
- the performance estimates are verified, not assumed (section 12).

Owner decisions:
- basic literary search is an **approved V1 requirement** (2026-12-12, confirmed 2026-12-13);
- it is built **after Phase 5 and before Phase 6**.

Constraints:
- Nepali and English;
- title and appropriate catalogue metadata;
- published works only;
- protected works are discoverable only through their public catalogue information;
- no protected text, chapter content or private metadata;
- accessible and responsive;
- no external search service, no AI search, no new dependency, no unnecessary architecture.

## 1. Scope

**In V1:**
- one search page per language;
- a search link in the site header;
- results for published works and collections or series, from the information the public
  catalogue already shows.

**Not in V1** (owner decision 2 below):
- the body text of works;
- chapter text;
- fuzzy or phonetic matching, transliteration (typing Nepali in Latin letters), stemming;
- suggestions while typing;
- result highlighting;
- filters.

## 2. Data: what can be found, and where it comes from

The search reads **only** data that visitors can already see, through the same cookie-less `anon`
client and Row Level Security as every public page. It makes no new database request path and
needs no migration.

| Searchable | Source | Public work | Protected work |
|---|---|---|---|
| Title | `public.catalogue_works()` (migration 14 allow-list) | ✅ | ✅ (shown on its public landing page) |
| Subtitle | same | ✅ | ✅ |
| Description (`excerpt`, written by the owner) | same | ✅ | ✅ (it is the landing page's only text) |
| Form and language (poem, story…; नेपाली/English) | same | as words, e.g. "poem", "कविता" | same |
| Collection or series title and description | `public.collections`, published and listed only, through RLS | ✅ | – |
| Work text, opening lines, chapter titles or text | – | **not in V1** | **never**: the catalogue returns them as null for protected works |

**The search index.** `loadSearchIndex()` lives in `src/features/search/index.ts`:
- `"use cache"`, `cacheLife("hours")`;
- tags `catalogue` and `collections`, so it expires with every publish, unpublish, access-level
  change and collection edit (the existing `updateTag` calls);
- it builds one small entry per work or collection: id, slug, href, form, language, title,
  subtitle, description, protected flag, date, and the normalised copies of the searchable
  fields;
- it never stores a document, opening lines or chapter data, even for public works. The index
  therefore cannot leak protected text, and it stays small (estimated at well under 1 MB for a
  few hundred works).

## 3. Matching

All matching is done in the server in plain TypeScript, on the cached index (`src/features/search/match.ts`).

**Normalising the query and the fields.** The same steps apply to both, and only for matching:
what is displayed is never altered.
1. Unicode NFC (as stored).
2. Lower case (`toLowerCase()`, locale-independent; it changes only Latin and other cased
   scripts, never Devanagari).
3. Zero-width joiner and non-joiner (U+200D, U+200C) and soft hyphen removed, so "क्‍ष" typed
   with or without a joiner matches.
4. Devanagari digits ०–९ treated as 0–9.
5. Punctuation and spacing are separators: `।` `॥`, ASCII punctuation, dashes, quotes, and every
   kind of white space.

**Terms:**
- the query is split into terms;
- **every term must match** (AND), as the start of a word or anywhere within a word (substring);
- a quoted phrase is matched as a phrase.

**Limits:**
- query 2–100 characters after normalisation;
- at most 8 terms;
- a longer query is cut and the page says so.

**Ranking:**
- the score is the sum, over terms, of the best field weight: title 8, subtitle 5,
  collection title 6, description 3, form or language 1;
- bonuses: +4 when the whole query matches a title exactly, +2 when a term begins a word;
- ties go to the newest first;
- at most 50 results, with the total count.

**Known limitations, stated on the page's help text:**
- Nepali spelling variants are not folded: chandrabindu and anusvara, short and long vowels, ब
  and व;
- English plurals and stems are not folded either.

These are the parts that need stemming or fuzzy matching (DATABASE.md L-4), left for after V1.

## 4. Page and interface

- **Routes:** `/ne/search` and `/en/search`, as `src/app/[locale]/search/page.tsx`.
  - It reads `?q=`; the query is validated with zod (a string of at most 300 raw characters,
    then normalised).
  - It renders on the server per request. It is a search page, so its HTML is never
    shared-cached (`no-store`); the index behind it stays cached.
- **Form:**
  - a `<form role="search" method="get">` with a visible label ("Search the works" / Nepali
    wording for review), a `type="search"` field and a submit button;
  - it works without JavaScript, the query stays in the address (bookmarkable; Back works), and
    there is no new client JavaScript.
- **Results:**
  - an `h1`;
  - a result count in a `role="status"` region ("3 results for …"; the query is shown as plain
    text);
  - then two lists, **Works** and **Collections and series**, each with headings.
  - Each work uses the **existing listing card**: title in its own `lang`, form, language,
    date, and description. A protected work shows the lock label and no opening text, exactly
    as on the listing pages. A work in the other language is marked with its language.
  - Links go to the public address. For a protected work that is its landing page, where the
    key form is.
- **Empty, short and no-result states:**
  - helpful text and the listing links (Poetry, Stories, Writings, Manga);
  - status 200 and `noindex`.
- **Header:**
  - a "Search" link (Nepali: wording for the owner's review, OI-08) in the site header and in
    the narrow-screen Contents menu;
  - the header itself gets no search box in V1 (no JavaScript, no layout change before Phase 7).
- **Accessibility:**
  - native elements;
  - visible focus, 24 px targets;
  - `lang` on every title and description;
  - the result count announced once;
  - reflow at 320 px and 400% zoom;
  - axe clean in both languages and both themes.
- **Design:** current tokens and components only. The artistic treatment belongs to Phase 7.

## 5. Privacy and security

- **No database input from the visitor.** The query never reaches SQL. It filters an in-memory
  index, so there is no injection surface and no load on the database per search.
- **Output escaping.** The query and every field are rendered as React text, never as HTML
  (`dangerouslySetInnerHTML` stays forbidden).
- **Protected works:**
  - the index is built only from allow-listed catalogue fields, and `catalogue_works()`
    returns no document for a protected work;
  - tests prove a protected placeholder's unique word in its text is **never** found and never
    appears in the page or its React payload, while its title and description are found;
  - grants and keys are never consulted: search results are identical for every visitor,
    signed in or not.
- **Queries are never logged or stored by the application.** Phase 6 analytics will not
  record them (the beacon will send no query string). The query is in the URL, so it may appear
  in browser history and in hosting access logs; their retention is checked in Phase 8 (with
  OI-42). The site's referrer policy already sends only the origin to other sites.
- **SEO:**
  - search pages are `noindex`, `follow`;
  - not in the sitemap;
  - the canonical is the query-free page.

## 6. Performance

- No new client JavaScript and no new font, so the V1 limits are unaffected.
- The server work is a linear scan of a few hundred small entries (well under a millisecond),
  plus one cached index read.
- The page must stay within the V1 limits (LCP 2.5 s, JS 160 KB, fonts 205 KB) in the same lab
  measurement as the reading pages.

## 7. Files

| New | Purpose |
|---|---|
| `src/features/search/normalize.ts` | Normalising for matching (section 3) |
| `src/features/search/match.ts` | Terms, matching, ranking, limits |
| `src/features/search/index.ts` | `loadSearchIndex()` (cached, tagged) |
| `src/features/search/SearchForm.tsx`, `SearchResults.tsx` | Server components |
| `src/app/[locale]/search/page.tsx` | The page, metadata (`noindex`) |
| `src/features/search/*.test.ts` | Unit tests |
| `e2e-auth/search.spec.ts` | End-to-end on the local Supabase stack (CI) |

**Changed:**
- `messages/{en,ne}.json`: strings, with the Nepali wording added to `docs/i18n/ne-ui-review.md`;
- the site header and Contents menu: the link;
- the cache-tag list, if the collection tag is not yet expired on collection edits.

## 8. Tests and acceptance criteria

**Unit (Vitest):**
- NFC and decomposed input;
- the joiner (ZWJ/ZWNJ) with and without;
- Devanagari and ASCII digits;
- `।` as a separator;
- Latin case;
- mixed-script queries;
- AND across terms; a quoted phrase;
- ranking order and tie-break;
- 1-character and 101-character queries; 9 terms;
- an empty index;
- a protected entry matched on title and description only.

**End-to-end** (`e2e-auth`, Chromium, WebKit and Firefox in CI). The fixtures are fabricated:
- a public placeholder poem (Nepali);
- a public placeholder story (English);
- a protected placeholder poem with a unique word in its text;
- a placeholder collection.

The checks:
1. Nepali and English queries find the right works on both `/ne/search` and `/en/search`.
2. The protected work is found by its title and its description, shows the lock and links to
   its landing page. Its text word gives 0 results, and that word appears nowhere in the
   response.
3. An unpublished placeholder or one in Trash is never found. After unpublishing, it disappears
   at once (tag expiry).
4. It works with JavaScript disabled; Back returns to the results.
5. axe in both languages and both themes; reflow at 320 px; the `role="status"` count.
6. `noindex` and `no-store` on search pages; the sitemap is unchanged.
7. A signed-in reader with a grant for the protected work gets the same results as a visitor.
8. Performance within the V1 limits.

**Acceptance criteria:**
- all of the above green in CI;
- no new dependency;
- no migration;
- the Nepali strings listed for review;
- the security review section for search added to `docs/security/`.

## 9. Effort, placement and risks

- **Effort:** about 1.5–2 days, including tests. No owner action is needed until the review,
  apart from the Nepali wording.
- **Placement:** the next checkpoint after this review, before Phase 6, as you decided.
- **Risks:**
  - matching quality in Nepali without stemming (mitigated by substring matching and the help
    text);
  - a catalogue that grows into the thousands (then the database search in section 10 is the
    path).

## 10. Later (not V1): text search

| Level | What | Cost |
|---|---|---|
| A | Text of public **single-document** works from the existing cached catalogue (it already holds their published document) | No migration; about +0.5 day; a larger cached index |
| B | Text of all public works, chapters included: `public.search_works(q)` over the existing `search_tsv` and GIN index plus the title trigram index; pgTAP proof that protected text never matches | One migration (owner applies), about 2–3 days, one database query per search; Nepali stemming quality to be checked (L-4) |

REQUIREMENTS FR-22 keeps the text-search part open until you decide.

## 11. Decisions for the owner

1. Approve this plan for V1 (catalogue fields only).
2. Text search: after V1 (recommended), or level A in V1.
3. The header link label in Nepali (proposed "खोज"; goes to the wording review).

## 12. Implementation and verification record (2026-12-13)

**Built as planned, with these differences:**
- `src/features/search/queries.ts` holds the cached index (the plan said `index.ts`). The
  `catalogue` tag already expires on every collection edit, so no new tag was needed.
- `SearchPage.tsx` holds the form and the results (one server component file instead of two).
- Each search result must also be in the catalogue (`results.ts`), so search can never show what
  the listing pages would not.
- Collection results also match the words "collection"/"series" in both languages.

**Verification:** `docs/security/fr-22-search-review.md` sections 3 and 4:
- unit tests 29 of 29;
- public E2E with search pages;
- Admin auth 49050794368: Chromium, WebKit and Firefox all pass the search journey;
- measured cost and the V1 performance limits.

**Acceptance criteria (section 8):**

| Criterion | Result |
|---|---|
| CI green | Met; Firefox fails only on the known finding 7 |
| No new dependency | Met |
| No migration | Met |
| Nepali strings listed for review | Met: `docs/i18n/ne-ui-review.md`, rows 242–257 |
| Security review section added | Met |
