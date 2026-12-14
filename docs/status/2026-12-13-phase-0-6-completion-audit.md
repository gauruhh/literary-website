# Phase 0–6 completion audit (2026-12-13)

Requested by the owner before Phase 7. This audit is review-only: nothing was fixed or
implemented, and no migration was applied. It was written against `develop` at 5e53c5d.

## Method

- **Sources:**
  - REQUIREMENTS, ROADMAP (including the open issues register), ARCHITECTURE, DATABASE,
    DESIGN, TESTING and CLAUDE.md;
  - the phase plans, security reviews, runbooks and acceptance reports;
  - the Git history and the GitHub Actions run history.
- **Checks against the code:** each Must requirement was traced to the code with targeted
  searches. A requirement counts as done only where the code shows it, whatever its phase
  status says.
- **Live checks, all read-only:**
  - Git state and open PRs;
  - the latest result of every workflow;
  - the Supabase MCP: migrations, the security advisor, RLS and a few counts (no text of any
    work was read);
  - `npm audit`;
  - free disk space.
- **Not repeated:** no expensive test suites were run; the existing CI evidence is cited
  instead.

## Summary

**Owner acceptance:** Phases 0–6, FR-22 and Option B are each **accepted by the owner** on the
recorded dates. Phases 5 and 6, and FR-22, are accepted **with outstanding release gates**.

**Gaps found:** the audit found **two approved Must requirements that were never built and
never deferred by the owner**:
1. **FR-07, the "image with caption" editor block.** It was planned for Phase 3, then left
   out of the document model.
2. **FR-19, linking works as translations of each other.** Only a database column exists.

**Other findings:**
- one unregistered content-integrity anomaly from the M4 live check;
- one performance requirement, NFR-01 INP and real-user Web Vitals, that has never been
  measured and has no phase;
- a test signal weakened by a permanently red Admin auth workflow;
- core documents that were not updated for Phases 5 and 6.

Neither functional gap is large. Both affect how the reading pages look, so they need an owner
decision before the Phase 7 reading-page design (P7-4), not necessarily before P7-0 or P7-1.

## 1. Phase-by-phase verification

### Phase 0: Prerequisites and planning

- **Objectives:** environment, Git identity, a database testing strategy without Docker, and
  the product decisions.
- **Completed:** every task except 0.4d (production SMTP) and 0.4g (site name). The owner
  deferred both: SMTP is a Phase 8 decision; the site name stays undecided.
- **Acceptance criteria:**
  - Met at the time.
  - The free-space AC (≥ 15 GB) is **no longer true**: **2.1 GB** is free today, against
    2.7 GB on 2026-12-12. This is documented and mitigated: heavy work runs in CI.
- **Owner acceptance:** plan and stack approved 2026-12-02.
- **Status:** complete and accepted.
- **Open:**
  - the site name, which Phase 7 decision C2 needs;
  - the SMTP provider (Phase 8).

### Phase 1: Foundation

- **Objectives:** scaffold, CI, tokens, fonts, theme, internationalisation, headers, and the
  test harness.
- **Acceptance criteria:**
  - Met: build, lint and types; locale routing; theme with no flash; headers (ST-14); axe.
  - Not met at the time: the shell LCP target of 1.5 s, at 2.29 s on `/ne`. The owner later
    replaced it with the V1 limit of 2.5 s, and OI-01 was closed under that limit (1.5–2.0 s).
  - Moved by the owner to Phase 2 and delivered there: environment validation and the
    Supabase clients.
- **Owner acceptance:** approved 2026-12-02.
- **Status:** complete and accepted.
- **Carried open:**
  - OI-06, `'unsafe-inline'` scripts on public pages (Phase 8);
  - OI-13, `noindex` (Phase 8);
  - OI-18, HSTS on the real domain (Phase 8).

### Phase 2: Database and security

- **Acceptance criteria:** all 8 met.
  - The pgTAP suite now has 14 files (169 assertions at the time).
  - Structural guards, draft separation, environment validation, `getClaims` only.
  - Advisors met with accepted exceptions: OI-23 and OI-24.
- **Hosted:** applied by the owner and verified read-only on 2026-12-03.
- **Owner acceptance:** complete 2026-12-03.
- **Status:** complete and accepted.

### Phase 3: Author dashboard

