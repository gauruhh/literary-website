# Acceptance report: Phase 6 visitor analytics and FR-22 basic search (2026-12-13)

For the owner's acceptance decision. Both are verified for their **automated scope** on
`develop` (commit fa841c9). Everything listed under "Open" stays open and is not reported as
passed. Detailed evidence: `docs/security/phase-6-review.md`, `docs/security/fr-22-search-review.md`,
`docs/runbooks/apply-migration-15.md`.

## 1. Phase 6: visitor analytics

### What was delivered
- Migration 15 (six private tables, `record_visit`, six administrator-only reading functions,
  expiry without an extension), applied by the owner to the dev project.
- The beacon (one view after load, one estimated read at the end of the text or the last page of
  a paged reader) and the same-origin `/v` intake.
- The dashboard `/admin/analytics`, a page per work, a CSV export and a 30-day panel on each
  work's admin page. Figures are labelled as estimates; visitor-days are explained and never
  called unique visitors.

### Owner decisions and conditions

| Requirement | Evidence |
|---|---|
| D1: no counting with DNT or GPC | Browser sends nothing; `/v` ignores the headers. Unit and E2E (3 browsers) |
| D2: end-of-content counts as an estimated read | End marker / `readingend` event; labelled "estimated reads". Accuracy run exact |
| D3: protected landing views and authorised reads only | pgTAP and E2E (3 browsers): anonymous, ungranted, outdated-key, revoked and forged requests (via `/v` and directly via the RPC) record nothing; a current grant records; no reader identity stored |
| D4: aggregates kept 25 months | Purge tested in pgTAP |
| D5: Kathmandu days | `analytics_today()`; dashboard ranges at +05:45 |
| D6: expiry without an extension, also without traffic | Three paths: nightly Backup (purge before dump), first visit of a new day, opening the dashboard; late-salt warning tested. Residual: if GitHub pauses the schedule and nobody visits or opens the dashboard, expiry waits (never backed up); `pg_cron` remains an owner-approved fallback |
| D7: no body-text search in migration 15 | None |
| No account identity, access key, unlock attempt, search query or protected content | Column allow-list and ST-16 deny-list guard (pgTAP); strict 6-key body schema (a `q` key is rejected); E2E: no reader id in any row |
| Hashing against dictionary attacks and cross-day correlation | HMAC-SHA-256 with a server-only key, then SHA-256 with a daily random salt created and kept only in the database |
| Identifiers and salts not in backups | Excluded from every dump and checked; restore test proves it; deleted after 2 days |
| Infrastructure logging | CI: the simulated addresses and agent appear in no log (application server and 9 containers). Hosted: `record_visit` arguments not logged (settings checked read-only). Hosting access logs: Phase 8 (F1) |
| No claim of anonymity or consent exemption | Wording says "pseudonymous identifier … deleted after two days"; legal question left to the owner (Phase 8) |
| V1 budgets preserved | JS 156 KB (listings, search) and 159 KB (work pages), limit 160; LCP 0.77–0.85 s; CLS unchanged |
| Measured, not assumed | `/v` median 37.5–52.7 ms; `record_visit` 0.16–0.24 ms per event; 512 KB per 1,000 new visitors (mostly short-lived); dashboard (12 months) 103–132 ms; beacon island 949 B gzip |

### Hosted integration (2026-12-13)
- Pre-migration Backup 49070690774 and post-migration Backup 49071522151, both with originals,
  encrypted, complete, checksummed and log-clean.
- Owner applied migration 15 (hash `True`, dry run one file, no errors).
- Read-only verification: all 18 function bodies identical to the reviewed file; RLS and
  privileges as designed; tables empty; existing data unchanged; every reading function refuses
  a visitor (401 / 42501); logging unchanged; advisors show only expected notes.
- PR #10 merged by fast-forward to the commit its checks passed on.

### Integrated CI on `develop` (fa841c9)
- CI 49072475329 ✅ (439 unit tests, build, public E2E 280 passed, 24 skipped by design).
- Database 49072475264 ✅; Backup restore test 49072475271 ✅; Backup restore drill 49072475310 ✅.
- Admin auth 49072475304: **Chromium + WebKit 154/154**; accuracy exact (250 / 210 / 77); log
  review clean. **Firefox: 18 passed** (every analytics, search and protected-work test); the
  known page crash (finding 7) struck the first reader-account test this time, so that serial
  file's other 8 tests did not run. Not counted as passed.

### Open (not passed)
- Production: trusted address header (F2), the two analytics settings, hosting access-log review
  (F1), the logging condition on production: Phase 8 gates. Until then nothing is counted.
- F3: 1 KB JavaScript headroom on work pages (Phase 7 must budget for it).
- Accepted limitations: F4 (paged-reader estimates), F5 (no "direct or unknown" figure).
- Firefox finding 7 (released-Firefox manual check before launch).

## 2. FR-22: basic search

### What was delivered
`/ne/search` and `/en/search` ("खोज", provisional), searching titles, subtitles, owner
descriptions, collection information, form and language in Nepali and English. Body-text search
deferred to after V1. No migration, dependency or environment value; no client JavaScript added.

### Evidence

| Requirement | Evidence |
|---|---|
| Bilingual | E2E (3 browsers): Nepali and English queries find the right works in both interface languages; 29 unit tests (normalisation, Devanagari, terms, limits) |
| Protected works: catalogue discoverability only | The text is never fetched for the index. E2E (3 browsers): a unique word of the protected text finds nothing and appears in no response or React payload; title and description find the work; a reader with a grant gets exactly a visitor's results and no private reading link |
| Unpublished and Trashed works gone from the next request | E2E (3 browsers): a draft is never found; after warming the cache, unpublishing and moving to Trash each remove the work from the next response in both languages |
| No query recorded | Never stored or logged by the application; never sent to the database; analytics records only the page kind `search` (strict body schema). Hosting access logs contain `?q=`: Phase 8 (F1) |
| Not cached or indexed | `no-store`, `noindex, follow`, not in the sitemap (E2E) |
| Accessibility | axe clean in both languages and themes; works without JavaScript; reflows at 320 px |
| Performance (measured) | Matching 0.33–0.39 ms per query for 1,000 works; index 1.28 MB at 1,000 works (about 0.4 MB at 300); server 17–19 ms warm; lab LCP 0.79–0.83 s, CLS 0.001, JS 155–156 KB, fonts 199 KB |
| Browsers | Chromium, WebKit and Firefox: every search test passes (Admin auth 49050794368 and again in 49072475304 on `develop`) |

### Open (not passed)
- F1 (Phase 8): hosting and CDN logs record search URLs.
- F2 (after V1): spelling variants and word endings are not folded; the page says so.
- The "खोज" label and Nepali wording await the Nepali wording review.

## 3. Owner decision (2026-12-13)

**Phase 6 and FR-22 are accepted** for their completed implementation and verified automated
scope. These stay open and are **not passed**:
- Firefox finding 7;
- production analytics configuration;
- production access logging and trusted address-header verification;
- reliable analytics expiry on production;
- search-query privacy at the hosting layer;
- the Nepali wording review;
- the outstanding hosted Phase 5 acceptance checks.

Option B: the fabricated proof is accepted; the hosted rehearsal is planned for 2026-12-14.

## Requested decisions (as submitted)
1. Accept Phase 6 for its automated and dev-hosted scope, with the open items above.
2. Accept FR-22 search for its automated scope, with the open items above.

Release gates are unchanged (CLAUDE.md, ROADMAP Phase 8).
