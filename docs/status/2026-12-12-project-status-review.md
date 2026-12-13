# Project status review: checkpoint before Phase 6 (2026-12-12)

Review only. No Phase 6 work, dependency, external service or migration starts until the owner
has reviewed this report. Sources:
- the repository at `develop` `bbabdc2`;
- the project documents (ROADMAP, REQUIREMENTS, ARCHITECTURE, DATABASE, DESIGN, TESTING, plans,
  reviews, runbooks);
- the Git history (251 commits since 2026-12-02);
- GitHub Actions runs;
- the hosted dev project, read only.

Measured values are marked as measured, estimates as estimates, and anything not measured as
unknown.

## A. Executive summary

- **Overall status:** the core platform is built. Authoring, publishing, media and manga,
  public reading, reader accounts, reactions, post-moderated comments, abuse limits, data
  rights and protected works are implemented. All of it is verified in CI, and the database
  side is verified on the hosted dev project. Nothing is deployed: there is no production
  project and no public site, by design.
- **Current phase:** Phase 5 (reader community and protected works). Every milestone C1–C7 is
  implemented. Phase 5 is **not yet formally complete**:
  - C6, the final cross-browser verification and the Phase 5 security review (still a draft),
    is open because of the Firefox crash (finding 7);
  - C7 has to be folded into both;
  - C1's hosted acceptance is outstanding;
  - the owner has not yet accepted Phase 5 as a whole.
- **Completed:** Phases 0–4, and Phase 5 C1–C5 and C7.
- **Remaining:**
  - Phase 5 close-out;
  - Phase 6, visitor analytics: not started;
  - Phase 7, artistic design: not started;
  - Phase 8, hardening, production and launch: not started, apart from its standing gates;
  - three requirements not built: search (FR-22, Should), feeds (FR-23, Could) and scheduled
    publishing (FR-09, Should; deferred by the owner).
- **Significant risks and blockers:**
  1. **Firefox page crash** in the automated reader-account journey (C2). It is unexplained,
     and a manual check in a released Firefox is a launch gate.
  2. **Option B**, a full hosted restoration rehearsal, has never been done, so no backup has
     been restored into a hosted database yet. This blocks launch and blocks uploading any
     valuable original.
  3. **GitHub artifact storage is at 387 MB** of the 400 MB cap that the backup job enforces
     (section G). Most of it is CI reports. A few more CI runs before they expire could make
     the nightly backup refuse to upload. This is the most urgent operational item.
  4. **The development laptop is near its limits:** 2.7 GB disk and 0.5 GB RAM free (measured
     2026-12-12).
  5. **Production prerequisites are undecided:**
     - site name and domain;
     - production email (SMTP);
     - Turnstile;
     - error monitoring;
     - a production Supabase project;
     - Vercel.
- **Launch readiness: not ready.** The functional core exists. The analytics feature (a Must,
  FR-16), the artistic design approval, production infrastructure and every Phase 8 gate are
  outstanding (section J).

## B. Phase-by-phase review

| Phase | Implementation | Automated verification | Hosted verification | Owner acceptance | Outstanding |
|---|---|---|---|---|---|
| 0 Prerequisites | Decisions recorded (Nepali default, post-moderation, reactions, non-commercial, PDF per work) | n/a | n/a | ✅ 2026-12-02 | Site name (0.4g); production SMTP (0.4d, now a pre-launch decision) |
| 1 Foundation | ✅ | ✅ (CI since 2026-12-02) | n/a | ✅ approved 2026-12-02 | None (OI items carried forward) |
| 2 Database and security | ✅ 7 migrations | ✅ pgTAP | ✅ applied by the owner, verified read-only 2026-12-03 | ✅ complete 2026-12-03 | OI-23 (leaked-password check needs a paid plan, accepted) |
| 3 Author dashboard | ✅ M1–M6 (migrations 8–11) | ✅ | ✅ each migration verified read-only; M1, M3 and M4 live checks; M5 owner acceptance including a decrypted hosted backup | ✅ complete 2026-12-07 | OI-28 autosave flake (watch) |
| 4 Public reading | ✅ R1–R6 (migration 12) | ✅ | ✅ migration 12 verified; negative-path media checks | ✅ accepted 2026-12-10 (R3 and R4 by delegation; artistic approval reserved for Phase 7) | OI-40 hosted positive-path media check; screen-reader listening (launch gates) |
| 5 Readers and protected works | ✅ C1–C5, C2b, FR-18, C7 (migrations 13, 14) | ✅ Chromium and WebKit; Firefox 10/11 reader journeys (C2 crash) | ✅ migrations 13 and 14 verified read-only; C1 sign-up and reset **not** hosted-checked; no protected work exercised hosted | C1 accepted 2026-12-10; C7 decisions approved; **phase not accepted** | C6 close-out with C7; final Phase 5 security review; C1 hosted acceptance; Firefox gate |
| 6 Visitor analytics | ❌ not started (ADR-010 only) | — | — | — | Everything (section J) |
| 7 Artistic design | ❌ not started (DESIGN.md "Proposed") | — | — | — | Everything (section J) |
| 8 Hardening and launch | ❌ not started; gates accumulated | Partial: backup workflow, restore test, fabricated drill | — | — | Everything (section J) |

