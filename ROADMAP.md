# Roadmap & Phased Implementation Plan

> Status: **Phase 1 approved by the owner 2026-12-02** (technical foundation; visual redesign deferred until core features are done). **Phase 2 complete 2026-12-03**: the owner applied the migrations to the dev project and Claude's read-only check passed. **Phase 3 in progress** (plan approved 2026-12-03): milestone 1 (admin sign-in and MFA) implemented; the owner's live TOTP check comes before milestone 2.
> Each phase ends with a review gate: the owner approves before the next phase begins. Acceptance criteria (AC) are measurable and map to the REQUIREMENTS.md IDs.

## Phase 0: Prerequisites (owner actions, no code)

| # | Task | Status (2026-12-02) |
|---|---|---|
| 0.1 | Free disk space on C: | ✅ 17.7 GB free; npm registry, cache and download verified |
| 0.2 | Set git identity for this repo | ✅ Repo-local, GitHub noreply address |
| 0.3 | DB testing strategy without Docker | ✅ GitHub Actions ephemeral stack (ADR-016) |
| 0.4a | Default interface locale | ✅ Nepali (ADR-017) |
| 0.4b | Comment moderation policy | ✅ All comments held (ADR-018) |
| 0.4c | Reaction set | ✅ Loved it · Heartbreaking · Thought-provoking · Beautiful · Emotional (provisional Nepali labels: मन पर्‍यो · मन दुख्यो · सोच्न बाध्य बनायो · सुन्दर · भावुक बनायो) |
| 0.4d | Production SMTP provider | ⏸ Deferred to Phase 5 (authentication), by owner decision |
| 0.4e | Commercial use | ✅ Non-commercial initially |
| 0.4f | PDF downloads | ✅ Configured individually per publication |
| 0.4g | Site name | ⏸ Undecided; placeholder in `src/config/site.ts` |
| 0.5 | Owner approval of plan & stack | ✅ Approved 2026-12-02 |
| 0.6 | Initial docs commit on a branch + push (needs owner OK) | ✅ Committed on `develop` 2026-12-02; ⏳ push awaits the owner (blocked by the tool's permission check) |

**AC:** `node -v` = 26.x, `npm view next version` succeeds, free space ≥ 15 GB, decisions recorded in `docs/adr/`.

## Phase 1: Foundation (≈ 1 week)

Scaffold Next.js 16.4 (TS strict, Tailwind 4, ESLint), folder structure, `.nvmrc`, `engines`, env schema validation (zod, fails fast), Supabase server/browser clients, `proxy.ts` (next-intl + session refresh + security headers), design tokens, fonts, theme script, base layout, error/not-found pages, Vitest + Playwright + axe harness, GitHub Actions CI (typecheck, lint, unit, e2e smoke, secret grep), Dependabot.

**AC**
- `npm run build` passes with 0 type errors and 0 lint errors; CI is green on a PR.
- `/en` and `/ne` render the layout shell; `<html lang>` is correct; the locale switch preserves the path.
- Theme toggle persists across reloads, with no flash of the wrong theme (Playwright screenshot at first paint).
- Security headers present (ST-14), and a missing required env var fails the build with a clear message.
- axe: 0 serious/critical violations on the shell in both themes and both locales.
- Lighthouse (shell): LCP ≤ 1.5 s, CLS ≤ 0.05.

### Phase 1 status: ✅ approved 2026-12-02

| AC / item | Result |
|---|---|
| Build, typecheck, lint, format | ✅ `npm run build` (21 static routes), `tsc` 0 errors, ESLint 0 warnings, Prettier clean |
| Unit tests (Vitest) | ✅ 44 pass: reading time, security headers, message key parity and ICU formatting, token contrast, placeholder labelling, locale digits |
| E2E + axe (Playwright, Chromium desktop 1366 px + Pixel 7) | ✅ 77 pass, 1 skipped by design. Covers locale routing, `lang`, locale switch keeps path, nav + mobile Contents menu (Escape, focus return), skip link, theme persistence and no flash, verse whitespace, no horizontal overflow, headers, 404 |
| axe: 0 serious/critical | ✅ 9 pages × 2 themes, both locales (WCAG 2.2 AA tags) |
| Security headers (ST-14) | ✅ CSP, nosniff, frame DENY, Referrer-Policy, Permissions-Policy, COOP/CORP; HSTS in production only |
| Performance (Slow 4G + 4× CPU, Pixel 7, median of 3) | ⚠️ CLS ≤ 0.033 ✅. LCP 1.46–1.67 s on English/form pages, **2.29 s on `/ne`** (target 1.5 s): the Devanagari variable font (~124 KB) is the LCP text. Initial JS ≈ 166 KB transferred, mostly the Next/React runtime |
| CI workflow | ✅ Written (`.github/workflows/ci.yml`, plus Dependabot); ⏳ runs only once the repo is pushed (needs owner OK) |
| Env schema validation (zod) | ⏸ Deferred to Phase 2: Phase 1 has no required env vars, and zod isn't installed yet |
| Supabase server/browser clients, session refresh in `proxy.ts` | ⏸ Deferred to Phase 2 (no DB use in Phase 1; keeps dependencies minimal) |

**Decisions and notes made during Phase 1**
- `cacheComponents` is on. Every public route is prerendered static. Client islands: SiteNav, LocaleSwitch, ThemeToggle, error boundary.
- CSP allows `'unsafe-inline'` scripts on public pages so they stay static (ADR-013). A nonce-based CSP comes with the admin routes in Phase 3.
- Client Components must not use `useFormatter().number`. Node and Chromium ICU disagree on Nepali digits (१ vs 1), which broke hydration. Use `toLocaleDigits` (`src/lib/i18n/digits.ts`).
- `/` always redirects to `/ne`. There is no cookie or Accept-Language memory (`localeDetection: false`). ADR-017's mention of a cookie should be revisited if the owner wants one.
- Dates are Gregorian only; Bikram Sambat display is a candidate for Phase 4.
- Fonts are trimmed to the Latin + Devanagari subsets and Lora roman only. Lora italic must be loaded on reading pages in Phase 4 (for `em` in prose). Display italics are currently synthesised.
- The site is `noindex` while in preview.

**Open items for the owner**
- Review the draft Nepali UI strings (`messages/ne.json`) and the proposed reaction labels.
- Approve the push of the docs and foundation to a branch (item 0.6). CI first runs then.
- Phase 4 performance work: subset or self-host a smaller Devanagari font for `/ne` LCP, and drop the ICU parser from client islands (pass strings as props) to approach the 120 KB JS budget.

## Open issues register (carried forward; owner instruction 2026-12-02)

Every outstanding performance, accessibility, browser-compatibility and security issue stays here until it is closed. Each one names the phase that closes it.

| ID | Area | Issue | Close in |
|---|---|---|---|
| OI-01 | Performance | `/ne` LCP 2.29 s vs 1.5 s shell target (Slow 4G, 4× CPU); Devanagari variable font ≈124 KB is the LCP element's font | Phase 4 (font subsetting / static weights / `size-adjust` fallback) |
| OI-02 | Performance | Initial JS ≈166 KB vs 120 KB reader budget (React/Next runtime ≈150 KB; `@formatjs` ICU parser ≈12 KB in client islands) | Phase 4 (pass strings to islands as props; measure again) |
| OI-03 | Performance | Lora italic not loaded (cut for weight); display italics are synthesised | Phase 4 (load italic on reading pages only) |
| OI-04 | Browser compat | First CI run (46859430099): Firefox passed; mobile WebKit failed because HSTS/`upgrade-insecure-requests` were sent over plain HTTP (no CSS/JS loaded). Fixed (headers now only on HTTPS deployments), which then surfaced a header overflow at 393 px and skip-link focus in WebKit, both fixed. ✅ **Closed**: CI run 46866141610 passed on Chromium, Firefox and WebKit. Locally only Chromium runs (one worker); Firefox and WebKit are left to CI | Closed 2026-12-02 |
| OI-05 | Browser compat | Node vs browser ICU differ for Nepali digits; client islands must use `toLocaleDigits` (`src/lib/i18n/digits.ts`) | Ongoing rule; lint rule candidate in Phase 3 |
| OI-06 | Security | CSP allows `'unsafe-inline'` scripts on public pages (ADR-013). ✅ The admin area now has a strict per-request nonce CSP (Phase 3 M1) | Public pages: re-evaluate in Phase 7 |
| OI-07 | Security | `next-intl` transitive install scripts (`@swc/core`, `@parcel/watcher`) not explicitly approved by npm | Phase 7 (supply-chain review) |
| OI-08 | Accessibility | Nepali UI strings and reaction labels are drafts/provisional (`docs/i18n/ne-ui-review.md`) | Owner review; before launch |
| OI-09 | Accessibility | Screen-reader pass (NVDA + TalkBack) not yet done; only axe automated checks | Phase 4 |
| OI-10 | Tooling | ESLint 9 is deprecated. ESLint 10 (Dependabot #6) passes lint, typecheck and E2E in CI | Owner approves #6 |
| OI-11 | i18n | Dates are Gregorian only (no Bikram Sambat); `/` always goes to `/ne`, with no remembered locale (ADR-017 mentions a cookie) | **Deferred to after V1 (owner, 2026-12-07)**: Bikram Sambat dates and a remembered visitor language. Nepali-default routing unchanged |
| OI-12 | Design | Major visual/artistic redesign deferred by owner until core functionality is complete | After Phase 6 |
| OI-13 | SEO | Site is `noindex` during preview | Phase 7 |
| OI-14 | Tooling | `next dev` logs "Could not validate `instant`" for the catch-all 404 route (`[...rest]` calls `notFound()` under Cache Components). Dev-only; 404 renders correctly and production E2E passes | Phase 3 (revisit catch-all with `unstable_instant` / not-found handling) |
| OI-15 | Security | Database security is verified only in CI: no local Postgres (ADR-016). ✅ The Phase 2 pgTAP suite (169 assertions) passes in CI (Database run 46875889386). ✅ After the apply (2026-12-03) the read-only check found the hosted schema identical to what CI tested (migrations, RLS, policy counts, grants, buckets, types). The suite itself never runs against the hosted project, by design | Closed 2026-12-03 |
| OI-17 | Accessibility | The mobile Contents menu needs JavaScript to open (it can't open before hydration or with JS off). Tests now wait for hydration (`data-ready`) | Phase 4: consider a native `<details>` disclosure enhanced by JS |
| OI-18 | Security | HSTS and `upgrade-insecure-requests` are sent only when `VERCEL=1` or `NEXT_PUBLIC_SITE_URL` is https. A non-Vercel HTTPS host must set the https site URL | Phase 7: check headers on the real domain; consider HSTS `preload` |
| OI-19 | Tooling | TypeScript 7 is blocked: typescript-eslint doesn't support it (Dependabot PR #4 failed lint). Dependabot now ignores TypeScript majors | When typescript-eslint supports TS 7; remove the `ignore` in `.github/dependabot.yml` |
| OI-20 | Tooling | Dependabot PRs #3, #5 and #6 await the owner's approval (reviewed 2026-12-02, see the Phase 2 status). #1, #2 and #4 were closed by Dependabot | Owner decision |
| OI-21 | Security | Comment/reaction rate limits count existing rows: delete-and-reinsert churns writes, parallel requests can briefly exceed the limit (SR2-04, Low) | Phase 5: server-side limiter in the comment/reaction actions; CAPTCHA on sign-up |
| OI-22 | Security | Public media rows expose `private_path` (location in the private bucket; bucket stays admin-only) (SR2-05, Low) | ✅ **Resolved 2026-12-04: migration 10b applied by the owner and verified read-only** (anon/readers denied `private_path`, `filename` through the API, 42501; column privileges checked): column privileges, so `anon` and readers cannot select `private_path`, `filename`, `sha256`, `original_id` or `work_id`; the admin reads them through `admin_media_details`; tested in pgTAP 080. Closed |
| OI-16 | Security | Hosted Auth settings (password policy, email confirmation, MFA, hook) are mirrored by hand from `supabase/config.jsonc`. The owner set all of them on 2026-12-03 and confirmed the hook is enabled in the dashboard; the read-only MCP can't read Auth settings | Phase 3: prove them by behaviour (OI-25) |
| OI-23 | Security | Advisor WARN `auth_leaked_password_protection`: HaveIBeenPwned checks need the paid Pro plan. Mitigated by the 12-character mixed-case-and-digits rule. **Accepted by the owner 2026-12-03** | Phase 7: enable if the project moves to a paid plan |
| OI-24 | Performance | Advisor INFO `unused_index` ×23: expected on an empty database with no traffic; every index is deliberate (FKs, public listings, search, moderation queue). **Accepted by the owner 2026-12-03**; do not drop | Phase 7: re-run the advisor after real traffic; drop only indexes still unused then |
| OI-25 | Security | Access-token claims and MFA enforcement are tested only in the database (pgTAP with simulated JWTs). The real hook output and a real aal1→aal2 step-up have not been exercised end to end | **Phase 3 AC** (below): owner's live sign-in checks + E2E against the local stack in CI |
| OI-26 | SEO / correctness | An unknown or unpublished public address (work, chapter, collection) shows the localised not-found page with **status 200**, not 404: with Cache Components the prerendered layout shell is streamed before the page can call `notFound()` (Next.js 16.4 documents this; `instant = false` and `generateStaticParams` do not change it, both tested 2026-12-03). The page is `noindex` and `Cache-Control: no-store` and contains no content, so nothing unpublished is exposed, indexed or cached (asserted in `e2e-auth/publishing.spec.ts`). Options: (a) accept (search engines treat a noindex not-found page as a soft 404); (b) a lookup in the proxy before rendering (real 404, but one uncached database request per reading-page view and per-request work in a path that is otherwise cookie-less and cacheable); (c) revisit with Phase 4's reading layouts | ✅ **Resolved 2026-12-09 (Phase 4 R1, commit abe5cb4):** the proxy checks a work, chapter or collection as `anon` (RLS decides) before the partially prerendered page streams, and rewrites a missing address to the static not-found route, giving a real 404 (`src/lib/reading/public-address.ts`). **Known limitation:** after unpublishing, the content disappears at once, but the status may stay 200 for up to 5 s (the proxy caches only "exists", for 5 s per server instance). If the lookup fails, the page renders its own not-found page, so nothing unpublished is ever shown. Evidence: CI 47672567928, Admin auth 47672567868 (unpublished and trashed addresses: 404 within 10 s), 8 unit tests |
| OI-27 | Content fidelity | Found in the M4 live check (2026-12-03): (1) the public pages collapsed spaces and tabs in ordinary paragraphs that the editor showed and stored; (2) pasting outside Verse silently turned line breaks into paragraphs and dropped blank lines | **Fixed 2026-12-03 (owner-approved):** text is shown exactly as stored everywhere (owner chose "show as stored"; collapsing in the editor would store U+00A0 instead of typed spaces); a paste that could lose formatting asks first (keep as Verse / paste as prose / cancel). CI: `paste-formatting.test.ts`, `e2e-auth/verse-paste.spec.ts` (real clipboard, both choices, cancel, undo, autosave, keyboard, phone size, measured rendering in editor, preview, /ne, /en). **Closed 2026-12-03:** the owner's repeat of M4 step 1 passed (10 checks plus the optional direct Verse paste); read-only check: one Verse block, byte for byte, NFC, draft equal to the published snapshot |
| OI-28 | Test reliability | `e2e-auth/autosave.spec.ts` "unsaved writing survives a crashed tab" failed once (run 47093047672: the crash line had been saved) and passed unchanged on the next runs. Likely a race the test itself describes: leaving the page may let the editor see the connection return and save before the check | Investigate later (e.g. block the save request at the network layer instead of offline emulation); until then a failure of only this test is re-run once and reported, never ignored Recurred in Admin auth run 47129129937 (2026-12-03, unrelated change) |
| OI-29 | Usability / accessibility | Found in the M4 live check, step 4 action 6 (2026-12-03): the chapter and collection ordering controls changed size and place (each arrow was a separate form whose message stretched it and wrapped the row), old and duplicate messages stayed under the buttons, the pressed arrow was disabled while saving (browsers drop focus from a disabled button) and nothing restored focus, and moves at the ends were offered but did nothing ("already at the end of the list" for the top row too). | **Fixed 2026-12-04 (owner-approved):** one shared component `src/features/publishing/ReorderList.tsx` for chapters and collections: fixed 44 × 44 px arrows in the same place on every row (beside the title on wide screens, beneath it on narrow ones), titles wrap in their own column, one message area below the list (status, or alert for errors), one request at a time, focus kept on the moved item (opposite arrow at an end), unavailable moves marked `aria-disabled`, the shown order always reloaded from the database (also after a failure). Trash keeps its confirmation; Remove is unchanged. Tests: `reorder.test.ts` (unit), `e2e-auth/reorder.spec.ts` (each list separately: layout at 1280 and 390 px with long Nepali and English titles, keyboard focus, ends, rapid presses, network failure, vanished item, unchanged content, axe). CI green at `b35b790`: CI run 47134434909 (unit tests; 206 E2E passed, 2 skipped), Admin auth run 47134434776 (55 passed, including the 15 new reorder tests). **Closed 2026-12-03** after the owner's repeat of action 6 (stable aligned controls, both directions, keyboard focus correct; final order and public pages verified read-only). Collections confirmed manually 2026-12-04 (step 5 action 5): ends dimmed, Enter moved the poem to position 1, focus on its ↓, controls stable, one message |
| OI-30 | Audit | Moving a chapter (`move_section`) or a work within a collection (`move_collection_item`) writes **no audit entry**: the `work_sections` audit trigger records only status changes and `collection_items` is audited on insert and delete only, and each swap overwrites the rows' change time. A read-only check therefore cannot show how many moves happened (M4 step 4 action 6). | ✅ **Resolved within the approved scope 2026-12-04: migration 10b applied by the owner and verified read-only** (helper bodies identical to the reviewed migration): `section.moved`, `collection.item_moved` and `manga.page_moved`, written in the same transaction as the swap by private definer helpers, so no API caller (not even the admin) can fabricate an entry; identifiers and positions only; no entry for no-ops or failures; tested in pgTAP 080. Limitation: direct table updates of `position` by the admin are not audited. Closed; the direct-`position` limitation continues as OI-33 (Tier 2, M6) |
| OI-31 | Caching (development server) | Found in the M4 live check, step 5 action 4 (2026-12-03): after `live-m4-poem` was published, its public page stayed "not found" and both series pages omitted it. **Verified:** the poem is published (version 2 = draft, published text exact); anonymous API requests (publishable key, RLS) return it and the series with both works in order, so RLS and data are correct; after each of the four publishes (History: 15:41:29, 15:43:05, 15:43:43, 15:48:17 UTC; one `work.status` audit entry, the three repeats of the same version add History only) the cache-expiry step ran (its membership lookup is in the API log); yet from 15:41 UTC no public page read the database although pages were requested, so the `next dev` server (running since 12:36 UTC) kept serving cached results. `next dev` bypasses server caches for requests with `Cache-Control: no-cache`, so Claude's earlier browser-based visitor checks (steps 3–5) read fresh data and did not test the cache; the owner's own checks did. **Unconfirmed hypothesis:** the dev server reloaded server code (Fast Refresh, about 14:49–15:00 UTC, while the OI-29 fix was being written in the same folder) and afterwards ignored `updateTag`; every invalidation seen working happened before that reload. Not OI-26; no security impact. Production builds are covered by `e2e-auth/public-cache.spec.ts` (warmed caches, plain requests): **all 7 tests passed** in Admin auth run 47144743237 (62 passed in total), so on a production build publishing, republishing, unpublishing, Trash, restore and reordering all reach cached public pages in both languages, and nothing unpublished or trashed stays visible. | **Visibility resolved 2026-12-04 by restarting the dev server; root cause unconfirmed, kept open for monitoring.** Before the restart (process 27764, started 12:36:25 UTC, still running at the owner's first report of correct pages), plain requests still showed the outdated pages for `/ne` and `/en` series and `/ne` poem, while `/en/works/live-m4-poem`, never cached before publication (only cache-bypassing requests had loaded it), was correct: results cached before the publication were not expired. After the restart (process 23360, 00:56:21 UTC) all four pages were correct with plain requests, with no database change (poem version 2 = draft, four publish entries kept; story version 48). The Fast Refresh hypothesis is still **unconfirmed**. On the restarted server, a series order change reached already-cached `/ne` and `/en` series pages at once (step 5 action 5, owner's normal reloads and Claude's plain requests). Owner decisions 2026-12-03: restart the dev server (no data change, no republish), add the production regression tests, runbook rules (restart after code changes, no code changes during a live check, plain requests for visitor checks). A dev-server reload reproduction job is deferred: reconsider if this recurs or a production test fails |
| OI-32 | Tests (E2E timing) | Admin auth run 47256064542, attempt 1 (2026-12-04): `e2e-auth/reorder.spec.ts` "layout is stable with long titles (desktop)" measured the chapter list's page position (605 px) before the work's editor island had mounted above it, then 1225 px after a move; the 620 px difference is the editor's height. Row layout and controls were identical (`checkLayout` passed). The re-run of the failed job passed (attempt 2: 63 passed). Not caused by migration 10 (the page reads no new data). | ✅ **Fixed 2026-12-04 (owner-approved):** `open()` also waits for the editor (`[data-ready] .literary-editor-content`) before the first measurement; assertion and tolerance unchanged, no sleeps (commit 7a07e6b). Admin auth run 47259177815: 63 passed on the first attempt; CI run 47259177903: 170 unit, 206 E2E passed, 2 skipped. Watch for recurrence |
| OI-33 | Security (permissions, Tier 2) | The aal2 administrator session can still write existing M4 publishing columns directly through the Data API, bypassing the controlled functions: `work_sections.position, status, title, published_doc, reading_minutes, published_at, deleted_at, part_id, cover_media_id`; `collection_items.position`; `works` status, snapshot and schedule columns; `work_revisions` (insert, including forged `reason`). Direct writes skip version checks and (for positions) the move audit; status and snapshot changes are still audited by the M4 triggers. Review F9 and section 4 of `docs/security/m5-migration-10-review.md`. **Not an M5 blocker (analysed 2026-12-04):** under Tier 1 the published manga edition, media identity, chapter ownership and import confirmation cannot be written directly; a direct `status` flip can only re-expose an edition that was itself confirmed and published through the controlled function, and is audited as `section.status`; media servability follows that edition, never the draft. | ✅ **Resolved 2026-12-07: migration 11 applied by the owner and verified read-only** (direct insert/update revoked; writes only through audited functions; pgTAP 090) |
| OI-34 | Security (M5 implementation requirements) | Items from the migration 10 re-review that only application code can close (`docs/security/m5-migration-10-review.md` 9.2–9.5, 10.1): **N1** uploads must set `cacheControl: no-cache`, and the actual Storage response headers must be verified; **N2** the server checks magic bytes, and the route sends `nosniff` (Storage downloads to be verified); **N4** `media-public` private in M6 (empty and unwritable meanwhile); **N5** measure the per-object storage policy cost; **R1** the importer builds `media` on the server; **R2** HTML/SVG originals only as `attachment`/sandboxed viewer, `private, no-store`; **R3** done in the database (route test pending); **R4** verified 2026-12-04 (only `public`, `graphql_public`; GraphQL disabled), re-check before deployment; route caching `private, no-cache` plus `ETag` with re-check before `304` and on every `Range` request (owner decision 2026-12-04). | ✅ **Closed 2026-12-07** (`docs/security/phase-3-review.md` section 3; R1 assertion passed in Admin auth 47670714641): N1, N2, R1–R3 by integration tests; N4 by migration 11; N5 measured; R4 re-checked (re-check on the production project before deployment, Phase 7) |
| OI-35 | Backups (log hygiene) | The Supabase CLI's `--db-url` deprecation warning prints the project reference into the public Backup run logs (3 lines per run since at least run 47082795361). Not a credential; already public in the site's Supabase URL (review 10.4, B1) | ✅ **Fixed 2026-12-04 (owner-approved, commit c0f0def):** `--remote=<url>` replaces `--db-url`, and the reference is also masked; credential-hiding test extended. Hosted Backup run 47310634239 and drill 47310604016: no reference, host or credential in the logs |
| OI-36 | Integrity (structure) | Reordering parts (`movePart`, `src/features/structure/actions.ts`, M5 plan 2.4) is not atomic: positions are unique per work and the admin may update only `position, slug, title, cover_media_id` (Tier 1), so a swap is three separate updates through a free position. If a request fails part-way the part may stay at the end (the action tries to put it back); no content is lost and nothing becomes public. Part moves are also not move-audited (OI-33 covers direct `position` writes). | ✅ **Resolved 2026-12-07: migration 11** (`move_part`, one transaction, `part.moved` audit; verified read-only) |

## Phase 2: Data model & security core (≈ 1–1.5 weeks)

Migrations for enums, profiles, settings, user_roles, works + drafts, sections + drafts, manga pages, collections/series, media, revisions, comments, reactions, reports, engagement counters and audit, plus all RLS, helper functions, the access-token hook, storage buckets and policies. Supabase server/browser clients, proxy session refresh, env validation, auth guards, CI database job, backup workflow and runbooks. **Claude writes and tests the migrations; the owner applies them** (MCP is read-only).

**AC**
1. CI `Database` workflow (`database.yml`) green: all 7 migrations apply from scratch; `supabase test db` passes with positive **and** negative tests for every policy; ST-01 to ST-07 and ST-13 pass; `db lint` clean.
2. Structural guards pass: RLS + a policy on every table, no exposed SECURITY DEFINER functions besides the hook, pinned `search_path`, every FK indexed.
3. Draft/published separation proven: readers and aal1 admins can't read drafts; editing a published work's draft changes nothing public until republished; verse whitespace survives publishing byte-for-byte.
4. Env validation: `next build` fails with a clear message when Supabase settings are missing or a secret key is used; dev and typecheck only warn (unit tested).
5. Supabase clients: server client uses `getClaims()` (never `getSession()` on the server); the proxy refreshes sessions only when an auth cookie exists; anonymous public pages stay static.
6. After the **owner** applies the migrations: Supabase security and performance advisors report 0 lints (checked by Claude via the read-only MCP), and `database.types.ts` is generated from the dev schema, committed and kept in sync by CI.
7. Admin bootstrap documented (one-off SQL, audited); admin rights require aal2 in the database (ST-04). TOTP enrolment UI and its E2E test move to Phase 3, which first needs a sign-in screen.
8. Backup workflow and restore runbook exist; the first backup runs once the owner adds the two secrets; restore drill before launch (Phase 7).

### Phase 2 status: ✅ complete 2026-12-03 (applied to the dev project by the owner; verified read-only)

| Item | Result |
|---|---|
| Migrations (7 files, `supabase/migrations/`) | ✅ Apply cleanly from scratch in CI (run 46866141610, commit 353be96) |
| pgTAP (6 files, 169 assertions) | ✅ All pass in CI (ST-01 to ST-07, ST-13; Database run 46875889386 on 431cd87). First run failed on a collation error in a test (fixed in 8c97e96, no policy changed) |
| Security review | ✅ `docs/security/phase-2-review.md`: 8 modules, no High findings; 1 Medium (avatar storage quota) and 2 Low fixed with 15 regression assertions; 2 Low accepted (OI-21, OI-22) |
| `db lint` | ✅ "No schema errors found" at warning level |
| Cross-browser E2E | ✅ 158 passed, 2 mobile-only skips (Chromium, Firefox, WebKit) in CI run 46866141610 |
| `supabase/config.jsonc` | ✅ 12-char passwords, email confirmation, TOTP MFA on, token hook, unused services off |
| Env validation (`src/lib/env.ts`) | ✅ 8 unit tests; build fails without config (verified locally) |
| Supabase clients + proxy refresh + auth guards | ✅ `src/lib/supabase/*`, `src/lib/auth/*`; 5 unit tests for claim parsing and admin checks |
| Phase 1 regression | ✅ typecheck, lint, format, 57 unit tests, production build, 77 E2E + axe pass with the Phase 2 wiring |
| Backups | ✅ `.github/workflows/backup.yml` (inactive until secrets) + `docs/runbooks/backup-restore.md` |
| Apply procedure | ✅ `docs/runbooks/apply-phase-2-migrations.md` |
| CI cost | ✅ Database tests moved to `database.yml` (runs only on database changes); docs-only changes skip CI; Dependabot monthly, grouped, 7-day cooldown; local Playwright limited to one worker |
| Dependabot PRs | After the config change Dependabot regrouped them. **#3** React 19.3.0→19.3.1: CI green (all browsers) and passed locally. **#5** (replaces #1, #2) checkout 5→7 + upload-artifact 4→7: compatible by review (we don't use `pull_request_target`; same inputs; Node 24 runtime), but GitHub started no CI run for it; needs `@dependabot rebase` to get checks. **#6** (replaces #4) ESLint 9→10 alone: CI green. #4's TypeScript 7 is incompatible (typescript-eslint) and now ignored. **None merged; awaiting owner approval** |
| Generated types | ✅ `src/lib/supabase/database.types.ts` from the CI-migrated schema; clients typed; CI fails if it drifts from the migrations |
| Hosted dev project (read-only check, 2026-12-03) | ✅ 7 migrations in order; RLS on 17/17 public tables; 44 table + 4 storage policies (= migrations); anon has `SELECT` only on the 7 public-content tables; `comments.moderated_by` not granted to readers; 0 definer functions without a pinned `search_path`; no function executable by `PUBLIC`; hook executable only by `supabase_auth_admin` (+ owner); 3 buckets with the migrated limits; 1 confirmed user with a trigger-created profile; 0 anonymous users; hosted types = committed types (138 columns, 4 functions, 9 enums) |
| Admin bootstrap | ✅ One `admin` row for the owner's confirmed account; audit log holds exactly one `role.insert` entry (actor empty because the SQL Editor has no signed-in user, as designed). No MFA factor enrolled yet, so the account has no admin rights until Phase 3's TOTP enrolment |
| Advisors | ✅ Accepted by the owner: security 1 WARN (leaked-password protection needs the Pro plan, OI-23); performance 23 INFO unused indexes on an empty database (OI-24; 22 after M1). No other findings |
| New dependencies | `@supabase/supabase-js` 2.120.0 (MIT, 686 KB unpacked, updated 2026-11-30), `@supabase/ssr` 0.12.7 (MIT, 324 KB, 2026-09-08), `zod` 4.6.7 (MIT, already transitive), `server-only` 0.0.1 (MIT, empty marker). All pinned exactly |

#### Acceptance criteria check (2026-12-02, Database run 46872156782 and CI run 46872156798 on d92ef9a)
| AC | Result | Evidence |
|---|---|---|
| 1. Database CI green | ✅ | All 7 migrations apply from scratch; `supabase test db`: 6 files, **169/169** assertions (run 46875889386); ST-01 to ST-07 and ST-13 each have allow and deny cases; `db lint` (warning level): no errors. Per-policy coverage is checked by review, not by an automated tool |
| 2. Structural guards | ✅ | `010_schema_guards`: RLS and a policy on every table; only the hook is SECURITY DEFINER in `public`; anon executes nothing in `public`; every definer pins `search_path`; every FK indexed; anon has no rights on draft tables |
| 3. Draft/published separation | ✅ | `030_content`: anon, readers and aal1 admins can't read drafts; draft edits invisible until republished; verse whitespace, tabs and blank lines preserved byte-for-byte |
| 4. Env validation | ✅ | 8 unit tests (`src/lib/env.test.ts`): missing config fails production builds, development only warns, secret keys rejected |
| 5. Supabase clients | ✅ | `getClaims()` only, no `getSession()` in `src/`; 5 proxy unit tests (refresh only with an auth cookie, no-store headers), mutation-checked; build table shows public pages static (○) |
| 6. Advisors and types | ✅ With accepted exceptions | Types: hosted schema matches the committed file. Advisors (2026-12-03): 1 WARN (plan-gated, OI-23) and 23 INFO (empty database, OI-24), both accepted by the owner |
| 7. Admin bootstrap, aal2 | ✅ | Bootstrap SQL in the apply runbook; `050`: granting admin is audited, the audit log is append-only; ST-04: aal1 admins have no rights. TOTP UI is Phase 3 by design |
| 8. Backups | ✅ Prepared | `backup.yml` and the restore runbook exist; the first backup waits for the owner's two secrets; restore drill in Phase 7 |

**Verdict:** ✅ **Phase 2 complete (2026-12-03).** The owner applied the migrations per `docs/runbooks/apply-phase-2-migrations.md`, set the Auth settings and bootstrapped the admin role; Claude's read-only check matched CI. Carried into Phase 3: OI-22, OI-25.

**Design changes from the Phase 0 plan** (recorded as ADR-020 to ADR-023): drafts in separate tables; `series` merged into `collections` (`kind`); reactions private with public totals in `work_engagement`; reader preferences split into `profile_settings`; rate limits counted from existing rows (the `rate_limits` table was dropped); analytics tables deferred to Phase 6.

## Phase 3: Authoring (≈ 2 weeks)

Admin dashboard shell, TipTap editor with literary nodes (verse/stanza, epigraph, section break, footnote, figure), content schema validation, autosave with optimistic concurrency and IndexedDB backup, revisions, publish/unpublish/schedule/soft-delete, collections and series management, media upload pipeline (signed upload, sniffing, sharp variants, promotion to the public bucket), PDF upload, audit log.

**AC**
- Autosave: after typing stops, "Saved" appears within ≤ 3 s at p95 (local); killing the tab loses ≤ 5 s of typing (NFR-06, E2E journey 4).
- Verse with leading spaces, blank-line stanzas and `।`/`॥` round-trips byte-identical (golden tests).
- Editing a published work does not change the public page until republish.
- ST-09, ST-10 and ST-12 pass; uploads > 4.5 MB succeed via the signed URL.
- The editor bundle is absent from reader routes (bundle analyser check).
- **Access-token claims (OI-25):** a signed-in session's JWT carries `user_role: "admin"` only for the admin and no `user_role` for a reader; revoking the role removes admin rights on the next query even while the old token still carries the claim (the database reads `user_roles`, never the claim).
- **MFA enforcement (OI-25):** an aal1 admin session is redirected to TOTP enrolment/verification and every admin action fails; after a TOTP step-up (aal2) the same actions succeed; ST-08 passes (anon and readers get no admin page or action). Tested by E2E against the local Supabase stack in CI and confirmed once by the owner on the dev project.

### Phase 3 plan (approved by the owner 2026-12-03)
Six milestones, each committed and CI-green before the next: **M1** admin sign-in and MFA · **M2** content schema and editor · **M3** drafts, autosave, revisions · **M4** publishing · **M5** media pipeline · **M6** hardening and review. Owner reports after M1, M3 and M5; the owner verifies M1 live before M2 starts.

**Owner decisions:** TipTap 3 open-source packages and `sharp` approved, subject to licence, maintenance, compatibility and bundle checks at the time they are added; Supabase's own TOTP QR image is used (no `qrcode` package). Admin interface English-only; the editor must fully support Nepali and English literature. Scheduled publishing deferred ("Later"). Test texts are clearly labelled placeholders; the owner's own literature is used for the fidelity review later (Phase 7). Dependabot updates, site name, licence and the final Nepali translation review are deferred. **Backups must be configured and a backup verified before real literature is stored** (needs the owner's two secrets, `docs/runbooks/backup-restore.md`).

**Additional owner requirements (2026-12-03) and where they land:**
| Requirement | Decision |
|---|---|
| Manual save alongside autosave | M3 |
| Visible word count; distraction-free writing mode | M2 |
| Publication preview before publishing | M4 (admin-only preview rendered by the same allow-listed renderer as the public page; the full reader layouts arrive in Phase 4) |
| Reorder poems in collections, chapters (sections) and manga pages | M4 (collections, sections), M5 (manga pages); keyboard-operable move up/down, not drag-only |
| Preserve Nepali characters, punctuation, indentation, blank lines and stanzas | M2/M3 golden round-trip tests (already a Phase 3 AC) |
| Export original writings in a portable format | M4: per-work export of the document JSON plus a plain-text rendering that keeps verse exactly. A whole-site archive (all works plus media) is **deferred to Phase 7**, alongside the backup restore drill |
| Manga formats, layers, structure and originals (FR-24 to FR-27, SR-14; owner, 2026-12-03) | M5: storage, upload, processing, sandboxing, admin authoring and secure preview of image, PDF and interactive HTML manga, SVG and speech-bubble/caption layers, parts/chapters/covers, original-file preservation and export. Public manga reading pages (full reader: swipe, keyboard, RTL, preloading) are Phase 4; M5 provides a minimal reader to verify them. Detailed plan: `docs/plans/phase-3-m5-media-and-manga.md` (proposed 2026-12-03, awaiting the owner's approval; FR-28 HTML manga import, NFR-11 self-hosted fonts) |
| Individual PDF download permissions | M5: `pdf_download_allowed` editable per work (column exists since Phase 2); the viewer enforces it in Phase 4 |
| Local draft recovery protected from other accounts on the same browser, and cleared safely | M3: recovery copies are bound to the signed-in admin, encrypted at rest in IndexedDB, and cleared on sign-out, on a different user signing in, and after a confirmed server save. Design recorded as an ADR in M3 |
| CI also runs when shared dependencies or database policies affecting authoring change | Done in M1: `admin-auth.yml` also triggers on `package*.json`, `supabase/migrations/**` and `supabase/config.jsonc` |

### Phase 3 status: ✅ complete 2026-12-07
All six milestones complete; final review `docs/security/phase-3-review.md`. Open risks carried forward: OI-26 (resolved in Phase 4 R1, 2026-12-09), OI-23, OI-06, OI-28. **Release gates not satisfied:** Option B hosted database and media restoration (before launch and before any valuable original), OI-26 before any deployment.

| Milestone | Status |
|---|---|
| M1 admin sign-in and MFA | ✅ **Complete 2026-12-03**: CI green, owner's live check and Claude's read-only check passed (below) |
| M2 content schema and editor | ✅ Complete 2026-12-03: CI green (CI run 46899670525: 119 unit, 206 E2E passed, 2 skipped; Admin auth run 46899670396: 8 passed, including the editor round-trip) |
| M3 drafts, autosave, revisions | ✅ **Complete 2026-12-03**: CI green (Database run 46910599823: 209 pgTAP assertions; CI run 46917704558: 137 unit, 206 E2E passed, 2 skipped; Admin auth run 46917704266: 17 passed); migration 8 applied to dev by the owner and verified read-only by Claude (below). The owner ran the live editor check on 2026-12-03 and reported all steps matched (below) |
| M4 publishing | ✅ **Complete 2026-12-04**: owner's live check, all 6 steps passed, and Claude's final read-only verification agreed; export draft-leak regression test added (Admin auth run 47246303922: 63 passed; CI run 47246303912 attempt 3: 206 E2E passed, 2 skipped). Open items OI-26 (Phase 4, before deployment), OI-28, OI-30 and OI-31 do not block M4 (`docs/runbooks/m4-live-check.md`, which also holds the outstanding M3 two-tab conflict step). Migration 9 applied to dev by the owner and verified read-only (Database run 46926657095: 325 pgTAP assertions). Code CI-green: CI run 47014955856 (156 unit; 206 E2E passed, 2 skipped); Admin auth run 47014955100 (26 passed, including the 9 publishing tests). Open decision OI-26 (status code of unknown public addresses) |
| M5 media, PDF, manga | ✅ **Complete 2026-12-07** (owner acceptance, `docs/runbooks/m5-owner-acceptance.md`). Migration 10 applied 2026-12-04 and verified read-only; uploads and media route, HTML/SVG importer (owner-accepted 2026-12-05), reader core and structure, image and PDF pages, manga revision restore, export with media files, media backup of originals and derived files with typed restore. Automated: Admin auth 47655494852 (92/92), CI 47656389601, Backup restore test 47656389548, drill 47656389484. Owner acceptance: Part A A1–A11 passed (A8 after the work itself was published; no defect), Part B: hosted Backup 47663942117 (30 media files: 9 originals, 21 derived, all matching), decrypted with the owner's key, 31 files verified. **Release gates carried forward:** option B, a full hosted restoration of the database **and** media, mandatory before launch; no valuable original literary file (including the Dui Dhukur originals) is uploaded until it passes; checksum checks and the fabricated CI restore are not a hosted restoration. Open items: OI-26 (Phase 4), OI-33, OI-34, OI-36 (M6). Deferred: public cover display (Phase 4) |
| M6 hardening and review | ✅ **Complete 2026-12-07** (Admin auth 47670714641: 92/92). Migration 11 (`20261207120000_m6_hardening.sql`) **applied by the owner and verified read-only** (55/55 function bodies identical, privileges, triggers, reading direction, `media-public` private, counts and audit unchanged, types equal, no new advisor finding). Post-migration Backup 47669924291 ✅ (30 media files matching). OI-34 closed with tests; final review `docs/security/phase-3-review.md` (no High/Medium finding; R1 test and editor-bundle guard added). CI 47670714720 ✅ (incl. the editor-bundle guard). Runbook `docs/runbooks/apply-m6-migration-11.md` |

**M1 live verification (2026-12-03).** The owner enrolled an authenticator on the dev project and reached the dashboard, which showed: administrator role confirmed; `aal2`; role claim `admin`; methods `totp`, `password`; recent activity `role.insert` on `user_roles`. The owner also tested sign-out, sign-in again, rejection of a wrong code and acceptance of the right one. Claude's read-only check (Supabase MCP) agreed: exactly one **verified** TOTP factor and no unverified ones; three MFA challenges (enrolment and sign-in verified; the wrong code left unverified); the audit log and `user_roles` unchanged (one `role.insert`, one admin); security advisor unchanged (only the accepted OI-23 WARN); performance advisor now 22 unused-index INFO (OI-24; `audit_log_created_at_idx` is now used by the dashboard). One leftover **aal1** session (password only, from the wrong-code test) still exists; it grants nothing (every admin read and write needs aal2) and ends when it expires or on the next sign-out. Recommended: sign out once in that browser.

**M1 delivered**
- `/admin` area (English, own root layout, never indexed or cached): sign-in, TOTP set-up with Supabase's QR code, TOTP challenge on later sign-ins, sign-out, a dashboard showing the verified session (aal, role claim, methods) and recent audit entries read through RLS.
- No sign-up or password reset in the admin area. Sign-in errors are generic (only rate limiting is distinguished). Signed-in readers are refused and signed out.
- Optimistic gate in `src/proxy.ts` from verified claims (signed out/reader → sign-in, aal1 admin → MFA); every page and action re-checks with `checkAdminSession()`, which also requires the database role (`user_roles` is visible only to an aal2 admin under RLS), so revocation applies on the next request.
- TOTP enrolment only while no factor is verified; replacing a factor needs the dashboard (`docs/runbooks/admin-mfa.md`).
- Strict per-request nonce CSP on `/admin` (no `'unsafe-inline'` scripts, `'strict-dynamic'`, `base-uri 'none'`); the admin routes render fully at request time (`instant = false` + `connection()`), because a prerendered shell can't carry a nonce. Public pages keep the static policy and stay prerendered.
- **Bug found and fixed:** the proxy matcher was written with a single backslash (`"…|.*\..*"`), which a JavaScript string turns into `.*..*` (any path), so since Phase 1 the proxy ran only on `/` and the Phase 2 session refresh never ran on other pages (its unit tests called the function directly). Fixed; next-intl's locale cookie is turned off (`localeCookie: false`, consistent with OI-11) so public pages stay cookie-free and static, which E2E now asserts.
- Tests: 26 new unit tests (admin gate, nonce CSP, schemas, claims refresh, RFC 6238 TOTP helper); `e2e/admin.spec.ts` (gate, forged token, headers, CSP without violations, generic errors, axe) on all CI browsers; `e2e-auth/admin-auth.spec.ts` in the new **Admin auth** workflow against the local Supabase stack: reader refused, aal1 admin held at MFA with **no rows** from RLS using its real token, enrolment → aal2 with `user_role: admin` and `amr` totp, sign-out, wrong-code rejection, and revocation taking effect while the old token is still valid.

**M2 delivered (2026-12-03)**
- Literary document model (ADR-025) in `src/lib/content/doc/model.ts`: one zod allow-list shared by the editor and the server. Verse is a single text block that keeps every space, tab, line break and blank-line stanza; the only change ever made to text is NFC. Rejected, never cleaned: unknown nodes, marks or keys; unsafe links; control characters; oversize documents (ST-12).
- TipTap 3.35.1 editor (`src/features/editor/`) with custom nodes only (no StarterKit): paragraph, heading, verse, epigraph, dedication, pull quote, section break, hard break, footnote; bold, italic and link. Input and paste rules off (no smart quotes or Markdown shortcuts). Verse: Enter inserts a line break, Ctrl/⌘+Enter leaves the verse, paste keeps plain text exactly. Toolbar buttons are native and keyboard operable.
- Visible live word count (Nepali-aware `Intl.Segmenter`), distraction-free mode (Escape exits), a warning before leaving with unsaved text, and the text container's `lang` set from the work so Nepali uses Devanagari fonts and spell-checking. Admin interface English-only.
- Admin pages `/admin/works` (list), `/admin/works/new` (poem, story or essay; language; title; web address) and `/admin/works/[id]` (editor). All reads and writes run as the admin through RLS; no service-role key; no migration needed.
- **Basic manual save brought forward from M3** (button or Ctrl/⌘+S) so ST-12 and the database round-trip are testable now. M3 adds autosave, conflict checks, encrypted local recovery and revisions.
- The editor loads as its own chunk (≈ 104 KB gzip) only on the editor page; no public route references it. ProseMirror's base CSS is in `globals.css` (TipTap's injected `<style>` is off because the admin CSP has no `'unsafe-inline'` styles).
- Not in M2: figures/images (M5, with media), chapters (M4), publishing and preview (M4).
- Fixed on the way: admin pages now wait for the request (`connection()` in `createSupabaseServerClient`) before supabase-js reads the session, ending the `Date.now()` prerender warnings logged since M1.
- Tests: 23 new unit tests (golden verse fidelity, allow-list, safe links, the save action's input check, editor schema identical to the validator with an exact ProseMirror round-trip); gate E2E for the new routes; `e2e-auth/editor.spec.ts` in the Admin auth workflow (type, paste, save, byte-for-byte read-back from Postgres, reopen, axe, no CSP violations).

**M3 hosted verification (2026-12-03).** The owner applied `20261203120000_drafts_autosave` to the dev project (`supabase db push`, no errors). Claude's read-only check (Supabase MCP): migration history lists eight migrations ending with `drafts_autosave`; `save_work_draft` and `restore_work_revision` are SECURITY INVOKER with `search_path=''`, executable by `authenticated` only (not `anon` or `public`); `work_revisions_reason_check` allows the seven reasons; `editor_recovery_keys` has RLS on, three policies (select, insert, delete) each `user_id = auth.uid()` and `is_admin_aal2()`, `authenticated` holds SELECT, DELETE and INSERT on `user_id` only (no UPDATE, no INSERT on `key`), `anon` holds nothing; the key column is `bytea not null default extensions.gen_random_bytes(32)` with a 32-byte check, the user foreign key cascades on delete, and the table is empty (no key issued yet); no public table without RLS; `pgcrypto` installed. Types generated from the dev project match the committed `database.types.ts` (same 18 tables, functions and enums; only the generator's layout differs). Advisors: security unchanged (only the accepted OI-23 WARN); performance unchanged (22 unused-index INFO, OI-24; no works yet).

**M3 live check (2026-12-03).** The owner ran the nine live steps with placeholder verse on the dev project and reported that all matched. Claude's read-only check agreed on autosave (one checkpoint; draft at version 12), restore (one `before_restore`) and sign-out (old session and recovery key gone; a new key issued after signing back in). Two notes: (1) the guide wrongly expected a separate "Saved" entry after Ctrl+S, but unchanged text already held by a checkpoint is not duplicated (by design); (2) no `replaced` or `unsaved_copy` revision exists, so the two-tab conflict did not reach a resolution on the server in that session (most likely tab B was opened after tab A's save). The CI two-window test covers both outcomes; the owner repeats the conflict step during the M4 live check (open item).

**M4 owner decisions (2026-12-03):** minimal public reading pages for `/ne` and `/en` in the current design (full reading experience Phase 4, artistic redesign Phase 7); chapters for stories and essays only, poems organised in series and collections, manga in M5; Trash and restoration, permanent deletion only with explicit confirmation and never automatic, never touching unrelated works or shared media; scheduled publishing stays deferred. Also required: unpublished previews private (no indexing, no public caching, no unauthorised access); formatting preserved through preview, publishing, restoration and export; chapter publishing never exposes unpublished chapters or an unpublished work; export ZIPs checked with standard archive readers; published versions independent of drafts; atomic publication, reordering and deletion.

**M4 delivered (2026-12-03)**
- **Preview and publishing:** an admin preview renders the draft through the same allow-listed renderer as the public page; **Publish this version** sends the previewed draft version, and the database refuses it if the draft changed since (no publish of unseen text). Unpublish keeps the text. The editor's Publication box shows Draft / Published / Published with unpublished changes.
- **Public reading pages** (`/ne` and `/en`, current design): work (introduction and chapter list), chapter (previous / next) and collection pages. They read only the published snapshot through a cookie-less anon client in cached functions; RLS decides what exists. Unknown or unpublished addresses show the not-found page, `noindex` and `no-store`, with status 200 (OI-26).
- **Chapters** for stories and essays: add, edit with the full editor (autosave, history, encrypted local recovery kept per chapter), preview, publish, unpublish, move up / down (keyboard-operable buttons), Trash. A chapter is public only when it and its work are published.
- **Collections and series:** create, edit details, publish / unpublish, add, remove and reorder works, delete (only when unpublished; works are never touched). Readers see only published works, in the chosen order.
- **Trash:** works and chapters moved to Trash are unpublished at once; restore returns a draft; permanent deletion only from Trash, with the web address typed again and a confirmation, and the page lists what it also removes. Nothing is deleted automatically.
- **Export:** per-work ZIP (`/admin/works/<id>/export`, admin-only, no-store): every document exactly as stored (JSON), a readable `.txt` copy (verse byte for byte, footnotes as [n]), a manifest and a README. Built with a small dependency-free ZIP writer (ADR-028).
- **Audit and cache:** readable labels for every audit action on the dashboard; each action expires exactly the affected public pages, including every collection that lists a changed work.
- `createWork` now uses the atomic `create_work` function. The admin nav has Collections and Trash.
- Tests: unit tests for the renderer, ZIP writer (also read by Python's `zipfile`), export contents and audit labels; `e2e-auth/publishing.spec.ts` (see TESTING.md). `admin-auth.yml` now also runs on public routes, `src/lib/**`, components and messages.
- CI note: the Admin auth job twice failed to start the local Supabase stack (registry rate limit, then port 54324 of the unused Inbucket mail service already in use); re-runs passed. Disabling Inbucket for that job is a possible follow-up.

**M3 delivered (2026-12-03)**
- **Migration 8** (`20261203120000_drafts_autosave`, ADR-026; not applied anywhere hosted): `save_work_draft` and `restore_work_revision` do the version check and the revision writes in one transaction; new revision reasons `before_restore`, `replaced`, `unsaved_copy`; `editor_recovery_keys` (RLS: own aal2 admin only, key generated by the database).
- **Autosave**: 1 s after typing stops, at least every 5 s while typing, one save at a time; **Save** / Ctrl+S also records a revision. Status bar states: *Saving…*, *Saved at …*, *Offline* (kept on this device, saved on reconnect), *Conflict*, *Save failed* (with **Retry now** and automatic back-off). Leaving the page with unsaved text asks first.
- **No silent overwrite**: every save carries the version it last saw; a stale save writes nothing and shows the conflict choice (*Keep the text in this window* / *Use the saved version*). Either way the other text is kept in the history.
- **Local recovery**: unsaved text is written to IndexedDB within 0.3 s of each change, encrypted (AES-256-GCM) with a key that only the admin's aal2 session can fetch; offered back after a crash or lost connection (editing paused until restored or discarded); deleted after the server confirms the same text, on sign-out (after a warning) together with the server key, and when another account opens the admin area. Sign-out buttons outside the admin pages never touch the copies.
- **History**: newest-first list (time, kind, word count), exact plain-text preview in the work's language, and restore; restoring first keeps the current draft ("Before restoring an earlier version"), so it can be undone.
- **Bugs found by the new tests and fixed**: enabling the editor after the recovery check emitted an update, so every page load autosaved and wrote a local copy; the load state showed *Saved* rather than *idle*.
- **Test notes**: Playwright's `page.close()` lifts its offline emulation before the page dies, so the editor (correctly) saw the connection return and saved; the crash test therefore destroys the editor's document while still offline. Two tabs editing the same work share one local copy (the server-side conflict handling still keeps both texts).
- Tests: pgTAP `060_autosave` (40 new assertions); 18 new unit tests (autosave controller with fake timers, encryption, input schemas, canonical JSON); `e2e-auth/autosave.spec.ts` (8 tests: autosave timing, offline, failed save and retry, crash recovery, two windows, history restore of verse byte for byte, another account's copies, sign-out).

## Phase 4: Reading experiences (≈ 2 weeks)

**Implementation plan:** `docs/plans/phase-4-plan.md`, **approved by the owner 2026-12-07** (OI-11 deferred to after V1; artistic refinement to Phase 7). Status: in progress. **R1 complete 2026-12-09** (OI-26 resolved: CI 47672567928, Admin auth 47672567868). **R2 complete 2026-12-09** (hybrid full-width layout, database-backed home and listings; CI 48307076083, Admin auth 48307075917). **R3 complete 2026-12-10** (text readers, OI-17 closed; delegated acceptance; CI 48446668901, Admin auth 48446668844). Selected = three newest works for V1; design skills: neither installed (`docs/status/2026-12-10-design-skills-evaluation.md`).

Homepage (selected and recent), form listings, the poem reader (book layout, prev/next in collection), the story reader (chapters, TOC, resume), the essay layout (side-notes), the manga reader (scroll/paged/spread, RTL, preload, gestures), the PDF viewer (lazy react-pdf), collections and series pages, reading-time display, SEO (metadata, JSON-LD, sitemap, robots, hreflang, OG images with Devanagari), and tag-based cache invalidation.

**AC**
- Lighthouse mobile, Slow 4G, on poem, chapter, essay and manga pages: LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms, reader JS ≤ 120 KB gzip.
- The manga reader is fully keyboard operable, has alt text on every page and preloads the next 3 pages; no CLS on page change.
- The manga reader supports image, PDF and sandboxed interactive HTML manga, speech-bubble and caption text as real text, swipe and keyboard navigation (FR-24 to FR-26, SR-14).
- **OI-26 resolved before public deployment:** unknown and unpublished public addresses answer with a real HTTP 404 (owner, 2026-12-03).
- Publishing a work updates the home, listing and work pages within 5 s without a redeploy.
- axe 0 serious/critical on every template; reflow at 320 px.
- The reading-time estimate is within ±20% of a measured baseline for sample Nepali and English texts.

## Phase 5: Readers & community (≈ 1.5 weeks)

Sign up, login, verification, recovery, profile, account deletion and data export; reactions; comments with pre-moderation (all comments held) and a moderation queue, rate limiting, honeypot and Turnstile; notification of pending comments in the dashboard.

**AC**
- E2E journeys 3 and 6 pass in Chromium, WebKit and Firefox.
- ST-05, ST-06, ST-11 and ST-13 pass.
- Comments and reactions do not make work pages dynamic (cache headers verified).
- Deleting an account removes the profile, reactions and comments, or anonymises comments per the owner's decision.

## Phase 6: Analytics & insights (≈ 1 week)

Beacon endpoint, daily hashing, bot filtering, DNT/GPC, the `analytics_daily` aggregation, and a dashboard (views, uniques, reads, read-through rate, top works, referrer hosts, reactions and comments per work) with accessible charts and table equivalents.

**AC**
- ST-16 passes: no IP or UA persisted anywhere (schema and log review).
- Counts are accurate within ±2% against a scripted Playwright traffic run.
- The beacon adds ≤ 1 KB JS and is sent with `sendBeacon` after load (no LCP impact).

## Phase 7: Hardening & launch readiness (≈ 1 week)

Full security review (RLS audit, headers, dependency audit, secret scan), backup GitHub Action plus a **restore drill**, production Supabase project and environment separation, custom SMTP, error monitoring (free tier, owner approval), runbooks, accessibility manual audit (NVDA + VoiceOver), and a content-fidelity review with real texts supplied by the owner.

**AC**
- Every ST-xx test is green in CI; `npm audit` shows no high/critical vulnerabilities.
- **Mandatory before launch (owner decision 2026-12-03): the full hosted restoration rehearsal (option B, `docs/runbooks/backup-restore.md` 5 C).** An existing encrypted backup, opened with the owner's real key, is restored into a separate scratch project and verified (tables, structure, security, access behaviour, originals), with the procedure documented. Needs its own approval (a second project). Until then the interim verification is the fabricated-data restore drill (5 D) plus the owner's local check of a real backup (5 B); **no restoration of the actual hosted database has been performed**.
- Production and development use different projects and keys; no dev keys in Vercel production env.
- The owner signs off the content-fidelity review.
- **Deployment happens only after explicit owner approval.**

## Later (post-v1 candidates)

Search improvements (pgroonga if needed) · RSS/Atom · scheduled publishing via pg_cron · audio readings · print stylesheet / EPUB export · newsletter (opt-in) · reader bookmarks/highlights.

## Indicative timeline

About 10–12 weeks of focused work after Phase 0. The estimates are for planning only and are re-baselined at each review gate.
