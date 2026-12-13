# Phase 6 (visitor analytics): implementation plan for review

Status: **approved by the owner 2026-12-13, subject to decisions D1–D7 and the amendments in
section 13**, which take precedence over sections 1–12 where they differ.
- Phase 6 begins only after FR-22 basic search is implemented and verified.
- Migration 15 is prepared, security-reviewed and CI-tested before the owner is asked to apply
  it, with the pre- and post-migration encrypted Backups. Claude never applies it.

**Requirements:**
- FR-16: privacy-conscious first-party visitor analytics and per-publication statistics (views,
  reads, reactions, comments);
- FR-06: the analytics part of the dashboard;
- NFR-08: no third-party trackers, no raw IP storage;
- NFR-11: no third-party requests from reading pages;
- ADR-010: first-party, cookieless, aggregate-only;
- ST-16: no IP address or user agent persisted anywhere.

**ROADMAP Phase 6 AC:**
- ST-16 passes (schema and log review);
- counts within ±2% of a scripted traffic run;
- the beacon adds ≤ 1 KB of JavaScript and is sent with `sendBeacon` after load (no LCP impact).

**Never:**
- third-party analytics, scripts, pixels or fonts;
- cookies, local storage or any identifier kept on the visitor's device;
- accounts linked to visits;
- raw or long-lived visitor identifiers;
- IP geolocation;
- recording search queries;
- weakening protected-work access, key revocation or reader privacy.

## 1. Dashboard functionality

**`/admin/analytics`** (English, aal2 administrator only, like the rest of `/admin`):
- **Period:** last 7 days, 30 days, 90 days, 12 months. The previous equal period is shown for
  comparison.
- **Overview tiles:**
  - page views;
  - visitor-days (section 3);
  - reads;
  - read-through rate;
  - reactions and comments in the period;
  - each with the change against the previous period.
- **Daily chart:** views, visitor-days and reads per day.
- **Top works:**
  - by views, by reads and by read-through rate (rate only for works with at least 20 views, to
    avoid noisy small numbers);
  - with form, language, access level (public or protected), and links to the work's own page.
- **Referrers:** the top 10 sending sites (host names only), "direct or unknown", and "other".
- **Audience language and pages:**
  - interface language (नेपाली / English);
  - page kinds (home, listings, works, chapters, collections, search page, protected landing
    pages).
- **Per-work page** `/admin/analytics/works/[id]`:
  - daily views, visitor-days and reads;
  - read-through;
  - reactions by kind;
  - comments (public, hidden, reported) from the existing moderation data;
  - the same numbers in a compact panel on the work's admin page (FR-16 per-publication
    statistics).
- **CSV export** of the aggregates shown (never anything per visitor).
- **Charts:**
  - hand-written SVG, with no chart library;
  - every chart has an equivalent data table, an accessible name and a text summary;
  - no meaning carried by colour alone; keyboard reachable;
  - reflows at 320 px.

  The visual design is refined in Phase 7.
- **Freshness:** live. Aggregates update with each counted view; the dashboard is rendered at
  request time, never cached.

## 2. Metrics available to the administrator

| Metric | Definition | Scope |
|---|---|---|
| Page views | Counted beacons from public pages, after the exclusions in section 3 | Site, page kind, work, collection, language, day |
| Visitor-days | Distinct visitors per day (one daily hash), summed over days | Site, work |
| Reads | A reader reached the end of a work's or chapter's text (owner decision 2) | Work, chapter (counted to its work), day |
| Read-through rate | Reads ÷ views of the work's reading pages | Work, site |
| Reactions | Current totals per kind (`work_engagement`) and new reactions in the period | Work, site |
| Comments | Public comments; new in the period; hidden or reported (moderation data) | Work, site |
| Referrer hosts | Host of the referring page; never its path or query | Site, day |
| Interface language | `ne` or `en` of the page viewed | Site, work |

**Not collected:**
- countries, cities, devices, browsers, screen sizes;
- time on page;
- scroll depth beyond the single "read" event;
- paths of referring pages;
- search queries;
- anything per reader.

**Unique visitors over a period cannot be computed**, because the daily identifiers are
destroyed. "Visitor-days" is labelled as such and explained on the page.

## 3. Visitor-counting methodology