## C. Feature inventory

Legend: ✅ done and verified; ◐ partial or partially verified; ❌ not built; ⏸ deferred by the
owner.

| Feature | Status | Notes and evidence |
|---|---|---|
| Poetry (single poems, collections, book layout, verse exactly as written) | ✅ | FR-02; golden verse tests; R3 |
| Stories (single page and chapters, table of contents, previous and next, resume) | ✅ | FR-03; R3 |
| Essays and personal writings (editorial layout, side-notes) | ✅ | FR-04; R3 |
| Manga: image, PDF and interactive HTML/SVG | ✅ | FR-24–28; HTML importer owner-accepted 2026-12-05. Reader: scroll, paged and spread modes, RTL, preloading, swipe and keyboard, fullscreen and zoom present in code; R4 delegated acceptance |
| Manga layers (bubbles and captions as real text) | ✅ | FR-25 via the importer |
| PDF reading and per-work download permission | ✅ | FR-11; lazy pdf.js through `pdfjs-dist` directly (CLAUDE.md still lists react-pdf, which is not installed); migration 12 |
| Author dashboard and editor | ✅ | FR-06 (analytics view missing, Phase 6), FR-07 TipTap literary blocks; English-only admin |
| Drafts, autosave, local recovery, revision history | ✅ | FR-08, NFR-06; OI-28 flaky test (watch) |
| Publishing: preview, publish, unpublish, Trash, restore, permanent delete | ✅ | FR-09 except scheduling (⏸). Trash is never emptied automatically (owner, M4), unlike REQUIREMENTS section 6, which says "soft delete for 30 days" (outdated, see section I) |
| Collections and series, reordering | ✅ | FR-21 |
| Media management (upload, sniffing, variants, originals kept, export with media) | ✅ | FR-10, FR-27; hosted positive-path check OI-40 outstanding |
| Reading time | ✅ | FR-17; Nepali rate assumed (OI-38) |
| Reader accounts (sign-up, verification, sign-in, reset) | ◐ | FR-12; CI with real emails through Mailpit; **hosted live check outstanding**; production SMTP undecided |
| Profiles (name, avatar, language, theme per account) | ◐ | FR-13, FR-18; Chromium and WebKit ✅; Firefox C2 crash open |
| Reactions (five kinds) | ✅ | FR-14; Nepali labels provisional (OI-08) |
| Comments, post-moderation, reports, administrator moderation | ✅ | FR-15, ADR-018; audited |
| Abuse prevention | ◐ | Database limits (comments, edits, reactions, key attempts), validation, honeypot, email verification ✅; Turnstile ⏸ pre-launch decision |
| Personal data export and account deletion | ◐ | NFR-08; Chromium and WebKit ✅; part of the Firefox-crashing C2 journey |
| Protected literary works | ✅ (CI) / ◐ (hosted) | Section D |
| Bilingual (Nepali default, English) | ◐ | FR-19 interface ✅; **correction 2026-12-13: translation links between works were never implemented (audit A2); `translation_group` is an unused column, not a feature**; Nepali wording review outstanding (OI-08, 241 strings plus the new Protected namespace); translation linking via `translation_group` |
| Dark and light modes | ✅ | FR-18 |
| Responsive layouts | ✅ | FR-20; reflow at 320 px tested on every template |
| SEO | ◐ | NFR-05: metadata, JSON-LD, sitemap, robots, hreflang and a static sharing image ✅; **site deliberately `noindex`** until Phase 8 (OI-13); per-work images deferred |
| Search | ❌ | FR-22 (Should): no search UI or function; only `search_tsv` and indexes exist (protected bodies excluded). ROADMAP "Later" lists only search *improvements*, so the V1 status of FR-22 needs an owner decision |
| RSS/Atom | ❌ | FR-23 (Could); "Later" |
| Visitor analytics and per-publication statistics | ❌ | FR-16 (Must): Phase 6 |
| Scheduled publishing | ⏸ | Owner, 2026-12-03 |
| Whole-site archive export | ⏸ | Phase 8 (per-work export exists) |

