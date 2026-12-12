# Phase 6 (visitor analytics): implementation plan, draft for approval

Status: **draft, 2026-12-12. Not approved; nothing is implemented.** Phase 6 starts only after the
owner approves this plan, and after Phase 5 is accepted.

**Scope** (ROADMAP Phase 6; FR-16, FR-06; ADR-010; NFR-08, NFR-11; ST-16):
- first-party, cookieless, aggregate-only visitor analytics;
- per-publication statistics (views, reads, reactions, comments);
- an administrator dashboard.

**Not in scope:**
- third-party analytics, tracking pixels or scripts;
- cookies or local identifiers;
- fingerprinting beyond a daily, unlinkable count of unique visitors;
- recording search queries (FR-22);
- real-user Web Vitals (a later, separate decision).

## 1. Privacy design

| Rule | How |
|---|---|
| No IP address or user agent stored anywhere (ST-16) | They are used once, in memory, to compute a daily hash, then discarded. No analytics column can hold them (a schema guard checks the column names and types of every analytics table) |
| Uniques are unlinkable across days | Hash = SHA-256(daily random salt ‖ IP ‖ user agent ‖ site). The salt is created in the database on the day's first visit, never leaves the database, and is **deleted after 2 days**. The day's hashes are deleted with it. Afterwards nobody, including the owner and Claude, can link a count to a person |
| No raw event log | Each visit updates the day's aggregate rows directly (`insert … on conflict do update`). Only counts are kept |
| No cookies, no local storage | The beacon carries the page identity only |
| Do Not Track and Global Privacy Control | Recommended: a request with `DNT: 1` or `Sec-GPC: 1` is not counted at all (owner decision 1) |
| Referrers | Host name only (never the path or query). Hosts with fewer than 5 visits a day are grouped as "other" |
| Signed-in readers and the administrator | Counted like anyone else, never by account. The administrator's own visits are excluded (the beacon is not sent on `/admin` or by an aal2 session) |
| Protected works | The landing page counts as a catalogue view. Reads of the protected text (account pages) are counted per work, aggregated, without any reader identity (owner decision 3) |
| Logging | The same condition as migration 14 F3: the visit function's parameters (IP and UA) must never reach database logs. Re-checked on production before launch |

## 2. Architecture (no new dependency, no external service)

- **Beacon:** a tiny inline script in the public layout, within the existing public CSP. After
  the `load` event it sends one `navigator.sendBeacon` POST to `/v`, with:
  - page kind (home, listing, work, chapter, collection, landing);
  - work or collection id, when there is one;
  - locale;
  - referrer host.

  Reading pages send one more beacon when a **read** happens (owner decision 2; recommended:
  the end of the text is reached, or the reader stays 30 s on a chapter or poem). Target:
  ≤ 1 KB, no LCP effect; public pages stay static and cacheable.
- **Intake route** `/v` (Next.js route handler):
  - validates the body with zod (≤ 1 KB, known kinds, UUIDs);
  - ignores bots (no JavaScript means no beacon; known crawler user agents filtered in memory),
    prefetches, DNT/GPC and the administrator;
  - calls `public.record_visit(...)` with the publishable key, passing the IP and user agent
    only as call parameters;
  - always answers `204`, quickly, and sets no cookie.
- **Database (migration 15):**
  - `private.analytics_salts(day, salt)` and `private.analytics_visitors(day, hash)`: deleted
    after 2 days, in the same function (no scheduled job needed);
  - `public.analytics_daily(day, page_kind, work_id, collection_id, locale, views, uniques,
    reads)`;
  - `public.analytics_referrers_daily(day, host, views)`;
  - `public.record_visit(...)`: an invoker wrapper over a definer function, executable by
    `anon`, with a per-hash daily cap (for example 300 views) to blunt inflation;
  - admin-only aal2 reading functions for the dashboard;
  - RLS on every table, schema guards, pgTAP (ST-16 included).

  An anonymous endpoint is by nature open to inflation (DATABASE.md L-3): the cap, validation
  and bot filtering bound it; they don't remove it.
- **Dashboard** `/admin/analytics` (aal2, English):
  - last 7, 30 and 90 days;
  - totals (views, uniques, reads, read-through rate);
  - top works;
  - per-work table with reactions and comments from `work_engagement`;
  - referrer hosts;
  - language split.

  Charts are hand-written SVG, with a table equivalent for every chart (accessible names,
  keyboard, no colour-only meaning), plus CSV export of the aggregates. No chart library.
- **Retention:** aggregates have no personal data, so they are kept 25 months and then deleted
  (owner decision 4); salts and hashes for 2 days.

## 3. Milestones (each CI-green before the next)

| # | Milestone | Content |
|---|---|---|
| A1 | Design check | This plan's open decisions settled. Read definition prototyped on fabricated pages |
| A2 | Migration 15 | Tables, functions, RLS, guards, pgTAP (ST-16, limits, purge, admin-only reads). Review, Backup, **owner applies** |
| A3 | Beacon and intake | Inline beacon, `/v` route, bot, DNT/GPC and admin exclusions; unit tests; E2E: the beacon is sent once after load and changes no cache header or LCP |
| A4 | Dashboard | Admin page, charts and tables, CSV; axe, keyboard, 320 px |
| A5 | Verification | Scripted Playwright traffic on the local stack: counts within ±2% (AC); ST-16 by schema and log review; performance limits unchanged; security review |

**Estimate:** about 1 week of work, plus the owner's migration application.

## 4. Dependencies and owner involvement

- **Before:**
  - Phase 5 accepted;
  - this plan approved;
  - FR-22 basic search shipped or scheduled, so the analytics never touch search queries.
- **Owner:**
  - approve this plan and its decisions;
  - apply migration 15 after its review and a Backup;
  - a short look at the dashboard. Its artistic design is Phase 7.
- **External services:** none. **Costs:** none expected. Storage grows by a few rows per page
  per day (a few MB a year at this site's scale; an estimate).

## 5. Decisions for the owner

1. DNT and GPC: not counted at all (recommended), or counted without uniques.
2. What counts as a "read": reaching the end of the text (recommended), a time threshold, or
   both.
3. Protected works: count landing views and, aggregated, reads of the protected text
   (recommended), or landing views only.
4. Retention of aggregates: 25 months (recommended) or indefinite.
5. Whether to include the optional FR-22 body-text search function in migration 15
   (`docs/plans/fr-22-search.md` section 3).
