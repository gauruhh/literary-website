# FR-22: basic literary search for V1 (plan for approval)

Status: **proposed 2026-12-12, awaiting the owner's approval.** Owner decision 2026-12-12: basic
literary search is in V1. No external search service, no AI search, no new dependency, no
unnecessary architecture.

## 1. What exists today

- **Catalogue:** `public.catalogue_works()` (migration 14) returns every listed work's
  allow-listed fields:
  - title and subtitle;
  - the owner's description (`excerpt`);
  - kind, language, translation group, date;
  - access level;
  - opening lines and chapter count, both null for protected works.

  The site loads it once as `anon` into the cached catalogue (`loadCatalogue`, `"use cache"`,
  tag `catalogue`, expired on every publish, unpublish and level change). Collections are in
  the same cached catalogue.
- **Database:**
  - `works.search_tsv` is built at publish: title weight A, description B, body text, with
    the `nepali` or `english` configuration by the work's language;
  - for a protected work the trigger rebuilds it **without** the body;
  - GIN index `works_search_idx`; trigram index `works_title_trgm_idx` (`pg_trgm`).

  No search function or page uses them yet. Nepali stemming quality is unverified (DATABASE.md
  L-4).

## 2. Recommendation: search the cached catalogue (no migration)

A single-author site will hold tens to a few hundred works. The catalogue already holds exactly
the information that may be searched: title, subtitle and description. Protected works are
safe by construction, because the catalogue never contains their text.

- **Where:**
  - a search page per language, `/ne/search` and `/en/search`, with a form (`role="search"`,
    labelled field, submit button) and results;
  - a search link in the site header and on the listing pages.
- **How:**
  - the server reads the cached catalogue and matches the query (NFC-normalised, case-folded
    for Latin script, whitespace-separated terms, every term must match) against the title,
    subtitle and description of each work, and the title and description of each collection;
  - Devanagari is matched as typed (substring after NFC), so conjuncts, the eyelash र and
    Nepali punctuation are respected; no stemming, transliteration or fuzzy matching;
  - results are ranked: title matches first, then subtitle, then description, then newest;
    capped (for example 50) with a count.
- **Results:**
  - each result shows the title (in its own `lang`), kind, language, date and description;
  - a protected work shows its lock label and the same catalogue information as its landing
    page, nothing more;
  - the link goes to the work's public address; for a protected work that is the landing
    page.
- **Behaviour:**
  - works without JavaScript (a GET form);
  - the query is in the URL (`?q=`), so results can be bookmarked and the back button works;
  - search pages are `noindex`, with no query-dependent caching of HTML; the catalogue
    behind them stays cached;
  - the query is never logged or stored (a Phase 6 constraint).
- **Accessibility and responsiveness:**
  - one h1;
  - the result count in a live `status` region;
  - a list of results with headings and links;
  - visible focus and 24 px targets;
  - reflow at 320 px; axe on both languages and both themes.
- **Performance:** no new client JavaScript beyond the existing islands (a server-rendered
  form and results); within the V1 JS and font limits.
- **Tests:**
  - unit tests for matching: NFC, Devanagari, mixed scripts, every term, ranking, empty and
    over-long queries, a protected work matched only on catalogue fields;
  - E2E for the page in both languages, no JavaScript, a protected placeholder (its text
    never appears in results or HTML), 404 vs empty, axe and reflow.
- **Cost:** about 1–2 days. **No migration, no dependency.**

## 3. Option for the owner: also search the text of public works

FR-22 originally names body text. That needs the database, since the catalogue has no text.
One small migration (15) would add `public.search_works(q)`:
- an invoker wrapper over a private definer function;
- returning the catalogue's allow-listed fields;
- matching `search_tsv` (titles, descriptions and **public** bodies; protected works on their
  catalogue fields only), plus the title trigram for partial Nepali matches;
- callable by `anon`, and added to the schema-guard allow-list;
- with pgTAP proving that a protected work's text never matches;
- the page reads it per request, uncached by query.

**Cost:** about 2–3 days, plus a migration review, a Backup and your application.

**Risks:**
- Nepali stemming quality is unknown (L-4);
- a request to the database for every search.

**Recommendation:** V1 with section 2. Body search for public works after V1, or in V1 if you
want it; the requirement is not dropped either way. REQUIREMENTS FR-22 records it as open until
you decide.

## 4. Placement

Implement section 2 **right after Phase 5 is accepted and before Phase 6**. It is
independent and small, and Phase 6's analytics must not record search queries. The visual
design of the search page belongs to Phase 7 with the rest of the site. Option 3, if chosen,
would ship with the Phase 6 migration to save one owner application.

## 5. Decisions for the owner

1. Approve section 2 (catalogue search, no migration) for V1.
2. Body text of public works: after V1 (recommended) or in V1 (section 3).
3. The header gets a search link in both languages; wording goes to the Nepali review
   (OI-08).