## D. Protected literary works (C7)

| Owner requirement | Implemented behaviour | Evidence | Hosted |
|---|---|---|---|
| Every published work stays discoverable | `catalogue_works()` lists every listed work, public or protected, with only the allow-listed fields; the sitemap and listings read it | pgTAP 120; E2E landing page and `/en/poetry` listing | ✅ the catalogue serves the 8 listed works to visitors with the 13 fields |
| Public works remain freely readable | Every rule gives the same answer for `public` | The existing app against migration 14 (48874834471), 119/119; integrated runs | ✅ visitor rows unchanged (8 works) |
| Protected works need an account and the key | `can_read_work`: listed and (public, or aal2 admin, or a confirmed-email reader whose grant matches the current key version) | pgTAP (anon, no grant, unconfirmed, aal1 admin, valid grant, admin); E2E sign-in redirect, wrong key, right key | Not exercised: no protected work exists on the hosted project |
| Catalogue covers stay public | The cover and collection covers follow "listed"; other media follow `can_read_work` | pgTAP; E2E | Function bodies identical |
| Protected content and engagement restricted | Chapters, PDFs, part and chapter covers, manga pages, comments, reactions, totals and commenter profiles behind `can_read_work`; opening lines and chapter count null in the catalogue | pgTAP per path; review section 3 | Bodies and policies identical |
| Grants are account-bound and work across devices | Grants are stored per (user, work) in the database, not in the browser | pgTAP; E2E (unlock in one session, read in later requests) | — |
| Key rotation and revocation | A new key raises the version: all grants end. Revoking the key leaves nobody able to unlock. Revoking a grant ends one reader, who can unlock again while they know the key (documented). Making the work public ends all grants | pgTAP; E2E (revoke and re-unlock; key change ends access) | — |
| Administrator controls and audit | aal2 only; 8 audit actions; never the key | pgTAP (readers and aal1 refused); E2E (no key in any audit row) | ✅ visitors refused on all 10 functions (HTTP 401) |
| Limits | 5 a minute and 20 a day per account in the database; successes counted; rollback-proof; GET cannot compare; alert above 50 failures an hour from 3 or more accounts; audited pause | pgTAP; E2E boundary test (8 concurrent requests: exactly the allowance succeeds, the rest 429) | — |
| No leaks through APIs, Storage, search, metadata or caches | Row-level rule (new columns hidden by default); Storage through the same helpers; `search_tsv` without body text; metadata and JSON-LD from the catalogue only; protected reads never in `"use cache"`; account pages `no-store` and `noindex`; media a visitor cannot load sent `private, no-store` | Review `phase-5-migration-14-review.md` (F1 and F2 fixed); E2E headers | Logging condition F3 holds |

**Accepted limits (owner):**
- a reader who knows the shared key can unlock again after an individual revocation;
- nothing already read, copied or downloaded can be recalled;
- small timing difference (F4), visible pause (F5), comment-insert UUID oracle (F6);
- no cross-work key uniqueness.

**Not yet done:** a hosted end-to-end check of the protected path. It needs a protected
placeholder work and a reader account on the hosted project, which is owner involvement. It
fits naturally with the C1 hosted check and OI-40.

## E. Testing and quality

Latest integrated runs on `develop` `34475e1` (2026-12-12):

| Suite | Result |
|---|---|
| Unit (Vitest), CI 48979910584 | **358 passed** of 358 (41 files) |
| Database (pgTAP), Database 48979910561 | **798 passed** of 798 (13 files); lint passed; generated types equal |
| Public E2E (Playwright: desktop Chromium, mobile Chromium, desktop Firefox, mobile WebKit), CI 48979910584 | **256 passed, 24 skipped** of 280. The skips are by design (mobile-only, one-browser markup checks, explicit-viewport tests); none failed |
| Authenticated E2E (local Supabase stack), Admin auth 48979910657 | **121 passed** of 121: Chromium 110 (every authenticated suite, C7 included) and WebKit 11 (the reader journeys only; corrected 2026-12-12, earlier reports said "Chromium and WebKit 121/121"). Firefox reader journeys: **10 passed, 1 failed** of 11 (C2 "Page crashed", finding 7). The run is reported as **failed** |
| Backup restore test 48979910621 | ✅ (credential hygiene; fabricated restore) |
| Repository guard | ✅ |

