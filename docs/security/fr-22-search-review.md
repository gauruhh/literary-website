# FR-22 basic search: security and privacy review

Status: **draft, pending the CI evidence in section 4.** Scope: commit 1ec72bc and its follow-ups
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

To be completed from the CI run: server response time (median of 10, warm) against a listing
page, and the lab measurement of `/ne/search` and `/en/search` against the V1 limits.

Local measurement (unit test, laptop): **0.33 ms per query** over 1,000 works with 400-character
descriptions; the index for those 1,000 works is **1.28 MB** as UTF-8 JSON. That is above the
plan's "well under 1 MB for a few hundred works" only because the test catalogue is larger:
scaled to 300 works it is about 0.4 MB.

## 4. CI evidence

To be added.

## 5. Findings

None blocking. Recorded:
- **F1 (Phase 8):** hosting access logs and any CDN logs contain search URLs. Review their
  retention and access with OI-42.
- **F2 (after V1):** Nepali spelling variants and English word endings are not folded; the page
  says so. Stemming or fuzzy matching would be part of a later text-search level.
