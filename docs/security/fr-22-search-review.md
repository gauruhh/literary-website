# FR-22 basic search: security and privacy review

Status: **final for the automated scope, 2026-12-13.** Scope: commit 1ec72bc and its follow-ups
(`src/features/search/`, `src/app/[locale]/search/page.tsx`, the header and Contents-menu links,
`e2e-auth/search.spec.ts`). No migration, no new dependency, no new environment value.

## 1. What changed and what an attacker can reach

- **New public pages** `/ne/search` and `/en/search`, with one GET parameter `q`.
- **No new database path.** The search index is built by the server from two reads made with the
  cookie-less publishable-key client (the same as the catalogue):
  - `public.catalogue_works()` with an explicit column list: `id, kind, lang, title, subtitle,
    excerpt, published_at`. Not `opening_doc` or `chapter_count`, which the function in any case
    returns as null for protected works (migration 14);
  - `public.collections` (published rows only, RLS) with `id, kind, lang, title, description,
    published_at`.
- **The visitor's query never reaches the database.** It filters the cached, in-memory index.

## 2. Threats and controls

| # | Threat | Control | Evidence |
|---|---|---|---|
| S1 | A protected work's text is found or shown through search | Its text is never fetched for the index (column list) and the catalogue function nulls it; the index builder copies named fields only; results are the catalogue's own cards, which show the description and a lock for protected works | Unit: a row carrying `opening_doc`/`published_doc` text yields an index without it, and the word finds nothing. E2E (3 browsers): a unique word of the protected text gives 0 results; it appears in no search response or React payload, while title and description find the work |
| S2 | Grants or keys change what is found, or a search links to private reading pages | The index is the same for every visitor and built without cookies; results link to the public landing page | E2E: a reader with a current grant (who can read the text) gets exactly a visitor's results and no `/account/read/` link |
| S3 | Unpublished, Trashed or withdrawn works found | Built from what `anon` can read; cached under the `catalogue` tag, which every publish, unpublish, Trash, restore, access-level and collection action expires (`updateTag`, read-your-writes); a result must be in both the index and the catalogue | E2E: a never-published draft is never found; after warming, unpublishing and moving to Trash each remove the work from the next response in both languages |
| S4 | Injection (SQL, PostgREST filters) | The query is never sent to the database; no filter is built from it | Code review: `q` reaches only `parseQuery` and string comparisons |
| S5 | Cross-site scripting | React text rendering only; no `dangerouslySetInnerHTML`; inline payloads are escaped by Next.js | E2E: a query containing markup is not reflected as markup |
| S6 | Query logging or recording | The application logs nothing about requests; the query is not stored; Phase 6 analytics will not record it (amendment A2) | Code review; CI logs. **Open (infrastructure):** hosting access logs record URLs, including `?q=`; reviewed in Phase 8 with OI-42 |
| S7 | Leaking the query to other sites | `Referrer-Policy: strict-origin-when-cross-origin`: other origins receive only the origin | Existing header tests |
| S8 | Shared caches storing a personalised or query-specific page | Rendered per request; `Cache-Control` includes `no-store`; no cookie set for visitors | E2E header assertions |
| S9 | Search pages indexed by search engines | `robots: noindex, follow`; canonical is the query-free page; not in the sitemap | E2E |
| S10 | Resource abuse with long queries | Raw query cut at 300 characters, 100 after normalising, at most 8 terms, 50 results per list; linear scan of the cached index | Unit tests and measured cost (section 3) |

## 3. Performance and size (measured, not assumed)

| Measure | Result | Limit or estimate |
|---|---|---|
| Matching cost, 1,000 works with 400-character descriptions (unit test) | **0.33 ms** per query on the laptop, **0.39 ms** on the CI runner | Plan: under 1 ms for a few hundred works |
| Index size for those 1,000 works | **1.28 MB** as UTF-8 JSON; about 0.4 MB scaled to 300 works | Plan: "well under 1 MB for a few hundred works": holds at 300; at 1,000 works with long descriptions it is 1.28 MB |
| Server response, warm, median of 10 (CI, Admin auth 49049124357) | **search 17 ms**, `/en/poetry` 14 ms | – |
| `/ne/search?q=…` lab (Slow 4G, 4× CPU) | LCP 812 ms, CLS 0.001, JS 155 KB, fonts 199 KB | LCP 2,500 ms, CLS 0.1, JS 160 KB, fonts 205 KB |
| `/en/search?q=…` lab | LCP 792 ms, CLS 0.001, JS 155 KB, fonts 199 KB | as above |

No client JavaScript was added: the search pages load the same 155 KB as the listing pages.

## 4. CI evidence

- **CI 49049124347** (878cb8c) and **49050794449** (1d23217): type checks, lint, format, **387 unit
  tests** (29 for search); public E2E **280 passed**, 24 skipped by design, including axe and
  screen-reader structure on `/ne/search` and `/en/search` in both themes.
- **Admin auth 49050794368** (1d23217): Chromium + WebKit **140 passed** (the search
  journey's 8 tests in each; the lab measurement runs in Chromium only); Firefox 20 passed, all
  search tests included; the only failure is the known Firefox page crash in C2 (finding 7,
  `docs/security/phase-5-review.md`), unchanged and not counted as passed.
- Two test-only corrections on the way:
  - the reader's account page opens in the reader's own language;
  - the C2 test now uses a unique comment text per run and waits for the page title before axe.
    Its Chromium axe check had once run while the title was still streaming in after a Server
    Action. That run stopped before the account deletion, and the fixed comment text it left
    then failed WebKit's deletion check.
- One transient `ECONNRESET` on a media request in the manga journey (Admin auth 49047507495)
  did not recur in the two following runs. Code the search change does not touch.

## 5. Findings

None blocking. Verdict: **the search change introduces no new path to protected, unpublished or
private data, and no new database input from visitors.** Recorded:
- **F1 (Phase 8):** hosting access logs and any CDN logs contain search URLs. Review their
  retention and access with OI-42.
- **F2 (after V1):** Nepali spelling variants and English word endings are not folded; the page
  says so. Stemming or fuzzy matching would be part of a later text-search level.
