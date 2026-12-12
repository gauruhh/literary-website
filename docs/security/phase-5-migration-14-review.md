# Security review: migration 14, protected works (Phase 5 C7)

Reviewer: Claude, 2026-12-12. Scope: `supabase/migrations/20261212120000_protected_works.sql`, its
pgTAP tests (`120_protected_works`, `010_schema_guards`) and the application layer on branch
`feat/c7-protected-works` (draft PR #8). Decisions reviewed against: owner, 2026-12-12 ("C7 —
Final Architecture and Security Decisions"); plan `docs/plans/phase-5-c7-protected-works.md`;
ADR-029.

| File | SHA-256 (as reviewed) |
|---|---|
| `20261212120000_protected_works.sql` | `b8f9b846165c9731fa7f8882fd679df6d154ab2582efefedab2468c7a4971149` |

## 1. Summary

No open finding blocks application. Two issues found in the review were fixed (section 4, F1
and F2). One operational condition must stay true on the hosted project (F3). The remaining
items are accepted, documented limits of a shared-key design.

## 2. Decisions checked

| Requirement (owner) | Where it holds | Evidence |
|---|---|---|
| Protected rows inaccessible without authorisation | `works` select policy: listed and (public or `can_read_work`) or aal2 admin | pgTAP: anon, reader without grant, unconfirmed reader, aal1 admin see no row; reader with grant and aal2 admin do. E2E: Data API `works?slug=eq.` returns `[]` as anon |
| Catalogue metadata for every listed work | `public.catalogue_works()` | pgTAP field-by-field; E2E landing page and listing |
| Explicit allow-list, never whole rows | The definer function names 13 columns; opening lines and chapter count are null for protected works | Code review; pgTAP; `010_schema_guards` (only allow-listed anon functions, invoker wrapper) |
| Administrator functions keep their requirements | No administrator function changed; new ones call `require_admin_aal2()` | pgTAP: publish, unpublish, Trash, restore, chapter creation on protected works; readers and aal1 refused on every new admin function |
| Existing public works fully functional | Every rule gives the same answer for `access_level = 'public'` | Admin auth 48874834471 ran the **existing application** against migration 14: 119/119 (Chromium 108; WebKit 11, reader journeys only) (Firefox: only finding 7) |
| Dependent queries cannot bypass | Section 3 | pgTAP for every path; E2E |
| Future content fields protected by default | Row-level rule: a new column of `works` is in a row nobody without access can select; the catalogue returns only named columns | Design (no column grant to keep in step) |
| Limits at the database boundary, direct and concurrent | Limits taken inside `redeem_work_key`; per-account advisory lock in `take_rate` | pgTAP (6th attempt, day limit, successes counted); E2E over the Data API: concurrent requests answered exactly up to the allowance, the rest HTTP 429 |
| Rejected attempts counted even on failure or rollback | Wrong key returns `'invalid'` (commits); errors after the limiter are caught in an inner block, so the counted attempt commits; a client-requested rollback (`Prefer: tx=rollback`) cannot undo it; GET (read-only) cannot compare at all | pgTAP; E2E boundary test |
| Alert: >50 failures/hour from ≥3 accounts, deduplicated; no lockout; audited pause; existing grants unaffected | `note_key_failure`, `set_work_unlock_paused_apply` | pgTAP (exactly one alert; grants still read during pause) |
| Keys: 12 chars, 72 bytes, case-sensitive, bcrypt, no truncation, weak keys refused | `check_access_key`; `crypt(…, gen_salt('bf', 12))`; redemption re-checks length so a >72-byte key can never match by truncation | pgTAP boundaries (11/12 chars, 72/73 bytes, 24/25 Devanagari, weak keys, NFC); unit tests for the form's counters |
| No cross-work uniqueness; independent keys and grants | Grants keyed by (user, work) with the work's key version; no comparisons across works | Code review; admin guidance in the form |
| No key in logs, audit, analytics, URLs or exports | Bound RPC parameter only; messages from a fixed allow-list; form state never holds the key | pgTAP and E2E: no audit row contains the key; F3 for database logs; no analytics exist yet (Phase 6) |
| No protected publishing before the whole implementation | The level can only change through migration 14's functions; the app merges after the owner applies it | Rollout section 6 |

## 3. Every path to a protected work's content

| Path | Rule after migration 14 |
|---|---|
| `works` rows (Data API, embeds, invoker functions) | `can_read_work` |
| `work_sections` rows; `is_section_public`; `is_part_public` (through sections) | `can_read_work` |
| `media` rows; Storage objects (`is_media_object_public` → `is_media_public`) | cover and collection covers: listed; PDF, part and chapter covers, manga pages: `can_read_work` |
| `work_served_media` (anon) | cover: listed; PDF: `can_read_work` |
| Comments: select, insert (`can_comment_on`), update; reports; reactions insert; `work_engagement` totals; commenter profiles | `can_read_work` |
| `collection_items` | listed (returns the work id only; embedded `works` follow the row rule; the app fills titles from the catalogue) |
| Search | No search function exists. A protected work's `search_tsv` is rebuilt without body text (trigger, on every insert or update, publishing included) and sits in a row only readers with access can select |
| Sitemap, metadata, JSON-LD, feeds | From the catalogue only: the landing page, title and owner-written description; `isAccessibleForFree: false`, no `articleBody` |
| Reader data export | `my_work_grants`: work id, address and title (listed works only), date, validity; never a key or hash |
| Administrator export, revisions, drafts | Admin-only tables and aal2 functions, unchanged |
| Next.js caches | Protected reads use the reader's session and are never inside `"use cache"`; the protected landing page holds only catalogue fields; level changes expire the work, address, catalogue and engagement tags |
| HTTP caches | `/account/read/…` is under the account pages: `private, no-cache, no-store`, `noindex`; media a visitor cannot load: `private, no-store` |

## 4. Findings

**F1 (fixed): `my_work_grants` revealed an unlisted work's title to former readers.** After a
work was unpublished or moved to Trash, a reader who once held a grant could still read its
current title and address through the definer function. Fixed: address and title are returned
only while the work is listed, and `current` is false otherwise; the grant row itself is still
returned (it is the reader's own data). New pgTAP assertion.

**F2 (fixed, stricter behaviour): media caching.** The media route sent every file `private,
no-cache`, so a browser could keep a protected PDF or manga page. Now a file that a visitor
without a session cannot load is sent `private, no-store`. This also applies to the
administrator's draft previews, which is stricter than M5's choice and harmless (the
`manga.spec.ts` expectation was updated). Public files are unchanged.

**F3 (condition): database logging must never record bound parameters.** Hosted settings
checked read-only on 2026-12-12:
- `log_statement = ddl`;
- `log_min_duration_statement = -1`;
- `log_parameter_max_length_on_error = 0`;
- `pgaudit.log = none`;
- `auto_explain.log_min_duration = 10000` ms with `log_parameter_max_length = -1` and
  `log_nested_statements = off`;
- `authenticated` `statement_timeout = 8s`.

A redemption would have to run over 10 s for auto_explain to log it, with its parameters, and
the 8 s timeout cancels it first. A cancellation is logged without parameters. **Condition:**
- keep the `authenticated` and `authenticator` statement timeouts below
  `auto_explain.log_min_duration`;
- do not enable statement-duration logging or pgaudit for those roles.

Re-check before launch (added to the Phase 8 checklist).

**F4 (accepted): small timing difference for a work that exists.** Both paths do one bcrypt
computation (about 250 ms). For an existing listed work, a failed attempt also records the
failure (a few milliseconds). Listed works are public anyway, and a draft, a missing work and
a public work all give the same `'invalid'` answer. Accepted.

**F5 (accepted, by design): a pause is visible.** While unlocks are paused, everyone gets
"try again later". This is the approved behaviour.

**F6 (accepted): comment insert checks run before RLS.** The checks for a chapter's work and a
reply's parent run before the insert policy, so their messages could confirm that a given UUID
pairing exists. This needs unguessable UUIDs, and the insert is refused either way. This is
unchanged from migration 13.

**F7 (accepted, documented to the owner): shared-key limits.**
- A reader whose access is revoked can unlock again while they know the current key (the
  admin panel says so; changing the key is the remedy).
- Nothing already viewed, copied or downloaded can be recalled.
- Content made public before protection cannot be recalled from copies.

**F8 (note): over-limit attempts.** At the limit, the attempt is refused before any key
comparison and nothing new is recorded. The window is already full, so counting stays exact.
The alert counts only compared, wrong attempts.

## 5. Verification record

| Check | Result |
|---|---|
| Database 48874834513 | pgTAP: every file passed, including `120_protected_works` and `010_schema_guards`; lint passed; the types diff was fixed by committing the generated types |
| Database 48877145713 | ✅ including the generated-types comparison |
| Admin auth 48874834471 (existing app + migration 14) | 119/119 (Chromium 108; WebKit 11, reader journeys only); Firefox: only finding 7 |
| CI 48877145635 (C7 app) | ✅ typecheck, lint, format, unit (358), build, E2E, accessibility |
| Admin auth 48877145636 (C7 app) | 115 passed, including the C7 journey; one failure, the draft-preview cache expectation changed by F2 (updated); Firefox: "Page crashed" in C3, finding 7 class (not investigated, per the owner's closure) |
| Final runs on the reviewed file (commit `bfbf48c`) | Database 48880398645 ✅ (13 files, 798 tests, types equal); CI 48880398656 ✅; Admin auth 48880398683: 121/121 (Chromium 110 including the C7 journey and the boundary test; WebKit 11, reader journeys only); Firefox only finding 7 (C2) |

## 6. Rollout

- Migration 14 is additive. Every existing work becomes `public`, and every rule gives public
  works the same answer as before.
- The existing `develop` application runs unchanged against it (48874834471).
- The C7 application merges into `develop` only after the owner applies it, so `develop` never
  calls functions the hosted project lacks.
- A work can become protected only through the new aal2 functions, so protected publishing is
  impossible before the complete implementation (database and application) is live.
- No existing row is rewritten.
- Recovery means dropping the new objects and re-creating the previous policies and helpers
  (migrations 3, 5, 7, 10, 12, 13); no data is lost.