- **Acceptance criteria:**
  - All 7 listed AC were met: autosave, golden verse tests, publishing without leaks,
    ST-09/10/12, the editor kept out of reader bundles, OI-25 claims and MFA by E2E plus the
    owner's M1 live check.
  - Live checks for M1, M3 and M4; owner acceptance for M5; migrations 8–11 hosted-verified.
- **Scope item not delivered (finding A1):** ROADMAP's Phase 3 scope names a **"figure"**
  literary node, and FR-07 requires **"image with caption"**. M2 recorded "Not in M2:
  figures/images (M5, with media)". M5 built media for **manga and PDF works**, but the
  document model (ADR-025, `src/lib/content/doc/model.ts`) has **no image or figure block**.
  So a poem, story or essay cannot contain an illustration. No owner deferral exists.
- **Unregistered anomaly (finding A3):** the M4 live-check log
  (`docs/runbooks/m4-live-check.md`, step 3 repeat, 2026-12-03) records that **a draft lost
  text between 12:43 and 12:48 UTC, cause unexplained**, and that an earlier loss of "one" was
  also unexplained. It also records an undescribed publication of version 46. History
  restored the text, so the safety net worked. But the cause was never found, and the anomaly
  never entered the open issues register.
- **OI-28:** the intermittent autosave crash test is still open, with no phase and no fix.
- **Owner acceptance:** complete 2026-12-07.
- **Status:** **accepted, but FR-07 is incomplete.**

### Phase 4: Public reading experiences

- **Acceptance criteria:**
  - Met against the owner's V1 limits: LCP, CLS, JS ≤ 160 KB and fonts ≤ 205/230 KB.
  - TBT is a tracked diagnostic only (OI-37, owner).
  - Manga reader, OI-26 real 404, publishing within 5 s, axe, 320 px reflow, and reading time
    within ±20% on fabricated samples.
- **Built in R1–R6:**
  - per-work OG images replaced by one static image, by owner decision;
  - Bikram Sambat dates and a remembered language deferred after V1 (OI-11, owner).
- **Hosted:** migration 12 verified. The positive media path on the hosted project (OI-40) is
  **not done**: it is a pre-launch gate.
- **Owner acceptance:** accepted 2026-12-10; R3 and R4 by delegation. Artistic approval is
  reserved for Phase 7.
- **Status:** **accepted with outstanding release gates:** OI-40 and screen-reader listening
  (OI-09).
- **FR-19 (finding A2):** Phase 4 delivered the interface languages and each work's `lang`,
  but **no translation links between works** (see section 2).

### Phase 5: Reader accounts, community and protected works

- **Delivered:** C1–C5, C2b, FR-18 per account, C7 protected works; migrations 13 and 14
  hosted-verified.
- **Acceptance criteria:**
  - "Journeys 3 and 6 in Chromium, WebKit and Firefox": **not met for Firefox journey 3**
    (finding 7, a page crash). Recorded as not passed.
  - "Comments and reactions do not make work pages dynamic": met in the sense that Phase 5
    changed nothing. But work pages have been `no-store` for everyone since Phase 3 (OI-42,
    Phase 8).
- **Hosted:**
  - C1 sign-up and reset **not hosted-checked**;
  - protected positive path **not exercised hosted**;
  - OI-40 open.
- **Owner acceptance:** 2026-12-13, for the automated scope.
- **Status:** **accepted with outstanding release gates.**
- **Register hygiene:** OI-21, the limiter, was closed in substance by migration 13 and
  pgTAP, but its register row is not marked closed.

### FR-22: basic literary search

- **Acceptance criteria:** all met (Admin auth 49050794368 and 49072475304; review
  `docs/security/fr-22-search-review.md`).
- **Deferred by the owner:** body-text search, after V1 (2026-12-13).
- **Open:**
  - F1, search URLs in hosting logs (Phase 8);
  - F2, no folding of word variants (after V1);
  - the Nepali wording.
- **Owner acceptance:** 2026-12-13.
- **Status:** accepted with outstanding release gates.
- **Doc conflict:** the ROADMAP FR-22 section still ends "Owner acceptance pending".

### Phase 6: Visitor analytics

- **Acceptance criteria:** met.
  - ST-16;
  - accuracy exact, within the ±2% required;
  - the beacon is 949 B, under 1 KB;
  - the dashboard has accessible SVG charts with tables.