**Browser-specific results:**
- **Firefox:** the authenticated suite runs only the 11 reader journeys there, so the admin
  journeys and C7 are **not run in Firefox**. The public suite passes in desktop Firefox.
- **WebKit:** mobile WebKit for the public suite; desktop WebKit runs only the 11 reader
  journeys of the authenticated suite, so the admin journeys and C7 have run in **Chromium
  only**.
- **Real devices and released browsers:** no test on real devices or released browser builds
  (Playwright builds only).

**Accessibility:**
- axe with 0 serious or critical violations on every template, both themes and both languages,
  in CI. The new C7 pages (locked page, key form, access panel) are included.
- Reflow at 320 px; keyboard paths tested.
- **Screen-reader listening (NVDA, TalkBack, VoiceOver): not done** (launch gate).

**Performance:**
- **Asserted on every Admin auth run, all passing:**
  - JS ≤ 160 KB;
  - fonts ≤ 205 KB, or 230 KB on Nepali work pages;
  - LCP ≤ 2.5 s, CLS ≤ 0.1.
- **Last recorded measurements** (R6, 2026-12-10, CI runner):
  - LCP 772–844 ms;
  - CLS ≤ 0.003;
  - JS 155–157 KB;
  - fonts 199 KB (227 KB on Nepali work pages, OI-41);
  - TBT 81–165 ms on text pages (PDF page 290 ms while drawing). TBT is a diagnostic, not a
    gate.
- **Long-term targets not met:** JS 120 KB and fonts 160 KB (OI-02).
- **No real-user data yet** (Phase 6).

**Known failures and flaky or unexecuted tests:**
- Firefox C2 (finding 7, open, a gate);
- OI-28 autosave crash-recovery flake (intermittent);
- the M3 two-tab conflict live step was never completed hosted (covered in CI);
- the hosted C1 check, the hosted protected path and the hosted positive-path media check
  (OI-40) have not been run;
- no test against the production project (none exists).

## F. Security and privacy

- **Authentication:**
  - Supabase Auth with SSR cookies;
  - `getClaims()` on the server, never `getSession()`;
  - proxy gate plus a per-page and per-action re-check;
  - administrator role read from `user_roles`, never trusted from the token claim alone;
  - **administrator MFA (TOTP) required:** every admin write needs `is_admin()` and aal2;
  - readers stay aal1 and cannot use `/admin`.
- **Authorisation:**
  - Postgres RLS on every table, one policy per role and command;
  - private-schema helpers, with public invoker wrappers over private definer functions;
  - direct admin writes revoked where audited functions exist (OI-33 closed);
  - 798 pgTAP assertions, including schema guards (RLS everywhere, pinned `search_path`, anon
    allow-list).
- **Storage:**
  - private buckets only;
  - media served through the publication-aware media route;
  - originals never public;
  - HTML manga sandboxed and SVG sanitised (SR-14).
- **Headers:** strict nonce CSP on admin and account pages. Public pages allow
  `'unsafe-inline'` scripts so they stay static (OI-06, re-evaluate in Phase 8). HSTS only on
  HTTPS deployments.
- **Reader privacy:**
  - no third-party trackers;
  - account pages `no-store`;
  - shared caches never hold per-reader data;
  - JSON export;
  - account deletion with genuine re-authentication removes the auth user, sessions, profile,
    settings, comments, reactions, reports, limiter events, grants and avatar files.
- **Protected works:** section D.
- **Rate limiting:** database-enforced limiter (`private.take_rate`, per-account advisory lock)
  for comments, edits, reactions and key attempts; honeypot; email verification. Turnstile
  deferred to pre-launch.
- **Open security findings:**
  - Phase 5 finding 7 (Firefox, not shown to be a security issue);
  - F3 logging condition (re-check on production);
  - OI-06 public CSP;
  - OI-07 install scripts (supply-chain review);
  - OI-18 HSTS on the real domain;
  - OI-23 leaked-password check (paid plan);
  - the Phase 5 security review is still a draft.
