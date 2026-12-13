# Phase 6 visitor analytics: security and privacy review

Status: **final for the automated scope, 2026-12-13.**
Scope: branch `phase-6-analytics` (draft PR #10): migration 15
(`supabase/migrations/20261213120000_analytics.sql`), pgTAP `130_analytics`, the `010` guard,
the backup changes, `src/features/analytics/`, `src/app/v/route.ts`, the proxy, the beacon
placements and the administrator dashboard (`/admin/analytics`). Plan:
`docs/plans/phase-6-plan.md` with the owner's binding decisions D1–D7 and amendments A1–A8
(section 13). **Migration 15 applied by the owner to the dev project 2026-12-13 and hosted-verified;
PR #10 merged into `develop`.** Analytics records nothing until the Phase 8 settings exist (A8).

## 1. What changed and what an attacker can reach

- **One new visitor-reachable endpoint:** `POST /v` (same origin; always `204`, no body, no
  cookie of its own, `no-store`). It validates a ≤ 1 KB body and calls `public.record_visit`
  with the cookie client (publishable key; the reader's own session if any).
- **One new function executable by `anon`:** `public.record_visit` (invoker wrapper of the
  definer `private.record_visit`). Callable directly with the publishable key, as any
  visitor-facing RPC is.
- **Six administrator reading functions** (`analytics_days`, `_works`, `_work_days`, `_pages`,
  `_referrers`, `_health`): executable by `authenticated`; every one refuses anyone but the aal2
  administrator (42501).
- **Six private tables**, no policies, no privileges for API roles, not in an exposed schema.
- **New admin pages** `/admin/analytics`, `/admin/analytics/works/[id]`, a CSV route and a
  panel on the work's admin page: behind the existing proxy gate and `requireAdminPage` /
  `checkAdminSession`, then the functions' own aal2 check.
- **New server-only settings** `ANALYTICS_HASH_KEY`, `ANALYTICS_CLIENT_IP_HEADER` (A8), read
  through `src/lib/env.ts`, never `NEXT_PUBLIC_`.

## 2. Threats and controls

| # | Threat | Control | Evidence |
|---|---|---|---|
| T1 | Personal data stored (address, user agent, account, email, key, query, protected text) | The database never receives an address or user agent: `/v` sends only an HMAC pre-hash and validated fields. No column can hold them: column allow-list and deny-list (ST-16) | pgTAP: exact column allow-list; `010` deny-list guard; no uuid column but `work_id`/`collection_id`. Unit: the RPC arguments contain neither the address, the agent nor the reader's id. E2E: no reader id in any analytics row |
| T2 | Dictionary reversal of the visitor identifier (IPv4 is enumerable) | Pre-hash = HMAC-SHA-256 keyed with the server-only `ANALYTICS_HASH_KEY` (never in the database, repository, client or logs); identifier = SHA-256(daily random salt ‖ pre-hash); the salt is created in and never leaves the database | Unit: HMAC value and key dependence; pgTAP: stored identifier = digest(salt ‖ pre-hash), pre-hash itself not stored; salts unreadable by visitors and by the administrator through the API. Reversal needs both the server key and the day's salt |
| T3 | Cross-day correlation | A new salt per Kathmandu day; identifiers of different days share nothing; aggregates hold no identifier | pgTAP (structure); design |
| T4 | Salts and identifiers surviving in backups | Excluded from every dump (`dump-db.sh -x`), checked in the dump; excluded from the fingerprints; the nightly Backup purges first | Backup restore test 49053093428 ✅: aggregates restored, salts and identifiers absent |
| T5 | Expiry failing when nobody visits (D6) | Three independent paths without an extension: the nightly Backup job (purge before dump), a new day in `record_visit`, opening the dashboard; the dashboard warns when it finds a salt older than yesterday (A4) | pgTAP: purge deletes salts and identifiers older than yesterday, aggregates older than 25 months; the health check reports the late salt, then deletes it. E2E: the warning appears once, the salt is gone, the warning clears. Residual: if GitHub pauses the schedule (60 days without repository activity) and nobody visits or opens the dashboard, expiry waits; `pg_cron` stays an owner-approved fallback |
| T6 | Forged protected reads (A3) | For a protected work, only a `work` landing view is accepted without a check; any read or text view requires `private.can_read_work` evaluated with the caller's own JWT | pgTAP: anon, an ungranted reader and an outdated key record nothing; a current grant records. E2E (3 browsers): forged reads and text views via `/v` without a session and directly via the publishable-key RPC are ignored; the reader's own session counts while the grant is current and nothing after revocation |
| T7 | Counting drafts, Trash, unlisted or mismatched targets | Target validated in the database (`is_work_public`, `is_collection_public`, kind/target consistency); malformed input ignored silently | pgTAP (14 ignored cases); E2E unknown id, unknown kind, extra field |
| T8 | Inflation through the open endpoint (DATABASE.md L-3) | Per-visitor cap 300 events/day; daily ceiling 200,000 events (bounds storage to about 400,000 short-lived rows); reads deduplicated per visitor, work and day; dashboard says counts are estimates and can be inflated | pgTAP: cap and ceiling. Accepted residual: a script with many addresses or a forged address header (if the hosting header is misconfigured, F2) can inflate counts within the ceiling |
| T9 | Cross-site or automated counting | `Sec-Fetch-Site` and `Origin` must be same-origin; crawler/automation agents, prefetch/prerender and empty agents ignored | Unit (screening cases); E2E direct requests |
| T10 | Ignoring privacy signals (D1) | No beacon with GPC or DNT (browser); `/v` ignores `Sec-GPC: 1` and `DNT: 1` | Unit; E2E: GPC and DNT browsers send nothing; direct requests with the headers are not counted |
| T11 | Counting the administrator | `/v` checks the verified claims; an administrator session is not counted (claims used for nothing else) | Unit; E2E: the administrator's beacon is sent and ignored; admin pages send none |
| T12 | Session side effects of `/v` | The proxy refreshes a reader's session for `/v` like any page, so the route never rotates a refresh token itself; anonymous visitors cause no auth work; the route adds no cookie | Code review; E2E: no `set-cookie` on `/v`, no cookies after a visit |
| T13 | Probing through responses | Always `204` and the same headers, errors swallowed and never logged | E2E: every rejected case answers 204 without a cookie |
| T14 | Dashboard data exposure | Proxy gate + page guard + functions' aal2 check; aggregates only; CSV formula-injection guard | pgTAP: reader, aal1 administrator refused; range limit. E2E: an outsider cannot export; unit: CSV quoting and formula prefix |
| T15 | Logging of addresses, agents or queries | The application logs nothing about requests; `/v` errors are silent; `record_visit` parameters are not logged on the hosted project (`log_statement=ddl`, no duration logging, no parameters on error; F3 condition extended) | CI log review (accuracy run, every local-stack container and the application server): see section 4. Hosted settings checked read-only 2026-12-13 |
| T16 | Search queries recorded (FR-22, A2) | The search page counts as a page kind; the beacon never sends the address or query; the body schema is strict | Unit: a body with `q` is rejected; E2E body keys |
| T17 | Weakening protected-work access or caching (OI-42) | The beacon is a client island with static props; public pages render exactly as before (no per-visitor HTML); protected reading pages unchanged except the island | C7 suites green; public E2E and budgets green |

## 3. Measurements (A7; measured, not assumed)

All on GitHub-hosted runners against the local stack (Admin auth 49056160305 for the lab
figures, 49065499871 for the rest). Hosted figures will differ; these are the CI baseline.

| Measure | Result | Limit or plan estimate |
|---|---|---|
| Page JavaScript with the beacon (lab, Chromium, compressed) | home, listings, search **156 KB** (155 before); work and chapter pages **159 KB** (158 before) | V1 limit 160 KB: **held**, with 1 KB headroom on work pages (F3) |
| LCP / CLS on the same pages | LCP 772–852 ms, CLS ≤ 0.003 | 2,500 ms / 0.1: unchanged |
| Beacon code | its own chunk **1,849 B raw, 949 B gzip**; a shared chunk that also holds it is 8,997 B raw, 3,327 B gzip (with other code); the page total rose by about 1 KB gzip | plan: under 1 KB. Built as a client island, not an inline script (needed for in-site navigation); the island itself is under 1 KB compressed |
| Layout | no CLS change (the end marker is a 1 px block rendered with the page) | no CLS |
| `/v` round trip, client to 204, 392 requests (10 concurrent) | median **37.5 ms**, p95 **61 ms** (includes the session check and the database call) | – |
| `record_visit` in the database, 1,000 new visitors | **0.16 ms per event** | plan: 1–3 ms |
| Table growth, 1,000 events by 1,000 new visitors | **512 KB** in all analytics tables (mostly the identifiers and their indexes, deleted after 2 days; the aggregates grow by one row per page, target, language and day) | plan: 2–25 MB a year of aggregates |
| Dashboard, 12 months, warm server response | median **103 ms** | plan: well under a second |
| Accuracy run: 200 scripted visitors through the intake (repeats, duplicate reads, bots, DNT) + 10 real browsers | expected 250 views, 210 visitor-days, 77 estimated reads; database **250 / 210 / 77**; the dashboard shows the same | ±2% (achieved: exact) |

## 4. CI evidence

- **Database** 49053080168 (first run of migration 15): 14 files, **846 tests**, lint clean;
  types generated and committed unchanged. 49065499884 (final file) ✅, generated types equal.
- **Backup restore test** 49053093428 ✅: analytics rows seeded; aggregates restored; salts
  and identifiers absent from the backup.
- **CI** 49054646339 and 49056160318 ✅: type checks, lint, format, unit tests (439), build,
  public E2E with budgets, accessibility (the beacon on every public page).
- **Admin auth** 49065499871:
  - Chromium: every test passes, including the analytics journey, the dashboard (axe in both
    schemes, 320 px, keyboard, CSV, refusal, late-salt warning) and the accuracy run;
  - **log review step ✅**: the accuracy run's 198.18.x.x addresses and marked agent appear in
    no log: application server 0, and 0 in each of the 9 local-stack containers (database,
    Kong, PostgREST, Auth, Storage, Studio, pg-meta, Inbucket...);
  - Firefox: 26 passed, including every analytics test; the only failure is the known C2 page
    crash (finding 7, not counted as passed);
  - WebKit: one analytics test failed once on timing (it counted the administrator's beacons
    before the second of two had been sent); the test now waits for both.
- **Final run, commit 64c262f:** Admin auth 49067010545: Chromium and WebKit **154 passed, 0
  failed** (3 skipped by design: Chromium-only checks); Firefox **26 passed**, every analytics
  test included, the only failure the known C2 crash (finding 7); accuracy exact again
  (250 / 210 / 77); log review ✅. CI 49067010522 ✅, Database 49067010469 ✅.
- Earlier test-only corrections: a collection seed read the `INSERT` tag with the id.
- **Hosted (dev project), 2026-12-13:** applied by the owner after Backup 49070690774; verified
  read-only (function bodies identical to the reviewed file, privileges and RLS as designed,
  tables empty, counts unchanged, every reading function refuses a visitor, logging settings
  unchanged); post-migration Backup 49071522151 green. Details: `docs/runbooks/apply-migration-15.md`.
- **Integrated on `develop` (fa841c9, the same commit as the PR's final checks):** CI 49072475329
  ✅; Database 49072475264 ✅; restore test 49072475271 ✅; restore drill 49072475310 ✅.
  Admin auth 49072475304: Chromium + WebKit **154 passed, 0 failed**; accuracy exact
  (250 / 210 / 77); log review ✅; measurements within the CI range (`/v` median 52.7 ms,
  `record_visit` 0.24 ms per event, dashboard 132 ms; runner variation). Firefox: 18 passed,
  every analytics, search and protected-work test included; the **finding-7 page crash** struck
  the first reader-account test this time (`account pages`, during the axe scan), so the
  file's 8 serial tests after it did not run. The identical commit passed that test in
  Firefox on the PR run (49070997485), where the crash hit C2 as before. Not a Phase 6 change
  (no beacon on account pages); recorded under finding 7, never reported as passed.

## 5. Findings

- **F1 (Phase 8): hosting access logs** record `/v` requests with the client address, like every
  page request, outside the application; reviewed with the hosting decision, together with
  FR-22 search URLs and OI-42.
- **F2 (Phase 8): the address header.** `ANALYTICS_CLIENT_IP_HEADER` must name a header the
  hosting platform sets and a client cannot override; otherwise visitors could choose their own
  address and inflate visitor-days. Decided and verified with the hosting choice.
- **F3 (Phase 7): JavaScript headroom.** Work pages are at 159 of 160 KB; Phase 7 work must
  budget for it.
- **F4 (accepted): estimated reads** for paged readers fire when the last page is shown, also
  when a reader opens directly at the last page; for a one-page PDF, on opening. Labelled as
  estimates (D2).
- **F5 (accepted): "direct or unknown" traffic** is not shown: only visits that arrive from
  another site record a referring host.

No claim of anonymity or of a consent exemption is made (A6): the method is described as
pseudonymous daily identifiers deleted after two days, and aggregates. Whether a notice or
consent is legally required is the owner's Phase 8 question.