- **Changed by owner decision:** "uniques" became visitor-days (D-decisions; never called
  unique visitors).
- **Hosted:** migration 15 hosted-verified; Backups before and after.
- **Owner acceptance:** 2026-12-13.
- **Status:** **accepted with outstanding release gates:**
  - analytics inactive until the production settings exist;
  - the trusted address header;
  - hosting logs;
  - expiry on production;
  - Firefox finding 7.
- **Doc gap:** no ADR for the Phase 6 design. ADR-010 still reads "Proposed" and describes
  `analytics_daily` with uniques. DATABASE.md does not describe the analytics tables.

### Option B: hosted restoration

- **Passed:** run 49093492525.
- **Accepted:** 2026-12-13 (`docs/status/2026-12-13-option-b-acceptance-report.md`).
- **Status:** fully complete and accepted.
- **Repeat:** before launch if the backups change materially, then yearly.

## 2. Requirements traceability

### Missed or partial (not deferred by the owner)

| # | Requirement | Evidence | Notes |
|---|---|---|---|
| **A1** | **FR-07** "image with caption" block (Must) | No image or figure node in `src/lib/content/doc/model.ts` or ADR-025. ROADMAP line 231 says "figures/images (M5)", but M5 did not add it | All other FR-07 blocks exist (verse, section break, epigraph, dedication, footnote, pull quote). It needs the model, the editor node, the renderer, media selection, alt text required at publication (DESIGN 7), and protected-work media rules. Reader cost: server HTML only, no JavaScript |
| **A2** | **FR-19** "works may be linked as translations of each other" (Must) | Column `works.translation_group` exists (migration 3, indexed) but **no code uses it**, and 0 works have one. There is no admin control and no "also in English / नेपालीमा पनि" link on work pages | The 2026-12-12 status review marked FR-19 ✅ "translation linking via `translation_group`": **incorrectly**. The Phase 6 plan (section 4) assumed translations exist. A small server-rendered feature; the column is directly writable only through controlled functions since migration 11, so it would likely need a migration |
| A4 | **NFR-01** INP ≤ 200 ms and real-user Web Vitals | No INP measurement in `e2e/support/performance.ts` or any test; no RUM code. TESTING.md says "RUM after launch" | Lab LCP and CLS are measured; INP never is. No phase owns it. RUM would also need a privacy decision |
| A5 | TESTING.md coverage target ≥ 80% (`src/lib`, schemas and actions) | No coverage tool configured | Never measured. TESTING.md also describes Lighthouse CI, component tests and "Vitest + real Supabase" integration layers. The project instead uses its own performance assertions and Playwright against the local stack. The practice is sound; the document is wrong |

### Implemented but insufficiently tested or verified

- **Firefox, Phase 5 journey 3:** C2 profile, export and deletion. Released-Firefox manual check
  is a gate.
- **Hosted positive paths:** C1 registration and reset, the protected-work grant, media
  publication and revocation (OI-40).
- **Screen-reader listening:** NVDA, TalkBack and VoiceOver (OI-09).
- **Autosave crash recovery (OI-28):** intermittent test; re-run-once policy.

### Temporary implementations and workarounds still in place

| Item | Where it is tracked |
|---|---|
| `'unsafe-inline'` scripts on public pages | OI-06, Phase 8 |
| Site `noindex` | OI-13, Phase 8 |
| Work pages `no-store` for everyone | OI-42, Phase 8 |
| Placeholder site name (`src/config/site.ts`) | 0.4g |
| Provisional Nepali strings | OI-08 |
| Built-in Supabase email on development | Phase 8 |
| Turnstile not active | Pre-launch decision |
| Provisional V1 performance limits (160 KB JS, 205/230 KB fonts) instead of 120/160 KB | OI-02, after V1 |
| Synthesised Lora italic | OI-03, Phase 7 |

### Documentation conflicts and outdated statements