- **Accepted risks:**
  - OI-23;
  - OI-24 unused indexes;
  - F4–F7 for C7;
  - OI-26's 5-second status lag after unpublishing (content never lags);
  - shared-key semantics;
  - comment-insert check messages (F6).
- **Deferred improvements:**
  - Turnstile;
  - production logging re-check;
  - dependency audit and secret scan (Phase 8);
  - Dependabot PRs #3 (Next/React), #6 (ESLint 10) and #7 (Actions) awaiting the owner.

## G. Infrastructure, storage and costs

| Item | Value | Kind |
|---|---|---|
| Database size (dev project) | 14 MB | Measured 2026-12-12 |
| Storage objects | 30 objects, 653 kB | Measured |
| Supabase plan | Free (assumed from ADR and NFR-09; the MCP does not show the plan) | Documented, not re-checked |
| Free-tier capacity | Published Free limits (about 500 MB database and 1 GB Storage) | Estimate from Supabase's published limits, not re-checked today; use is under 3% of each. Egress and auth-email quotas not measured |
| GitHub repository | Public (Actions minutes free for public repositories) | Measured |
| GitHub artifact storage | **387 MB** live: CI reports 192 MB, screenshots 166 MB, Playwright report 23 MB, database backups 3.1 MB (23), media backups 2.5 MB (10), types 0.1 MB | Measured; backup cap 400 MB (self-imposed), plan limit 500 MB |
| Backup retention | Database 30 days, originals 15 days | Workflow config |
| External services in use | GitHub (repository, Actions, Dependabot); Supabase (one dev project: Postgres, Auth, Storage); npm | Measured |
| Not yet used | Vercel, production Supabase project, SMTP provider, Turnstile, error monitoring, domain | — |
| Runtime dependencies | 14 (Supabase ×2, TipTap ×4, Next, next-intl, pdfjs-dist, React ×2, server-only, sharp, zod); 12 dev | Measured |
| Expected costs before launch | **None committed.** Possible: a domain (owner), an SMTP provider (free tiers exist), Supabase Pro if leaked-password protection, backups or capacity are wanted | Estimate |
| Laptop | **2.7 GB free disk** of 188 GB (was 17.7 GB on 2026-12-02); **0.5 GB free RAM** of 7.7 GB | Measured 2026-12-12 |

**Capacity concerns:**
1. **Artifact storage near the backup cap.** If CI reports keep accumulating, the nightly backup
   fails its storage guard (it fails visibly, never silently). The reports expire 2–6 days
   after each run.
2. **Laptop disk:** local builds and Playwright browsers may fail. Heavy work must stay in CI.
3. **Supabase Free:** pause-after-inactivity and email rate limits affect production use
   (unverified details; check at the production decision).

## H. Backup and recovery

| Item | Status |
|---|---|
| Latest database backup | Post-migration **48978985440** (2026-12-12 13:19 UTC), `db-backup-20261212T131930Z`, sha256 `5b5d1560…a55bf`, expires 2027-01-11 |
| Latest full media backup | Same run, `media-backup-20261212T131930Z` (30 files matching their recorded SHA-256: 9 originals, 21 derived), sha256 `e9607988…3cf53`, expires 2026-12-27 |
| Schedule | Database nightly (02:15 Nepal time), originals weekly (Monday 02:30) |
| Encryption and checksums | age with post-quantum recipients only; per-file `SHA256SUMS` inside; output checked as ciphertext; plaintext shredded; storage guard; logs checked for credentials (none) |
| Failures | Of the last 30 Backup runs, one failed (manual run 47046209437, 2026-12-03, before the configuration was finished) |
| Restore testing done | (1) fabricated-data restore drill in CI (5 D); (2) the owner decrypted and verified a real hosted backup locally (M5 Part B, run 47663942117, 31 files); (3) Backup restore test workflow on every relevant push |
| **Not done** | **Option B:** restore a real encrypted backup into a separate scratch project and verify structure, security, access behaviour and originals. Mandatory before launch and before valuable originals are uploaded; needs its own approval (a second Supabase project, free tier) |

## I. Project understanding

- **Purpose and identity:**
  - an independent literary publishing platform for one author, with the literature at the
    centre;
  - not a portfolio, blog or social network;
  - bilingual, Nepali first;
  - the author's text is sacred: never invented, improved or normalised beyond NFC, and verse
    is kept byte for byte.