1. **Beacon.**
   - A small inline script (under 1 KB) in the public layout runs after `load`, in idle time.
   - It sends one `navigator.sendBeacon` POST to `/v`. The JSON carries only:
     - page kind;
     - work, chapter or collection id;
     - interface language;
     - the referrer's host (only when it is another site).
   - A reading page sends one more beacon, `read`, the first time the end of the text becomes
     visible (an `IntersectionObserver` on an end marker; the time threshold is owner decision
     2).
   - No beacon is sent:
     - without JavaScript (bots and readers without JS are not counted);
     - on `/admin` pages;
     - in prerender or prefetch;
     - when `navigator.globalPrivacyControl` is set, or Do Not Track is on (owner decision 1).
2. **Intake route `/v`** (a Next.js route handler):
   - zod-validates the body (≤ 1 KB, known kinds, UUIDs);
   - ignores:
     - known crawler user agents;
     - `Sec-Purpose`/`Purpose: prefetch`;
     - `DNT: 1`/`Sec-GPC: 1`;
     - requests from another origin;
     - the signed-in **administrator** (the session cookie is checked only to exclude the
       administrator; nobody's identity is passed on or stored).
   - Then it computes a **pre-hash**:
     - SHA-256 of the client IP, the user agent and the site name, in memory;
     - the IP comes only from the hosting platform's trusted header (Phase 8 hosting decision);
       locally and in CI it comes from a test-only setting.
   - It calls `public.record_visit(...)` with the publishable key, passing only the pre-hash and
     the validated fields. **The database never receives an IP address or a user agent.**
   - It always answers `204` quickly and never sets a cookie.
3. **Daily hash in the database:**
   - `record_visit` combines the pre-hash with **today's random salt**. The salt is created on
     the day's first visit, never leaves the database, and is deleted after 2 days.
   - The result is the visitor's daily identifier, used only to decide "first view today
     (site-wide / for this work)"; it is deleted with the salt.
   - Afterwards nobody, including you and Claude, can link counts to a person or to another day.
4. **Days:** calendar days in **Asia/Kathmandu** time (owner decision 5).
5. **Abuse limits:**
   - at most 300 counted views per daily identifier per day;
   - unknown, unpublished, Trashed or non-listed ids are ignored;
   - a `read` counts only once per identifier, work and day.

   An open endpoint can still be inflated by someone determined (DATABASE.md L-3). These limits
   bound it; they don't remove it. The dashboard states that the numbers are estimates.

## 4. Page views and work popularity

- Views are counted per page kind and per work, chapter (rolled up to its work) or collection.
- **Popularity ranking** offers three orders:
  - views;
  - reads;
  - read-through rate.

  It also shows the change against the previous period. There is no single "score"; you choose
  the order.
- **Protected works** (owner decision 3, recommended):
  - landing-page views count as views of the work;
  - reads of the protected text (account pages, after unlocking) count as aggregated reads,
    without any reader identity;
  - the key form and its attempts are never counted here (they already have their own audited
    limiter).
- **Translations** (`translation_group`) are shown side by side in the per-work page; they are
  not merged.

## 5. Data collection and retention

| Data | Where | Kept |
|---|---|---|
| IP address, user agent | Request memory in the `/v` route only | **Never stored**; not logged by the application |
| Pre-hash | A function parameter only | Not stored |
| Daily salt | `private.analytics_salts` | 2 days, then deleted |
| Daily identifiers (site, and per work) | `private.analytics_visitors` | 2 days, deleted with the salt |
| Daily aggregates (views, visitor-days, reads per day, page kind, target, language) | `private.analytics_daily` | **25 months** (owner decision 4), then deleted |
| Referrer hosts per day | `private.analytics_referrers_daily` | 25 months; hosts with fewer than 5 views a day stored as "other" |

**Purging.** Deletion runs inside `record_visit` when a new day's salt is created, plus a
dashboard-triggered check. So it works without `pg_cron`: no new extension, and nothing runs if
nobody visits. If you prefer exact timing, `pg_cron` is available on the plan but not installed
(owner decision 6, not recommended).

**Backups.** The encrypted backups include only the aggregate tables, which hold no personal
data. They also include, at most, 2 days of salts and identifiers, which become meaningless once
the salt is gone. This is documented in the backup runbook.

**Reader rights.** Nothing in analytics belongs to an account, so data export and account
deletion are unaffected. This is stated in the privacy notice (Phase 8).

## 6. Privacy protections

- **First-party only:** same origin, no external request, no cookie or storage. The CSP is
  unchanged: inline script is already allowed on public pages, and `connect-src 'self'`.
- **No IP or user agent reaches the database** (stronger than ST-16 needs). A schema guard
  checks every analytics table's columns, so that no column type or name can hold an address,
  user agent or user id.
- **Daily identifiers are unlinkable across days**, and gone after 2 days.
- **The administrator's own visits are not counted.**
- **DNT and GPC are honoured** (decision 1).
- **No search query is recorded:** the search page is counted as a page kind only.
- **The database logging condition** (migration 14 F3: statement parameters never logged) is
  extended to `record_visit` and re-checked on production before launch.
- **Data protection impact:** a short privacy note is drafted for the Phase 8 privacy notice.
  It covers what is counted, what isn't, retention, and that no consent banner is needed
  because nothing is stored on the device (to be confirmed in Phase 8, not legal advice).

## 7. Database storage implications

Measured 2026-12-13: the dev database is **14 MB** of the free plan's 500 MB.

| Table | Estimate (a site with about 300 works, up to 1,000 visitors a day) |
|---|---|
| `analytics_daily` | 50–600 rows a day × about 120 bytes with index: **≈ 2–25 MB a year**; at most about 50 MB with 25-month retention |
| `analytics_referrers_daily` | About 10–20 rows a day: **< 1 MB a year** |
| `analytics_visitors` (2 days) | Up to about 1,000 × (1 + works viewed) rows: **< 1 MB at any time** |
| Write load | One small upsert transaction per counted view (about 1–3 ms of database time) |

**Backups:** the encrypted database backup grows by about the same amount (well within the
400 MB artifact cap; storage guard unchanged). These are estimates; the dashboard shows the real
table sizes.

## 8. Performance implications

**Reading pages:**
- ≤ 1 KB added JavaScript, inline, after `load`;
- no layout change (no CLS);
- no effect on LCP; this is asserted in the existing lab measurement (V1 limits unchanged: LCP
  2.5 s, JS 160 KB, fonts 205/230 KB);
- no new font or image;
- public pages stay as cacheable as they are today. Analytics adds nothing per visitor to the
  HTML and does not make OI-42 worse.

**The `/v` route:**
- one RPC per counted view;
- it answers `204` without waiting for anything the visitor needs;
- `sendBeacon` survives page unload.

**Dashboard:** queries over at most 365 days × a few hundred rows, aggregated by admin-only
definer functions with indexes on `(day)` and `(target, day)`; well under a second.

## 9. Required migration

**Migration 15 `analytics`** (forward-only; reviewed; you apply it after a pre-migration Backup
with originals; post-migration Backup):
- **Private tables** `analytics_salts`, `analytics_visitors`, `analytics_daily`,
  `analytics_referrers_daily`:
  - RLS enabled, no policies;
  - all privileges revoked from `anon`, `authenticated`;
  - none in `public`, so nothing is reachable through the Data API.
- **Visit recording:**
  - `private.record_visit(...)`: security definer, `search_path = ''`. It validates the target
    against `catalogue_works()` visibility, rotates and purges, applies the cap and upserts;
  - the `public.record_visit(...)` invoker wrapper is executable by `anon` and `authenticated`
    only.
- **Admin reading functions:**
  - `public.analytics_overview(p_from, p_to)`, `analytics_top_works(...)`,
    `analytics_work_daily(p_work_id, ...)`, `analytics_referrers(...)`;
  - each checks `(select private.is_admin_aal2())` and refuses otherwise.
- **Schema guard `010` updated:**
  - the new functions are allow-listed;
  - an analytics column check is added (ST-16).
- **pgTAP `130_analytics`** with positive and negative tests for every function and privilege.
- **Types** regenerated from the CI database run and committed.
- Optional: the FR-22 text search function, if you chose level B (`fr-22-search.md` section 10).

## 10. Testing and acceptance criteria

**Database (pgTAP, CI):**
- anon can execute only `record_visit` and can read nothing;
- an aal1 administrator and readers are refused by every reading function; the aal2
  administrator gets the right sums;
- a visitor's first view of the day is counted as a visitor-day once, site-wide and per work;
- the cap holds;
- invalid, unpublished or Trashed targets are ignored;
- salts and identifiers older than 2 days are deleted, and aggregates older than 25 months too;
- ST-16 column guard;
- protected works counted per decision 3.

**Unit (Vitest):**
- payload builder;
- zod validation and the 1 KB limit;
- bot, prefetch, DNT/GPC and administrator exclusion;
- referrer host extraction and "other" grouping;
- pre-hash (no IP or user agent in any returned or logged value);
- Kathmandu day boundaries.

**End-to-end** (`e2e-auth`, CI; Chromium, with WebKit and Firefox for the beacon):
- exactly one beacon after load, and one `read` at the end of a text;
- no beacon on admin pages, with GPC, or without JS;
- no cookie set, no third-party request, CSP unchanged;
- budgets unchanged;
- dashboard: axe, keyboard, 320 px, chart tables, CSV;
- protected landing and protected reads counted without identity.

**Accuracy run:**
- a scripted Playwright traffic run on the local stack: 200 distinct simulated visitors through
  the test-only trusted IP setting, several pages each, known reads, repeats, bots and a DNT
  visitor;
- the dashboard counts must match the script within **±2%** (expected: exact).

**Log review (ST-16):**
- the CI Postgres and application logs of the accuracy run are searched for the simulated IPs
  and user agents: no match allowed;
- repeated on production before launch (F3 condition).

**Acceptance criteria (Phase 6 AC, extended):**
1. ST-16 by schema guard, pgTAP and log review.
2. ±2% accuracy.
3. Beacon ≤ 1 KB, after load, no LCP or CLS change, V1 limits unchanged.
4. No cookie, storage, third-party request or CSP widening.
5. The administrator's own visits, DNT/GPC and bots excluded.
6. Dashboard accessible (axe, keyboard, tables for charts) in both themes.
7. Retention deletions proven.
8. Protected-work access, revocation and reader privacy unchanged (C7 suite green).
9. A Phase 6 security review in `docs/security/`.
10. The owner's acceptance.

## 11. Milestones and effort

| # | Milestone | Owner action |
|---|---|---|
| A1 | Decisions in section 12 settled; read definition prototyped on fabricated pages | Decisions |
| A2 | Migration 15 written with pgTAP; review | Backup, apply, post-migration Backup |
| A3 | Beacon and `/v` route; exclusions; unit and E2E tests | – |
| A4 | Dashboard, per-work panel, CSV | A short look |
| A5 | Accuracy run, log review, performance, security review | Acceptance |

**Estimate:** about 1 week of development plus your migration application. **External services:
none. Costs: none.**

## 12. Decisions for the owner

1. DNT and GPC: not counted at all (recommended), or counted without visitor-days.
2. "Read": the end of the text becomes visible (recommended), plus a minimum time on page
   (for example 20 s), or time only.
3. Protected works: count landing views and aggregated reads of the protected text
   (recommended), or landing views only.
4. Retention of aggregates: 25 months (recommended), or indefinite.
5. Day boundaries: Asia/Kathmandu (recommended) or UTC.
6. Purging without `pg_cron` (recommended), or install `pg_cron`.
7. Text search in migration 15: only if you chose FR-22 level B.

## 13. Owner decisions and amendments (2026-12-13): binding

### Decisions

| # | Decision |
|---|---|
| D1 | Visitors sending DNT or GPC are **excluded completely**: no beacon, and `/v` ignores the request |
| D2 | A "read" is the end-of-content visibility signal. It is an **estimated read**, never presented as proof that a visitor read the whole work |
| D3 | Protected works: landing views and **authorised** aggregate reads, without identifying readers |
| D4 | Aggregates kept 25 months |
| D5 | Days in Asia/Kathmandu time |
| D6 | Clean-up without an extension, **provided expiry stays enforceable when there is no traffic** (see A4) |
| D7 | No body-text search in migration 15 (FR-22 body text is after V1) |

### Amendments to the design

**A1. Wording on the dashboard.**
- "Visitor-days" is explained next to the number: one visitor counted once per day, so the same
  person on three days counts three times. It is never called "visitors" or "unique visitors",
  and no total of unique visitors over a period is shown (it cannot be computed).
- Reads and read-through rates are labelled **"estimated reads"** and **"estimated
  read-through"**, with the definition (the end of the text came into view).
- All counts carry a note that they are estimates (bots without JavaScript are not counted, and an
  open endpoint can be inflated).

**A2. Nothing linked to people.**
- No analytics row, function parameter or log line holds a user id, email, account, access key,
  unlock attempt, search query, protected text or private account field.
- The schema guard (ST-16) checks every analytics column against a deny-list (`ip`, `inet`,
  `user_agent`, `ua`, `user_id`, `email`, `key`, `query`, and types `inet`/`cidr`) and an
  allow-list of the expected columns.

**A3. Authorised protected reads only (unforgeable by direct requests).**
- A `read` for a protected work is accepted only from a signed-in reader whose grant is current
  (`private.can_read_work(work_id)` evaluated inside `record_visit` with the caller's own JWT;
  `/v` forwards the reader's session to the database and nothing else).
- The reader's id is used only for that check and is never stored or passed on.
- Anonymous, ungranted, revoked or outdated-key requests to record a protected read are
  silently ignored. pgTAP and E2E prove each case, including a direct POST to `/v` and a direct
  RPC call with the publishable key.
- Landing-page views of protected works are counted like any public page view (they are public).

**A4. Hashing, cross-day linkage, backups and expiry.**

*Dictionary attacks.* The IPv4 address space is small enough to enumerate, so an unkeyed hash of
an IP address and user agent is reversible by brute force. Therefore:
- `/v` computes the pre-hash as **HMAC-SHA-256 with a server-only secret** (`ANALYTICS_HASH_KEY`,
  32 random bytes in the hosting environment, never in the database, the repository, the client
  or the logs) over the IP address and user agent.
- The database derives the daily identifier as SHA-256 of the **daily random salt** (created in
  the database, never leaving it) and that pre-hash.
- To reverse an identifier, someone would need both the server secret and the day's salt, and
  the salt is deleted after 2 days.

*Cross-day correlation.* A new salt each Kathmandu day; identifiers of different days share
nothing. No identifier is kept beyond 2 days, and no aggregate row holds an identifier.

*Backups.* The salts and daily identifiers are **excluded from every backup** (`supabase db dump
-x private.analytics_salts,private.analytics_visitors`), so a retained backup can never hold them.
The backup workflow checks that the dump contains no rows of those two tables. A restore loses at
most the current day's de-duplication state, which only affects that day's visitor-days count.

*Expiry when nobody visits (D6).* Deletion must not depend on traffic. It is enforced in three
independent places, without an extension:
1. **the nightly Backup job** runs `private.analytics_purge()` before it dumps (daily, whether or
   not anyone visits);
2. every `record_visit` purges when it creates a new day's salt;
3. opening the dashboard purges.

The dashboard shows the age of the oldest salt and turns into a warning if it is over 2 days
(for example because GitHub has paused the scheduled workflow, which it does on public
repositories after 60 days without activity). Fallback, only with your approval: `pg_cron`.

**A5. Infrastructure logging (reviewed in Phase 8, recorded now).**
- **Hosting access logs:** the hosting platform logs requests to `/v` with the client IP, like
  every page request. This is outside the application. Its retention and access are part of the
  Phase 8 hosting decision, together with search URLs (FR-22) and OI-42.
- **Supabase:** `/v` calls the database **server to server**, so the API gateway sees the
  server's address, never the visitor's. Postgres statement logging must not record parameter
  values (migration 14 condition F3, extended to `record_visit`); verified on production before
  launch.
- **Application:** no request logging; `/v` logs nothing about the request.
- **CI:** the accuracy run's log review (section 10) covers the CI database and application logs.

**A6. Claims.** No document or page claims absolute anonymity, or that no consent is needed.
The method is described as it is: pseudonymous daily identifiers that are deleted after 2 days,
and aggregates. Whether consent or a notice is legally required is a Phase 8 question for you,
with the privacy notice, not settled by this plan.

**A7. Measured, not assumed.** In A5 (milestone) the following are measured and reported: the
beacon's size (gzip and raw), `/v` server time, `record_visit` database time, table and index
growth per 1,000 simulated views, and dashboard query times. The estimates in sections 7 and 8
remain estimates until then.

**A8. New environment value.** `ANALYTICS_HASH_KEY` (server-only, read through `src/lib/env.ts`).
Locally and in CI it is a generated throwaway value; on the hosted project you set it in Phase 8.
Without it, `/v` counts nothing (it does not fall back to an unkeyed hash).