| Document | Problem |
|---|---|
| ARCHITECTURE.md | Header still "Proposed — awaiting approval" (approved 2026-12-02). ADR-010 "Proposed", with the pre-Phase 6 design. **No ADR for Phase 6 or FR-22**, although CLAUDE.md requires one for architectural changes. Lines 169–170 still say react-pdf "Use" (ADR-014 corrected it elsewhere) |
| DATABASE.md | Header says 15 files up to migration 14; **migration 15 is applied** (16 in the hosted history). The analytics tables are listed as "Deferred to later phases" |
| TESTING.md | "Last updated 2026-12-02". pgTAP files 080–130 and the Phase 5/6/search E2E suites are not listed. Layers described differently from practice (A5) |
| ROADMAP.md | FR-22 section "Owner acceptance pending" (accepted). Register rows not closed although done: OI-14 (development-only log, status never re-checked), OI-16 and OI-25 (proved in Phase 3 M1), OI-17 (closed in R3 per DESIGN.md), OI-21 (migration 13). OI-10 and OI-20 cite old Dependabot PR numbers. OI-28 has no phase |
| DESIGN.md | "Proposed": expected until Phase 7 acceptance |
| docs/status/2026-12-12-project-status-review.md | FR-19 marked ✅ (A2) |

## 3. Classification of every outstanding item

| Item | Classification | Evidence |
|---|---|---|
| **A1** FR-07 image with caption | **Owner decision before Phase 7 reading design (P7-4).** Either implement it as a small pre-Phase-7 task, or defer it explicitly after V1 | Must requirement, never deferred; affects how essays and stories look |
| **A2** FR-19 translation links | **Owner decision before P7-4**, as for A1 | Must requirement, never deferred; affects the work-page header |
| **A3** Unexplained draft text loss (M4, 2026-12-03) | **Register now (proposed OI-43). Decide before real literature is entered.** Investigating means reading revision metadata of the placeholder work `live-m4-story`, which needs the owner's approval under the standing rules | Content-integrity risk. Valuable originals may now be stored (Option B), so this matters now, not only at launch |
| A4 NFR-01 INP and RUM | **Phase 8 release requirement (proposed).** Add a lab INP measurement; decide on privacy-respecting RUM or record an accepted limitation | No phase owns it today |
| A5 Testing-document reconciliation and coverage | **Before Phase 7: documentation fix.** Coverage measurement: Phase 8 or accepted limitation (owner) | Documentation accuracy |
| A6 Core-document drift (ADRs for Phase 6 and FR-22, DATABASE.md, register rows) | **Before Phase 7: documentation fix.** Docs only, no code | Phase 7 will rely on these documents |
| **A7** Admin auth workflow red on every run: 15 of 15 recent runs, since at least 2026-12-12 | **Recommended before Phase 7 (owner approval: CI change).** One job runs all three browsers, so the known Firefox crash turns the whole workflow red. Each time it was verified by reading per-browser counts (e.g. 49072475304: Chromium + WebKit 154/154). Proposal: give Firefox its own job, never skipped and still red, so a new Chromium or WebKit regression turns a separate job red | Phase 7 will produce many UI PRs; a permanently red signal hides regressions |
| Firefox finding 7 | Phase 8 release gate (owner) | phase-5-review finding 7 |
| Hosted C1, protected positive path, OI-40 | Phase 8 release gates (owner live check) | `docs/runbooks/phase-5-owner-live-check.md` |
| Screen readers (OI-09) | Phase 8 release gate | Owner 2026-12-10/11 |
| Nepali wording review (OI-08), production email, Turnstile, logging condition, access-log review, analytics header and settings, analytics expiry on production, search-query privacy, OI-42, content fidelity, deployment approval | Phase 8 release gates | CLAUDE.md, ROADMAP |
| OI-06, OI-07, OI-13, OI-18, OI-23, OI-24 | Phase 8 | Register |
| OI-03, OI-39, OI-41 subsetting, artistic approval, ornaments, DESIGN.md approval | Approved Phase 7 refinements | ROADMAP Phase 7 |
| OI-37 TBT | Accepted limitation (tracked diagnostic) | Owner 2026-12-10 |
| OI-38 Nepali reading rate | After V1 (calibration) | Register |
| Phase 6 F4, F5 | Accepted limitations | Phase 6 review |
| OI-02 120 KB JS / 160 KB fonts | After V1 (long-term objective) | Owner 2026-12-10 |
| OI-28 autosave flake | **Needs a phase (proposed Phase 8 hardening).** Re-run-once policy until then | Register, no phase |
| Scheduled publishing, RSS (FR-23), body-text search, Bikram Sambat, remembered language (OI-11), per-work OG images, whole-site archive | Post-V1 enhancements, explicitly deferred by the owner. The whole-site archive is Phase 8 | REQUIREMENTS, ROADMAP |
| Dependabot #6 (ESLint 10), #9 (Next/React) | Owner-held or deferred | CLAUDE.md |
| OI-19 TypeScript 7 | Waiting on upstream | Register |