- **Permissions:**
  - **Visitors** read everything public without an account and see catalogue entries for
    protected works.
  - **Readers** (email-verified) also react, comment (post-moderated), report, manage their
    profile, export and delete their data, and unlock protected works with a key.
  - **The administrator** (one, TOTP) does all authoring, publishing, media, moderation and
    access control. Every action is audited, and the role is granted only by SQL.
- **Bilingual:**
  - Nepali interface default (`/ne`), English secondary; the language follows the address;
  - each work declares its content language and `lang`;
  - Devanagari typography quality first;
  - Bikram Sambat dates and a remembered visitor language come after V1.
- **Responsive:** phone, tablet and desktop. Reflow at 320 px, 24 px targets, hybrid
  full-width layout primitives.
- **Artistic direction:**
  - a book-like, literary reading experience;
  - the palette and ornaments in DESIGN.md are "Proposed";
  - no major redesign until the core is complete;
  - artistic approval is the owner's alone (Phase 7).
- **Security and privacy:**
  - the database is the security boundary (RLS);
  - least privilege; no service-role key in reader paths;
  - no third-party trackers or runtime third-party requests;
  - existing works are treated as sensitive;
  - no secrets in logs or the repository;
  - backups encrypted with the owner's key;
  - Claude never applies migrations, signs in as the owner or bypasses MFA or RLS.
- **Autonomous policy:**
  - Claude works autonomously within approved scope and does every check it can itself
    (read-only hosted checks, plain visitor requests);
  - the owner is asked only for genuine decisions and authenticated or hosted actions;
  - CI monitoring is completion-aware;
  - no checkpoint is marked complete until its tests pass;
  - reports are concise.
- **Build first, polish later:** core features first, then analytics, then the artistic
  refinement, then hardening and launch. Minor improvements wait until after V1.
- **V1 scope:** FR-01 to FR-21, FR-24 to FR-28, protected works and the security
  requirements.
- **Deferred:**
  - scheduled publishing;
  - search improvements and RSS;
  - Bikram Sambat dates and a remembered visitor language;
  - manual "Selected" curation;
  - per-work sharing images;
  - the whole-site archive (Phase 8);
  - audio, EPUB, newsletter and bookmarks (Later);
  - multiple authors and paywalls (out of scope).

**Conflicting or outdated documentation (proposed fixes, not yet made):**
1. `REQUIREMENTS.md` does not mention protected works (C7) and still says "Draft for approval".
2. `REQUIREMENTS.md` section 6.3: "soft delete for 30 days". Actual behaviour: Trash is never
   emptied automatically, and permanent deletion is explicit (owner, M4).
3. FR-22 search is "Should" but neither built nor explicitly deferred. FR-09 "schedule" is
   deferred (consistent).
4. `CLAUDE.md`:
   - stack line lists react-pdf 11, which is not installed (pdf.js is used directly);
   - says `gh` is not installed, but it is now used;
   - disk "17.7 GB free" is outdated (2.7 GB);
   - the long status paragraph has accumulated history and is hard to read.
5. `CLAUDE.md` conventions say ADRs go in `docs/adr/`. They live in the ARCHITECTURE.md table,
   and there is no `docs/adr/` folder. ROADMAP Phase 0's AC also says `docs/adr/`.
6. ARCHITECTURE ADR-011 ("rate limiting … over recent rows") is superseded by migration 13's
   limiter table (OI-21 closed).
7. ROADMAP Phase 2 AC 8 says "restore drill before launch (Phase 7)": now Phase 8.
8. ROADMAP Phase 4 R5 says "OI-13 is Phase 7": now Phase 8.
9. ROADMAP Phase 0, item 0.6 says "push awaits the owner", which is long done.
10. `docs/plans/phase-5-plan.md`:
    - the C7 row still says "proposed; not authorised";
    - its status paragraphs predate C7's implementation.
11. `docs/security/phase-5-review.md` is a draft. Its intro says C7 is "only proposed".
12. `DESIGN.md` is "Proposed", which is expected until Phase 7.

## J. Remaining roadmap

**Phase 5 close-out (before Phase 6):**
1. Update the Phase 5 plan and security review to cover C7, and finalise the review (Firefox
   stays an open gate, recorded, not passed).
2. Owner: C1 hosted acceptance (`phase-5-c1-live-check.md`). Optionally in the same session:
   - a hosted protected-work check with a placeholder work and a test reader;
   - OI-40, the hosted positive-path media check.