## 4. Technical integrity (read-only, 2026-12-13)

| Area | State |
|---|---|
| Repository | `develop` = `origin/develop` = 5e53c5d, working tree clean. Open PRs: only Dependabot #6 and #9 (held). Merged feature branches still exist locally and on GitHub (`feat/c7-protected-works`, `phase-6-analytics`, `option-b-rehearsal`), as do branches of superseded Dependabot PRs: housekeeping only |
| Migrations | 16 in the hosted history, the same 16 files in `supabase/migrations`, in order, the last being `analytics`. 14 pgTAP files |
| Security | RLS on 28 of 28 tables (`public`, `private`). Security advisor: 1 WARN, leaked-password check (OI-23, accepted, needs a paid plan). 10 INFO "RLS enabled, no policy" on `private` tables: deliberate deny-all tables reached only through definer functions, documented in the migration 13 runbook. `log_statement = ddl` (key logging condition met on development). Unchanged since the Option B verification |
| Automated tests | CI, Database, Backup restore test, drill and rehearsal: green on the latest relevant commits. Admin auth red because of Firefox finding 7 (A7); Chromium and WebKit 154/154 on 49072475304 |
| Backups | Nightly Backup green (49089138091, scheduled). Restore test, drill and hosted rehearsal passed |
| Performance | Asserted in Admin auth: JS 156 KB (listings) and **159 KB (work pages), limit 160: 1 KB of headroom**; fonts 199 KB (227 KB on Nepali work pages, limit 230); LCP about 0.8 s lab; CLS ≤ 0.003 |
| Dependency security | `npm audit`: **0 vulnerabilities** (production and all). The Dependabot alert list could not be read: the `gh` token lacks the scope, and no scope was requested |
| Infrastructure | Development database 15 MB (Free plan 500 MB); 30 Storage objects; one active Supabase project. **Laptop: 2.1 GB free on C:**, down 0.6 GB since 2026-12-12; Phase 7 must keep heavy work in CI |
| Documentation | See section 2 |

## 5. Completion matrix

| Phase | Implementation | Testing | Hosted verification | Owner acceptance | Outstanding requirements | Official status |
|---|---|---|---|---|---|---|
| 0 Planning | Complete (0.4d, 0.4g deferred by owner) | n/a | n/a | 2026-12-02 | Site name; SMTP (Phase 8) | **Fully complete and accepted** |
| 1 Foundation | Complete | CI green since 2026-12-02 | n/a | 2026-12-02 | OI-06, OI-13, OI-18 (Phase 8) | **Fully complete and accepted** |
| 2 Database and security | Complete | pgTAP, structural guards | Applied and verified 2026-12-03 | 2026-12-03 | — | **Fully complete and accepted** |
| 3 Author dashboard | **FR-07 image-with-caption block missing (A1)**; rest complete | All listed AC; OI-28 flake | Migrations 8–11 verified; live checks; M5 owner acceptance | 2026-12-07 | A1; A3 anomaly unregistered | **Accepted, but partially complete against FR-07** |
| 4 Public reading | **FR-19 translation links missing (A2)**; rest complete | All AC under V1 limits | Migration 12 verified; OI-40 open | 2026-12-10 | A2; OI-40; screen readers | **Accepted with outstanding release gates; partially complete against FR-19** |
| 5 Readers, community, protected works | Complete | Chromium, WebKit ✅; Firefox journey 3 ❌ | Migrations 13–14 verified; C1 and protected path not hosted-checked | 2026-12-13 | Firefox; hosted checks; email; Turnstile | **Accepted with outstanding release gates** |
| FR-22 search | Complete (body text deferred) | All three browsers | No hosted component needed | 2026-12-13 | F1 hosting logs; wording | **Accepted with outstanding release gates** |
| 6 Analytics | Complete | All AC; accuracy exact | Migration 15 verified | 2026-12-13 | Production settings, header, logs, expiry | **Accepted with outstanding release gates** |
| Option B | Complete | Fabricated proofs | Hosted rehearsal 49093492525 | 2026-12-13 | Repeat before launch if needed | **Fully complete and accepted** |

## 6. Verdict

1. **Are Phases 0–6 officially complete according to their approved acceptance criteria?**
   - **Owner acceptance:** yes, every phase has it.
   - **Phases 0–2:** met their AC in full.
   - **Phases 3, 4 and 6:** met their listed AC under the owner's V1 limits.
   - **Phase 5:** one AC is unmet, Firefox journey 3. It was accepted explicitly as a gate.
   - **The AC lists themselves are incomplete:** they did not include every requirement
     assigned to these phases (A1, A2).
2. **Has every approved V1 functional requirement assigned to these phases been implemented?**
   **No.**
   - FR-07's image-with-caption block (A1) and FR-19's translation linking (A2) are missing,
     and neither was deferred by the owner.
   - NFR-01's INP and real-user measurement (A4) is unmeasured and unowned.
   - Every other Must FR is implemented. FR-09 scheduling, FR-23 and FR-22 body text are
     deferred by the owner.
3. **Are there unfinished tasks that should be completed before Phase 7?** Yes, small ones:
   - owner decisions on A1 and A2: build them now, or defer them explicitly;
   - registering A3 and deciding how to investigate it;
   - the documentation reconciliation (A5, A6);
   - preferably, the Admin auth job split (A7).

   None needs a dependency. If A1 or A2 is built, it needs one owner-applied migration at most
   (A2 probably; A1 possibly none).
4. **Are any requirements incorrectly marked as completed?** Yes:
   - FR-19, in the 2026-12-12 status review;
   - FR-07, implicitly, through Phase 3's "complete" status, although its "figure" scope item
     was never delivered;
   - in the register, the reverse also occurs: several rows are done but not marked closed, and
     the FR-22 section still says acceptance is pending.
5. **Is the website technically ready to enter Phase 7?** **Yes, for P7-0 and P7-1**, which
   change only test screenshots and add a development-only specimen page.
   - Repository clean; database consistent; backups proven; 0 known vulnerabilities; budgets
     within limits.
   - Phase 7 must respect the 1 KB JavaScript headroom and the 2.1 GB of free disk.
6. **Can the owner proceed with artistic design without revisiting unfinished core
   functionality?** **Not entirely.**
   - Design can start now.
   - The reading-page milestone (P7-4) should wait until A1 and A2 are decided, because
     illustrations inside text works and translation links change what the reading pages must
     present.
   - If both are deferred after V1, Phase 7 can proceed without any return to core work.

## Decisions requested

1. **A1 (FR-07, image with caption).** Implement before P7-4, or defer after V1?
2. **A2 (FR-19, translation links).** Implement before P7-4, or defer after V1?
3. **A3 (unexplained draft text loss).** Register as OI-43. May Claude read the revision
   metadata of the placeholder work `live-m4-story`? Times, reasons and lengths only, never
   other works and never their text.
4. **A4.** Assign INP and RUM to Phase 8.
5. **A5 and A6.** Approve a documentation-only reconciliation commit.
6. **A7.** Approve splitting Firefox into its own Admin auth job, never skipped and still
   reported red.

Nothing in this audit changes a release gate. All gates listed in CLAUDE.md stay open.

## Official closure (owner, 2026-12-14)

**The owner officially accepted the functional remediation and closed A1 and A2:**
- FR-07, the image-with-caption block, including image-only publishing;
- FR-19, owner-controlled translation links.

**Also accepted:**
- the 80% line coverage requirement and its CI enforcement (statements, branches and functions
  reported only);
- the documentation reconciliation (A5, A6);
- independent browser jobs (A7);
- migration 16, with its security verification, pre- and post-migration Backups (49138314235,
  49139787944), the hosted functional check, and the clean-up of the placeholder
  (`docs/status/2026-12-14-fr07-fr19-hosted-verification.md`).

**OI-43** stays closed as recorded: fixed and verified, with the historical cause not
conclusively identified (`docs/status/2026-12-13-oi-43-content-integrity.md` sections 8 and 9).

**Phases 0–6 are functionally complete and officially accepted within their approved scope.**
No manual check that was not performed, and no failing test, is reported as passed.