3. Owner acceptance of Phase 5.

**Phase 6, visitor analytics (≈ 1 week of work):**
- **Proposed milestones:**
  - A1 design and plan with a privacy review (daily salted hashing, no IP or UA stored,
    DNT/GPC, bot filtering, retention);
  - A2 migration (event intake and `analytics_daily` aggregation, RLS, pgTAP ST-16);
  - A3 beacon (≤ 1 KB, `sendBeacon` after load) and intake route;
  - A4 dashboard (views, uniques, reads, read-through, top works, referrer hosts, engagement)
    with accessible charts and tables;
  - A5 verification (±2% against scripted traffic, no LCP impact, axe).
- **Dependencies:** Phase 5 accepted.
- **Migrations:** one (15), owner-applied.
- **External services:** none required (first-party). How aggregation is scheduled must avoid
  paid features: on-request aggregation, or a GitHub Actions schedule, to be decided in A1.
- **Open questions:**
  - whether protected works' views are counted, and how without exposing them;
  - how reads are defined;
  - retention.
- **Owner involvement:** approve the plan and privacy design; apply the migration.

**Phase 7, artistic design and refinement:**
- **Scope:**
  - reading-mode ornaments;
  - typography (Lora italic OI-03, Devanagari fallback OI-39, OI-41 subsetting under OI-02);
  - the final palette and DESIGN.md approval;
  - the artistic approval of the reading pages;
  - the visual treatment of the C7 pages and the community areas.
- **Dependencies:** none technical; best after Phase 6 so the dashboard is designed together.
- **Migrations:** none expected.
- **External:** none; no design skills installed (evaluation 2026-12-10).
- **Owner involvement:** high, because artistic approval is not delegated.

**Phase 8, hardening, deployment and launch:**
- **Owner decisions needed:**
  - site name and domain;
  - production Supabase project (free or Pro);
  - Vercel Hobby (non-commercial) or another host;
  - production SMTP provider;
  - error monitoring (free tier);
  - Turnstile.
- **Work:**
  - full security review (RLS audit, headers, `npm audit`, secret scan, OI-06/07/18);
  - production project set-up with migrations 1–15 applied by the owner, separate keys, Auth
    settings mirrored, F3 logging check;
  - backups pointed at production;
  - **Option B restoration rehearsal;**
  - removal of `noindex` (OI-13);
  - content-fidelity review with real texts (after Option B);
  - Dependabot decisions.
- **Pre-launch gates:**
  - Option B;
  - released-Firefox manual check;
  - C1 hosted acceptance;
  - production email;
  - Turnstile decision;
  - Nepali wording review (OI-08, including the reaction labels and the Protected strings);
  - screen-reader listening (NVDA, TalkBack, VoiceOver);
  - hosted media check (OI-40);
  - F3 logging condition on production;
  - content-fidelity sign-off;
  - explicit deployment approval.

**Recommended order:**
1. Artifact-storage fix.
2. Phase 5 close-out.
3. Phase 6.
4. Phase 7.
5. Phase 8 infrastructure decisions, then Option B, then the gates, then launch.

Option B can move earlier if the owner wants to upload real originals sooner.

## K. Immediate next steps

1. **Protect the backups (urgent, needs approval):**
   - lower the retention of CI report artifacts (`admin-auth-report`, `placeholder-screenshots`,
     `playwright-report`) from 5–7 days to 2 days, so CI can never crowd out backups;
   - or delete expired-soon CI reports now.

   A workflow configuration change: no new dependency or service. Approval asked because it
   changes CI behaviour and deletes evidence.
2. **Documentation corrections** in section I: wording only, no behaviour change. Approval to
   proceed, or a request to leave them until Phase 8.
3. **Phase 5 close-out:** finish the C6 verification and the Phase 5 security review with C7,
   then ask for Phase 5 acceptance. Autonomous, apart from the owner's C1 hosted check.
4. **Owner live session (when convenient):**
   - the C1 hosted sign-up and reset;
   - optionally a hosted protected-work check;
   - optionally OI-40.

   Claude prepares a single runbook for all three.
5. **Decisions for the owner:**
   - FR-22 search: V1 or after V1?
   - Dependabot #3, #6 and #7;
   - approval to plan Phase 6 (plan only; no implementation until approved);
   - whether Option B should move before Phase 6 (recommended if real originals are to be
     uploaded soon).