| Phase | Implementation | Testing | Hosted verification | Owner acceptance | Official status (2026-12-14) |
|---|---|---|---|---|---|
| 0 Planning | Complete (0.4d, 0.4g deferred by the owner) | n/a | n/a | 2026-12-02 | **Complete and accepted** |
| 1 Foundation | Complete | CI green | n/a | 2026-12-02 | **Complete and accepted** (OI-06, OI-13, OI-18 in Phase 8) |
| 2 Database and security | Complete | pgTAP, structural guards | Applied and verified 2026-12-03 | 2026-12-03 | **Complete and accepted** |
| 3 Author dashboard | Complete, **FR-07 included** | Unit (coverage ≥ 80% enforced), pgTAP 140, E2E Chromium and WebKit | Migrations 8–11 and 16 verified; hosted image upload, image-only publication, serving and revocation | 2026-12-07; FR-07 2026-12-14 | **Complete and accepted** |
| 4 Public reading | Complete, **FR-19 included** | All AC; pgTAP 150; E2E Chromium and WebKit | Migration 12 verified; hosted translation links | 2026-12-10; FR-19 2026-12-14 | **Complete and accepted, release gates open** |
| 5 Readers, community, protected works | Complete | Chromium and WebKit ✅; Firefox finding 7 ❌ | Migrations 13–14 verified; reader authentication and protected path **not hosted-checked** | 2026-12-13 | **Complete and accepted, release gates open** |
| FR-22 search | Complete (body text after V1) | All three browsers | No hosted component | 2026-12-13 | **Complete and accepted, release gates open** |
| 6 Analytics | Complete (inactive until Phase 8 settings) | All AC | Migration 15 verified | 2026-12-13 | **Complete and accepted, release gates open** |
| Option B | Complete | Fabricated proofs | Hosted rehearsal 49093492525 | 2026-12-13 | **Complete and accepted** |

**Outstanding release gates (Phase 8; none is passed):**
1. Firefox finding 7: the CI failure, and the manual check in a released Firefox.
2. Hosted reader authentication: registration, sign-in and reset (C1).
3. Hosted protected-work verification, positive path, including **protected figures**.
4. Hosted chapter-image verification.
5. Hosted media verification not covered on 2026-12-14: OI-40 media publication and revocation
   in the remaining cases (covers, PDFs, manga).
6. Accessibility: screen-reader listening (NVDA, TalkBack, VoiceOver) and the accessibility
   review.
7. The Nepali wording review (`docs/i18n/ne-ui-review.md`).
8. Production email, the Turnstile decision, and the production security configuration (key
   logging condition, trusted address header).
9. Analytics: privacy review, activation settings, and reliable identifier expiry on production.
10. INP and real-user Web Vitals.
11. Production caching (OI-42) and privacy: access-log review for search and analytics URLs.
    Caching must never weaken protected-work access, revocation or reader privacy.
12. Disaster recovery without the original source project (`docs/runbooks/backup-restore.md`
    section 9).
13. The content-fidelity sign-off with the owner's own works.
14. The final integrated regression suite.
15. **Explicit owner deployment approval.**

## Follow-up (2026-12-14)

**A3 / OI-43: closed by the owner, fixed and verified; historical cause not conclusively
identified.** Evidence: `docs/status/2026-12-13-oi-43-content-integrity.md` sections 8 and 9.
A1 (FR-07) and A2 (FR-19): migration 16 applied by the owner and verified; PR #13 merged
(25eb13d); hosted functional check passed and cleaned up (`docs/status/2026-12-14-fr07-fr19-hosted-verification.md`). The
matrix rows for Phases 3 and 4 below are updated. **Owner acceptance of the functional
remediation is pending.** All release gates remain open.

| Phase | Implementation | Testing | Hosted verification | Owner acceptance | Outstanding requirements | Official status (2026-12-14) |
|---|---|---|---|---|---|---|
| 3 Author dashboard | Complete, **FR-07 included** (image-only works publishable) | Unit, pgTAP 140, E2E Chromium and WebKit; coverage 80% enforced | Migration 16 verified; hosted image upload, publication, serving and revocation passed | 2026-12-07; FR-07 **pending** | — (OI-43 closed 2026-12-14) | **Complete; FR-07 awaiting owner acceptance** |
| 4 Public reading | Complete, **FR-19 included** | Unit, pgTAP 150, E2E Chromium and WebKit | Hosted link, visible links both ways, JSON-LD, `hreflang` unchanged, unlink by purge passed | 2026-12-10; FR-19 **pending** | OI-40; screen readers | **Accepted with outstanding release gates; FR-19 awaiting owner acceptance** |
