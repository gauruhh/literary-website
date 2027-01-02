# Master project checklist

**The single authoritative record of what is done, what remains and what waits for the owner.**
Created 2026-12-18 (P7-5 D, master reconciliation). Owner: the founder (sole author, creative
director, final decision-maker). Developer: Claude Code (sole developer). Independent reviewer
and planning consultant: Codex Desktop (owner, 2026-12-18; parallel development cancelled).

**Sources reconciled:** CLAUDE.md, AGENTS.md, REQUIREMENTS.md (FR-01–FR-29, NFR, SR), ROADMAP.md
(phases, OI register), ARCHITECTURE.md, DATABASE.md, DESIGN.md, TESTING.md,
`docs/plans/phase-7-plan.md` (sections 9a, 9b), `docs/plans/phase-7-feature-proposals.md`, the
owner's briefs (the private 26-section brief of 2026-12-17, kept on the owner's laptop, and the
P7-5 D instructions of 2026-12-18; both summarised in section 14), the phase reports in `docs/status/`, the
security reviews in `docs/security/`, `docs/i18n/ne-ui-review.md`, the local design references
(`docs/design/`, untracked: their decisions are recorded here in words, without images or
private material), the code and the tests.

**Rules for using it:**

- **Newest explicit owner decision wins.** Older decisions stay in their reports; section 11
  lists what was superseded.
- **Accepted work is preserved, not rebuilt.** It is regression-tested inside later milestones.
  It is reopened only for a genuine regression, a missing approved requirement, a newer owner
  decision, a security issue or a documented verification obligation.
- **One entry per underlying requirement.** Existing identifiers (FR, NFR, SR, OI, findings,
  D-decisions) are cross-referenced, not duplicated.
- **Statuses** (one per entry):
  - **ACCEPTED:** implemented and accepted by the owner; preserve it.
  - **VERIFICATION ONLY:** implemented; a functional, hosted, device, performance or owner check
    remains.
  - **PARTIAL:** implemented in part; specific functions are still missing.
  - **MISSING:** a confirmed requirement with no implementation.
  - **DESIGN ONLY:** every function exists; only the approved presentation remains.
  - **OWNER DECISION / OWNER CONTENT:** waiting for the owner's choice or material.
  - **ACTIVATION PENDING:** code exists; a hosted migration or setting needs approval.
  - **OPEN DEFECT / INVESTIGATION:** a confirmed problem / a possible one needing evidence.
  - **DEFERRED / SUPERSEDED / OUTSIDE V1:** postponed beyond V1 / replaced by a newer decision /
    excluded.
- **A page existing does not make it complete.** A surface is complete only when every
  requirement listed for it is ACCEPTED (section 15). A shared requirement (for example Start
  reading on chaptered stories and manga) has one entry, built once, and is cross-referenced
  elsewhere.
- **Priority:** P1 (blocks V1 or a reader journey) · P2 (V1, normal) · P3 (V1 polish or
  verification).
- **Updated at every milestone** (section 2.2, step 10). CLAUDE.md stays short and points here.

## 1. Current status (2026-12-26)

- **Phases 0–6:** functionally complete and accepted within their approved scope; every release
  gate stays open (section 9).
- **Phase 7:** P7-0 to P7-5 D accepted (P7-5 D, this reconciliation: accepted by the owner
  2026-12-18 with documentation clarifications). **P7-5 E (interaction polish) approved
  2026-12-18** (`docs/plans/p7-5-e-interaction-polish-proposal.md`).
  - **E1 accepted by the owner 2026-12-18**, conditionally; the conditions are met (E1 report
    section 10; corrections 1c869e4, 2675ce6).
  - **E2 (the returning header) authorised and built**, pushed 8a45741. CI found K1 (an E1 theme
    fade) and K2 (Firefox Back to top); the owner chose K1 option B and approved K2. The
    corrections went out in one corrective push (8c6a405); CI is green apart from Firefox finding
    7 and the design review is clean. **E2 accepted by the owner 2026-12-18** (8c6a405, report
    05a532d).
  - **E3 authorised 2026-12-18** (navigation and search, full scope). The existing header stays
    as built (NAV-01, owner's superseding decision). Baseline: work 164,085 B, chapter 164,066 B
    (headroom 266/285 B); no added script on text reading pages.
  - E2 runs under the owner's **E2-only JavaScript exception** (section 3.10, HDR-01;
    `phase-7-plan.md` section 9b).
  - **E3 built (2026-12-19;** report `docs/status/2026-12-19-phase-7-p7-5-e3-report.md`):
    full-screen phone menu (NAV-02), search page S2 (SEARCH-01 to -03, -05 to -07), desktop pill
    opening the search page (SEARCH-08, owner's update: no popover), ACCT-05 (development-only
    cause). No script added: every page 11 B smaller than the E2 baseline.
  - **HDR-01 regression corrected inside E3 (owner's observation, 2026-12-24; authorised
    2026-12-25):** after Back to top, or a header link chosen by mouse or touch, the header stayed
    shown for good. Cause, reproduced in Chromium, Firefox and WebKit: the header's own focus (the
    `#top` target) or a mouse-focused header link counted as "focus inside". Now only keyboard
    focus on a header control (`:focus-visible`) or the open menu keeps it in view; regression
    tests 10c and 10d.
  - **E3 accepted by the owner 2026-12-25** (pushed 330ccee, code 04f19c1, report d182838). The first push (02700c0) had four findings of its
    own; the approved corrective push fixed them. Required checks pass except Firefox finding 7.
    Work 164,076 B, chapter 164,057 B, listing 161,693 B: all below E2. Report sections 4 to 4b.
- **Integrated 2026-12-25:** Phase 7 up to P7-5 E is in `develop` as one squash commit (22a2a33,
  files identical to 330ccee). PRs #14 to #18 are closed and every branch is kept; public history
  was not rewritten. **P7-5 F** was accepted and integrated the same day: one squash commit
  (edd1aaf, PR #19, files identical to 97f1efd); its branch is kept. **P7-6 A** was
  accepted the same day (81ed6e6, draft PR #20, not merged). **P7-6 B** (draft PR
  #21, not merged) was accepted for development progression 2026-12-26, and COVER-01 to COVER-03 for
  functional completion the same day.
- **Remaining Phase 7 authorised as a whole (owner, 2026-12-26):** the Phase 7 design audit (`phase-7-design-audit-2026-12-26.md`) is
  reviewed. **P7-6 C is defined as the reader-facing system screens.** The same day the
  owner authorised Claude to design and build all remaining Phase 7 work through P7-8 A and to prepare P7-8 B
  (plan section 9b). Live state: `phase-7-progress.md`. Every open owner decision: audit section 9.
- **Hosted:** the dev Supabase project has migrations 1–16. Migrations 17 (favourites) and 18
  (completion) are written, tested in CI and security-reviewed, but **not applied**.
- **Not deployed.** No production project, domain, email provider or monitoring yet.

### 1.1 Accepted milestones and their evidence

| Milestone | Accepted | Evidence |
|---|---|---|
| Phase 0 planning (vision, requirements, architecture) | 2026-12-02 | REQUIREMENTS.md, ARCHITECTURE.md (stack and plan approved) |
| Phase 1 foundation (app shell, `/ne` `/en`, themes, CI) | 2026-12-02 | ROADMAP Phase 1 status |
| Phase 2 database and security (schema, RLS, MFA claims, admin protections) | 2026-12-03 | `docs/security/phase-2-review.md`; pgTAP in CI |
| Phase 3 Author dashboard (M1–M6: admin auth, editor, autosave, revisions, offline recovery, publishing, Trash, chapters, collections, media, PDF, image and HTML manga import, export) | 2026-12-07 | `docs/security/phase-3-review.md`, `docs/runbooks/m5-owner-acceptance.md` |
| Phase 4 public reading (catalogues, work and chapter pages, readers, collections, true 404) | 2026-12-10 | `docs/security/phase-4-review.md` |
| Phase 5 reader accounts, comments, reactions, moderation, protected works (C1–C7, FR-18) | 2026-12-13 | `docs/security/phase-5-review.md` (automated scope) |
| FR-22 basic search (catalogue fields, both languages) | 2026-12-13 | `docs/security/fr-22-search-review.md` |
| Phase 6 analytics (first-party, DNT/GPC, aggregates; inactive until hosting settings exist) | 2026-12-13 | `docs/security/phase-6-review.md` |
| Option B hosted restoration rehearsal | 2026-12-13 | `docs/status/2026-12-13-option-b-acceptance-report.md` (run 49093492525) |
| Phase 0–6 audit; OI-43 closed (2026-12-14) | 2026-12-13/14 | `docs/status/2026-12-13-phase-0-6-completion-audit.md`, `…-oi-43-content-integrity.md` |
| FR-07 image with caption and image-only works; FR-19 translation links (migration 16) | 2026-12-14 | `docs/status/2026-12-14-fr07-fr19-hosted-verification.md` |
| P7-0 baseline, P7-1 specimens | 2026-12-16 | ae2a67b; `docs/status/2026-12-16-phase-7-p7-0-p7-1-review.md` |
| P7-2 foundations (tokens, Gelasio with true italic, Noto Serif Devanagari, scales, icons) | 2026-12-16 | f6f20f7, report 4107a18 |
| P7-3 header, phone header, Option C footer, shared cards | 2026-12-16 | f67f0cc, report 6ebba96 |
| P7-4 home, catalogues, Collections & Series index, Recently published, search filters, real covers, favourites code | 2026-12-17 | 49a96db, report f2654e7 |
| P7-5 A reading pages (opening, closing mark, intermediate chapters, D4 emoji, D5 code, dates) | 2026-12-17 | dd1e92f, report 1d73f69 |
| P7-5 B poetry openings, collection pages, cards, phone search filter rows | 2026-12-17 | 51884bf, c95ae02, report bb1c959 |
| Ending order and newest-first comments | 2026-12-17 | 17e3525 / 88bc36f, report d1a8544 |
| P7-5 C manga and PDF readers, owner's reader fixes, About placeholders | 2026-12-18 | 39cd2b1, report 7f84aa6 |
| P7-5 D master reconciliation (this checklist) | 2026-12-18 | Commit 7b3b450 and the clarifications that follow it |

**Corrections to the historical classification in the owner's 2026-12-18 list:** manga and PDF
reading were built in **Phase 3 M5** (with the importer) and presented publicly in Phase 4;
search (FR-22) was accepted **between Phase 5 and Phase 6**, not in Phase 6. Nothing else in that
list needed correcting.

## 2. Phase-by-phase roadmap and acceptance structure

### 2.1 Working roadmap (owner, 2026-12-18)

Official Phase 7 and 8 history is preserved; these are working subdivisions.

| Step | Scope | Status | Depends on |
|---|---|---|---|
| P7-5 D | Master reconciliation (this document) | **Accepted 2026-12-18** | — |
| P7-5 E | Interaction polish: E1 small feedback; E2 returning header; E3 phone menu, desktop search panel, revised search page (sections 3.7–3.10) | **Approved 2026-12-18** (`p7-5-e-interaction-polish-proposal.md`, the recorded E2/E3 scope); **E1 accepted 2026-12-18** (conditional, conditions met: code 9d9d720 + corrections 1c869e4, 2675ce6; report `2026-12-18-phase-7-p7-5-e1-report.md` section 10); **E2 accepted 2026-12-18** (corrections 8c6a405, report 05a532d; K1, K2, OI-S3 closure accepted); **E3 authorised 2026-12-18** (full scope, with the header decision: NAV-01); **E3 accepted 2026-12-25 (code 04f19c1, pushed 330ccee, report d182838)** (report `2026-12-19-phase-7-p7-5-e3-report.md`; no script added) | — |
| P7-5 F | Remaining reading functionality: chapter sidebar and phone chapter list, Start/Continue reading, reading times, collection membership and discovery, manga landing | **Accepted by the owner 2026-12-25** within its implemented and verified scope (1335c17, integrated as edd1aaf through PR #19; required checks pass except Firefox findings 7 and 12; `2026-12-25-phase-7-p7-5-f-report.md`) | — |
| P7-6 A | Manga and PDF refinements: completion on tall final pages (MANGA-03), PDF items, reader verification | **Accepted by the owner 2026-12-25** (81ed6e6, report eb62995; draft PR #20, not merged; required checks pass except Firefox findings 7 and 12) (`2026-12-25-phase-7-p7-6-a-report.md`) | — |
| P7-6 B | **Starts with AUTH-01 (return path) and AUTH-03 (D7 wrong-email correction)** (owner's scheduling approval, 2026-12-18), then protected publication presentation, unlocking states, protected media | **Accepted for development progression 2026-12-26** with finding 13 open (ff425df, draft PR #21, not merged); look of the protected screens not separately approved (`2026-12-25-phase-7-p7-6-b-report.md`) | — |
| P7-6 C | Reader-facing system screens: 404, general errors, loading, confirmation dialogs, offline and reconnection messages, visual review of the protected-work screens (owner, 2026-12-26) | **Built 2026-12-26** (draft PR #22), look and wording approved by the owner 2027-01-01 (section 3.20) | — |
| P7-7 A | Authentication presentation: sign-in, registration, password recovery, show/hide, Continue as guest; **verifies AUTH-01 and AUTH-03 without rebuilding them**; investigates OI-S8 and OI-S9 (owner, 2026-12-25) | **Built 2026-12-26** (draft PR #22), look and wording approved by the owner 2027-01-01 (section 3.20) | OD-09 |
| P7-7 B | Reader account: sections, avatar consistency, preferences, protected works, security, privacy | **Built 2026-12-26** (draft PR #22), look and wording approved by the owner 2027-01-01 (section 3.20) | OD-10 |
| Reader checkpoint | Integrated reader-facing review before Author Studio | **Done 2026-12-26** within P7-8 A | P7-5 E to P7-7 B |
| P7-7 C | Author dashboard | **Built 2026-12-26** (draft PR #23), look and wording approved by the owner 2027-01-01 (section 3.20) | OD-11 (layouts approved first) |
| P7-7 D | Works management and new-work creation | **Built 2026-12-26** (draft PR #23), look and wording approved by the owner 2027-01-01 (section 3.20) | OD-11 |
| P7-7 E | Writing editor and focus mode (incl. the toolbar band, STUDIO-12) | **Built 2026-12-26** (draft PR #23), look and wording approved by the owner 2027-01-01 (section 3.20) | OD-11 |
| P7-7 F | Remaining Author Studio (collections, media, manga, PDF, moderation, analytics, Trash, admin sign-in and MFA presentation) | **Built 2026-12-26** (draft PR #23), look and wording approved by the owner 2027-01-01 (section 3.20) | OD-11 |
| P7-8 A | Complete visual review of every template and state, including VIS-01 to VIS-04 (section 9) and the home tile proportions (HOME-10) | **Built 2026-12-26** (draft PR #23); results in the final report, look and wording approved by the owner 2027-01-01 (section 3.20) | all P7 |
| P7-8 B | Artistic acceptance (DESIGN.md "Approved") | **Look and wording APPROVED by the owner 2027-01-01** (section 3.20). Final technical acceptance of Phase 7 is still open: it depends on the GitHub results of the sixth push and on Codex's independent review | P7-8 A |
| Phase 8 A | Final branding and owner content (may be supplied earlier) | Waiting for owner | section 8.2 |
| Phase 8 B | Migrations 17 and 18 (when approved), hosted verification | Planned | owner approvals, Backups |
| Phase 8 C | Security, privacy, recovery | Planned | — |
| Phase 8 D | Accessibility and performance acceptance, Firefox, devices | Planned | — |
| Phase 8 E | Production infrastructure and SEO | Planned | OD-16 to OD-20 |
| Phase 8 F | Final integrated verification with owner-approved real content | Planned | everything above |
| Phase 8 G | Owner launch approval (readiness report, costs) | Planned | 8 F |
| Phase 8 H | Authorised launch and 28-day monitoring | Planned | 8 G |

**Changes to the owner's order:**

1. **Approved (scheduling only, owner 2026-12-18):** AUTH-01 and AUTH-03 (including D7) are done
   together at the **beginning of P7-6 B**. The original reading destination is preserved through
   the whole authentication journey. P7-7 A then verifies them without rebuilding.
2. **Suggestion, not decided:** migration 17 and 18 activation (Phase 8 B) can be brought forward
   individually when the owner wants favourites or completion labels visible on the dev site for
   design review. Each needs its own approval and Backups (section 7).
3. Everything else keeps the owner's order.

### 2.2 Milestone rules (owner, 2026-12-18)

Before each implementation milestone, a short table: what exists, what was accepted, what is
missing, what will change, what stays untouched, the verification, the open owner decisions.

Every milestone has: (1) defined scope; (2) the requirements it serves; (3) boundaries;
(4) acceptance criteria; (5) test results; (6) visual evidence where relevant; (7) known
limitations; (8) an independent review opportunity (Codex); (9) owner acceptance; (10) this
checklist updated; (11) the next milestone named.

Within an authorised milestone, routine technical decisions are made without asking; meaningful
questions are grouped. Independent authorised work continues while a decision is pending. No
milestone for every small adjustment. Unrelated, previously acknowledged limitations are carried
forward openly. New security problems, literary-integrity failures and milestone-blocking defects
are resolved.

### 2.3 Standing verification rules

- **Laptop:** 8 GB RAM. One heavy build at a time, conservative browser workers, no lingering
  servers or watchers; authenticated and database tests run in CI (no local Docker, ADR-016).
- **Widths:** 320, 390, 487 (manga regression), 820, 1440 px and the existing ultra-wide width;
  short windows; 200% zoom. Both languages where applicable, both themes and the device theme,
  keyboard, touch, reduced motion, Chromium, Firefox and WebKit.
- **Emulation is not a device test:** physical phones (iPhone Safari, Android Chrome) are
  recorded separately.
- **Screen-reader listening:** NVDA (Windows), TalkBack (Android), VoiceOver (iPhone); automated
  axe never completes accessibility acceptance.
- **Budgets (enforced, never raised to pass):** first-load JS ≤ 160 KB (the check passes up to
  164,351 bytes, the rounded figure); fonts ≤ 205 KB, 230 KB on Nepali work pages; LCP ≤ 2.5 s;
  CLS ≤ 0.1. **Long-term objective:** JS ≤ 120 KB. **Reported, not enforced:** TBT 200 ms (OI-37).
  **INP ≤ 200 ms:** Phase 8 (NFR-01).
- **Text-reading pages get no added JavaScript** without separate owner approval. Last accepted:
  work 163,818–163,819 B, chapter 163,798–163,799 B (Batch C; chunk-by-chunk comparison not
  repeated).
- **Before an authorised push:** check artifact storage (300 MB CI cap, `scripts/ci/artifact-headroom.sh`),
  estimate the evidence size, keep permanent evidence locally under
  `..\Phase 7 design evidence` (never deleted or moved).
- **Fabricated, labelled placeholders only.** Real literary material needs separate authorisation
  and never enters public fixtures or CI evidence.

## 3. Reader-facing register

`Now` cites the code or acceptance evidence. `Done when` is the acceptance criterion.

### 3.1 Home (FR-01)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| HOME-00 | Four newest eligible works, browse by form, collections, responsive, empty states | ACCEPTED | P7-4 (`HomeCatalogue.tsx`) | Preserve; regression only | — | — | — |
| HOME-01 | Final website name | **APPROVED by the owner 2027-01-01**, on the site and in the Author Studio | **Gauruh**, by Gaurab Subedi (`src/config/site.ts`) | — | P7-8 B | P1 | — |
| HOME-02 | Original smiley/logo | **APPROVED by the owner 2027-01-01** | The owner's original artwork (`Logo.tsx`), since 2027-01-01 also in the Author Studio; the placeholder ring is gone | — | P7-8 B | P1 | — |
| HOME-03 | Signature | **APPROVED by the owner 2027-01-01** | The owner's original signature: footer, About, system screens | — | P7-8 B | P2 | — |
| HOME-04 | Homepage introduction | OWNER CONTENT | Placeholder | Owner's wording, both languages | 8 A | P1 | Yes |
| HOME-05 | Favourites heading | OWNER CONTENT | Placeholder heading | Owner's wording | 8 A | P2 | Yes |
| HOME-06 | Three favourite works | OWNER CONTENT | Admin panel exists (`FavouritesPanel.tsx`) | Owner selects after migration 17 | 8 A | P2 | Yes |
| HOME-07 | Favourites hosted activation | ACTIVATION PENDING | Migration 17 unapplied | MIG-17 (section 7) | 8 B | P2 | Yes |
| HOME-08 | Returning header | Cross-reference | — | Tracked once as HDR-01 | P7-5 E | — | — |
| HOME-09 | Interaction polish | Cross-reference | — | Tracked once as POL-01 to POL-08 | P7-5 E | — | — |
| HOME-10 | Final responsive acceptance, and the cover tile proportions: 16:10 kept for now, 4:3 compared with fabricated artwork (audit section 6; owner, 2026-12-26) | DECIDED: 4:3 (owner, 2026-12-30, final corrections, section 10); built 2026-12-26 | 4:3 tiles, every cover whole: upright covers are larger than in 16:10, wide ones lose little | Final responsive acceptance with P7-8 B | P7-8 | P3 | Yes |

### 3.2 Catalogues and Recently published

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| CAT-00 | Four catalogues: one latest feature, no duplicate, all eligible works listed, protected metadata only, real covers and fallback, poetry openings, ordering, empty states; Recently published with form filters | ACCEPTED | P7-4, P7-5 B (`FormPage.tsx`, `LatestPage.tsx`) | Preserve | — | — | — |
| CAT-01 | Completion labels on cards | ACTIVATION PENDING | Code exists (migration 18 fallback hides them) | After MIG-18: labels show for ongoing/complete only | 8 B | P2 | Yes |
| CAT-02 | Long titles, Nepali typography, phone layouts | VERIFICATION ONLY | Design review states | P7-8 A with long fabricated titles | P7-8 | P3 | — |

### 3.3 Collections and series (FR-21)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| COL-00 | Index, grouping by form, typographic covers (option c), description, count, Start reading, numbered owner order, locks, empty handling | ACCEPTED | P7-4, P7-5 B | Preserve | — | — | — |
| COL-01 | Total reading time where reliable | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `collectionMinutes`; left out unless every entry is a public text with a known time | Sum of known times for text works; shown only when every listed work has a reliable estimate (no manga, images, PDFs or protected works guessed); otherwise omitted | P7-5 F | P3 | — |
| COL-02/03 | "More collections": up to two others, current excluded, hidden when none | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `otherCollections`; current and empty ones left out | Two eligible collections, public metadata only, no empty section | P7-5 F | P3 | — |
| COL-04 | Explore all collections at the end | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | Collection page, last line | Link at the collection page's end | P7-5 F | P3 | — |
| COL-05 | Phone bookshelf / compact covers | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | Sideways shelf on phones (CSS scroll snap) | Swipeable shelf on phones per reference | P7-5 F | P3 | — |
| COL-06 | Previous/next works within a collection | ACCEPTED | Read next (`WorkEnding.tsx`, `uniqueNeighbours`) | Preserve | — | — | — |
| COL-07 | Membership near the work opening (quiet link) | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `Membership.tsx` | One quiet line under the title: "In: <collection>" | P7-5 F | P2 | — |
| COL-08 | Works in several collections | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | Two by name, then "and N more" | Opening line shows at most one or two, then "and N more" without clutter | P7-5 F | P3 | — |
| COL-09 | No collection-level comments or reactions | ACCEPTED (rule) | — | Keep | — | — | — |

### 3.4 Individual literary reading (FR-02, FR-04, FR-07, FR-17, FR-19)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| READ-00 | Poems, standalone stories, writings, essays, image-only works, figures, epigraphs, dedications, footnotes/sidenotes, section breaks, exact verse whitespace | ACCEPTED | Phases 3–4, FR-07, P7-5 A | Preserve; content-fidelity matrix (section 8.4) | — | — | — |
| READ-01 | Opening membership link | Cross-reference | — | Tracked once as COL-07 | P7-5 F | — | — |
| READ-02 | Dates | ACCEPTED | "16 Dec 2026" / "१६ डिसेम्बर २०२६" everywhere (owner, Batch A review) | Keep; a long reading-page date only if the owner asks (OD-14) | — | — | Optional |
| READ-03 | Metadata line (form, language, time, chapters, images) | ACCEPTED | `ReadingHeader`, `facts` | Preserve | — | — | — |
| READ-04 | Reading time | ACCEPTED (works) | `estimateReadingMinutes` | Chapters: CHAPTER-05; calibration after V1 (OI-38) | — | — | — |
| READ-05 | Translation links | ACCEPTED | FR-19 | Preserve | — | — | — |
| READ-06/11 | Long-form layout, phone margins, line lengths | ACCEPTED | D12 (21/18 px, 40 rem) | P7-8 review | P7-8 | P3 | — |
| READ-10 | Mixed Nepali and English | VERIFICATION ONLY | `lang` on every container | Content matrix row; owner's eye | 8 F | P2 | Yes |

### 3.5 Chaptered stories: landing and chapters (FR-03)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| STORY-00 | Chapter list with parts, parent body kept, local resume | ACCEPTED | `WorkView.tsx`, `ResumeLink` | Preserve | — | — | — |
| STORY-01 | Prominent Start reading | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `WorkActions.tsx` | A primary "Start reading" to chapter 1 above the list | P7-5 F | P1 | — |
| STORY-02 | Continue reading hierarchy | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | Continue takes the place of Start; nothing moves | Returning readers see Continue first, Start reading secondary; no script added (the existing island only) | P7-5 F | P2 | — |
| STORY-03 | Restart without losing progress | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | Shown to returning readers; a story keeps the saved place until they scroll in chapter 1 | Start from the beginning visible; saved place kept | P7-5 F | P3 | — |
| STORY-04 | Total reading time | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `getWorkMinutes`; cached with the work, public works only | Only when reliable (sum of chapter estimates) | P7-5 F | P3 | — |
| STORY-05/06/07 | Description, cover, count, ordered index | ACCEPTED | P7-5 A | Preserve | — | — | — |
| STORY-08 | Completion presentation | ACTIVATION PENDING | Code; migration 18 | After MIG-18; never inferred | 8 B | P2 | Yes |
| CHAPTER-00 | Number, title, parent link, text, previous / all chapters / next, local resume, no recommendations, D5 endings | ACCEPTED (these functions only) | `ChapterView.tsx` | Preserve. Chapter navigation as a whole is **not** complete: CHAPTER-01 to 05 below are missing | — | — | — |
| CHAPTER-01/02 | Desktop chapter sidebar, current chapter marked in scarlet | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `ChapterList.tsx`, from 1280 px; the text column does not move | Server-rendered sidebar on wide screens; current marked (scarlet + `aria-current`); prose width unchanged | P7-5 F | P1 | — |
| CHAPTER-03/04 | Phone expandable chapter list, direct selection | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | Native `<details>`, no script | Native `<details>` list, no script | P7-5 F | P1 | — |
| CHAPTER-05 | Chapter reading time | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `textMinutes`; none for protected works | Shown only where an estimate exists | P7-5 F | P3 | — |
| CHAPTER-07 | Long titles, many chapters | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | Fabricated 60-chapter story: the near ten shown, none fetched ahead | Fabricated 60-chapter fixture | P7-5 F | P3 | — |
| CHAPTER-09 | Protected chapter confidentiality | ACCEPTED (security) | Phase 5 C7; checked again in both languages by `protected-journeys.spec.ts` (local rehearsal passes, CI pending) | Re-verified in P7-6 B | P7-6 | P1 | — |
| CHAPTER-10 | **No added script on chapter pages** | Rule | 163,798–163,799 B | Byte comparison in the P7-5 F report | — | P1 | — |

### 3.6 Manga and PDF (FR-05, FR-11, FR-24–FR-28, SR-14)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| MANGA-00 | Reader: one/two pages, scroll, LTR default, RTL, saved settings, keys, swipe, pinch, 50–400% even zoom, arrows, page-turn position, bottom turns, next chapter, reader themes, real and fallback full screen, focus and scroll restoration, direct links, progress, image/PDF/HTML pages, sandbox, private originals | ACCEPTED | Batch C (39cd2b1) | Preserve; MANGA-04 keeps the regression tests | — | — | — |
| MANGA-LANDING-01/02 | Start / Continue reading | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | Shared with STORY-01/02; restart opens page 1 | Built once with STORY-01/02; verified on a manga work | P7-5 F | P2 | — |
| MANGA-LANDING-03/04 | Desktop cover-and-information layout; compact phone landing | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `.work-landing`; typographic cover without a picture | Reference layout (cover beside information; centred cover and full-width button on phones) | P7-5 F | P2 | — |
| MANGA-LANDING-05/06 | Chapter cards; safe thumbnails | Cards: VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25). Pictures: **DEFERRED** (owner, 2026-12-25) until a separately approved migration | `ChapterCards.tsx`, grouped by part, without pictures | Pictures need a reader function that links a chapter cover to its public copy; never protected panels, never invented | P7-5 F; pictures later | P3 | Yes (pictures) |
| MANGA-LANDING-07 | Chapter counts, completion | PARTIAL | Count shown; completion label waits for MIG-18 (ACTIVATION PENDING, CAT-01) | Count accepted; completion through CAT-01 | 8 B | P3 | — |
| MANGA-LANDING-08 | Quieter intermediate-chapter footer | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | Mark, tagline, copyright and Back to top only, between chapters (owner, 2026-12-25); the last chapter keeps the full footer | Reference says no large footer in intermediate manga chapters; propose | P7-5 F | P3 | — |
| MANGA-01 | Physical-device check | VERIFICATION ONLY | Emulation only | iPhone and Android, tall pages, full screen, pinch | 8 D | P2 | — |
| MANGA-02 | Default layout on desktop and phones | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `settings.ts`, `LayoutScript.tsx`; a chosen layout or theme follows the reader through the manga | OD-07 approved: phones scroll image and HTML manga; everything else one page; a choice always wins | P7-6 A | P3 | — |
| MANGA-03 | Completion on unusually tall final pages (concern D) | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | OD-08 approved: finished when the bottom of the last page has been on screen, every layout (`manga-layouts.spec.ts`) | Proposal first: page fits → shown counts; taller → bottom visible; leaving halfway stays unfinished; spreads and scroll reviewed; links, Continue, refresh, settings kept; analytics effect stated | P7-6 A | P2 | — |
| MANGA-04 | Regression coverage: full-screen races, history, position | ACCEPTED | `e2e-auth/manga-reader.spec.ts` | Keep running | — | — | — |
| MANGA-06 | Page number while scrolling, with the way to the controls | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `reader-position`: shown while the pages move and 2 s after | Discreet, artwork free while reading, keyboard and screen reader | P7-6 A | P2 | — |
| MANGA-07 | The place in the scroll layout: fast scrolling, reopening, late pages, turning the phone, next chapter at its top | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `scroll-layout.ts`; five reproduced faults corrected | No jump, no lost place, no stopped reader | P7-6 A | P1 | — |
| MANGA-08 | Protected manga and PDFs: a finger's swipe did not turn the page, and the page was too wide until the reader started (the private page's policy refuses style attributes). Older than P7-6 A, found by its new test | VERIFICATION ONLY (corrected 00d4ccc, accepted 2026-12-25) | Proven on the private page in CI (Admin auth 51741613295), manga and PDF, policy unchanged | Physical devices with MANGA-01; hosted with PROT-03 | P7-6 A | P1 | — |
| MANGA-05 | J/j letters and grey band | Excluded (owner) | — | Never investigated or changed unless the owner asks | — | — | — |
| PDF-00 | Lazy pdf.js, page first, compact cover (≤ 12rem tall), fit, zoom, full screen, download only when allowed | ACCEPTED | Batch C | Preserve | — | — | — |
| PDF-01/02 | Hosted protected PDF; revocation and key change | VERIFICATION ONLY | Local stack only | Hosted check with a fabricated PDF (OI-40) | 8 B | P1 | — |
| PDF-03/04 | Range requests; private caching | ACCEPTED locally | `media.spec.ts` | Hosted re-check | 8 B | P2 | — |
| PDF-05 | Physical devices | VERIFICATION ONLY | — | With MANGA-01 | 8 D | P2 | — |
| PDF-06 | Artwork proportions and colour | VERIFICATION ONLY | Placeholder PDFs | Owner's real PDF in 8 F | 8 F | P2 | Yes |
| PDF-07 | Blocking time (concern F; 132–307 ms range in CI; 200 ms reported target) | PARTIAL | Cause found 2026-12-25: the framework's start, pdf.js's own start, and validation code the reader never used (now removed, 28 KB less) | About 12% less on the laptop; CI after: 147 to 270 ms, two of four runs within the target; target not raised and not yet met in every run | 8 D | P3 | — |
| PDF-08 | Tall-cover test adequacy | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | A fabricated 1:4 cover in `media.spec.ts`: whole, at most 192 px tall, the reader still on the first screen | Keep running | P7-6 A | P3 | — |
| PDF-10 | Drawing: page kept while zooming, next page ready, only near pages in scroll, bounded size | VERIFICATION ONLY (built 2026-12-25, accepted 2026-12-25) | `pdf-render.ts`, `pdf-size.ts` | The iPhone blank page at high zoom could not be reproduced here: real iPhone in 8 D | P7-6 A | P2 | — |
| PDF-11 | A very fast fling through a long PDF can show an undrawn page for a moment (WebKit 15 of 150 steps, Chromium 0) | VERIFICATION ONLY (known limitation) | P7-6 A report 6a | Check on real phones | 8 D | P3 | — |
| PDF-09 | pdf.js outside first-load bundles | ACCEPTED | `scripts/check-media-trace.mjs` | Preserve | — | — | — |

### 3.7 Phone navigation and menu (owner's first mockup)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| NAV-00 | Desktop header (logo, four forms, Search, ने/EN, theme, account/avatar); `<details>` menu that works without script, Escape, outside click | ACCEPTED | P7-3 (`SiteNav.tsx`) | Preserve | — | — | — |
| NAV-01 | Phone top bar | **ACCEPTED AS BUILT (owner, 2026-12-18; supersedes the earlier "Logo · ने/EN · Search · Menu" plan)** | Logo · Search · Menu · ने / EN · Theme · Account, all in the header (P7-3) | Keep exactly; never move theme or account into the menu; spacing changes only against clipping, overlap or accessibility problems; usable from 320 px | — | P1 | — |
| NAV-02 | Full-screen phone menu: logo, close, large rows (कविता, कथा, लेखन, चित्रकथा, सङ्ग्रह र शृङ्खला), scarlet outline icons, thin separators, scarlet arrows, whole row actionable. **No account, theme or search controls in it and no filler bottom area** (owner, 2026-12-18, superseding the reference's bottom area) | ACCEPTED (E3, 2026-12-25) | Small `<details>` panel with the four forms | Built per reference; scroll lock, background hidden from keyboard and assistive technology, Escape, focus return, position kept, scrollable on short screens and landscape, 200% zoom, no-script fallback, 320 px, reduced motion; no nested menus; works with the returning header | P7-5 E3 | P2 | — |

### 3.8 Returning header

| ID | Item | Status | Remaining / done when | Phase | Pri |
|---|---|---|---|---|---|
| HDR-01 | Header slides away on scroll down, returns after a deliberate scroll up (threshold > 10 px, chosen and reported), 200 ms ease; preview line scrolls away; never hides with menu/search open or focus inside; never covers focus or anchors; overscroll handled; no flicker, layout shift or render per scroll event. **Only:** home, four catalogues, collections index and pages, Recently published, Search. **Excluded pages download none of its script** | **ACCEPTED 2026-12-18** (E2, corrections 8c6a405; CI and design review green apart from Firefox finding 7): the behaviour is a separate module loaded only on the listing pages; every other route's own scripts are byte-identical. **Owner's E2-only exception (2026-12-18):** non-listing pages, reading pages included, download about 273 B more, the loader inside the listing chunks that header links prefetch (measured by the unchanged method; limits unchanged; CI splits the total; stop if materially larger). **E3 constraint:** the remaining headroom (work page limit 164,351 B) must cover E3, assessed before E3 starts; no further increase is authorised **Correction (E3, 2026-12-25; owner's observation):** "focus inside" now means keyboard focus on a header control (`:focus-visible`) or the open menu; the header's own Back to top focus and mouse- or touch-focused links no longer pin it (tests 10c, 10d) | P7-5 E (Part 2) | P2 |

### 3.9 Search (FR-22; owner's second mockup)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| SEARCH-00 | Engine: catalogue metadata, Unicode, ranking, protected rules; no logging of queries | ACCEPTED | FR-22, `docs/security/fr-22-search-review.md` | Preserve | — | — | — |
| SEARCH-01 | Phone search opens the existing page (no overlay) | ACCEPTED (E3, 2026-12-25) | The icon already links to `/search` (accepted) | Missing: the scarlet active state of the header icon on the search page | P7-5 E | P3 | — |
| SEARCH-02 | One rounded field: magnifier left, short placeholder never cut, clear button, round submit arrow inside with an accessible name; remove the separate large button | ACCEPTED (E3, 2026-12-25) | Field plus a separate button | As listed | P7-5 E (Part 3) | P2 | — |
| SEARCH-03 | Remove the language row; search both languages; old `lang` links open without error | ACCEPTED (E3, 2026-12-25) | Two filter rows (`show`, `lang`), accepted in P7-4 | `lang` ignored (or redirected without it); stated in the report | P7-5 E (Part 3) | P2 | — |
| SEARCH-04 | One sideways row All · Poetry · Stories · Writings · Manga · Collections, selected in view, query kept | ACCEPTED (row) | P7-5 B | Preserve | — | — | — |
| SEARCH-05 | Empty state: six newest of the chosen kind; "See all" only when more than six (All → Recently published; forms → their catalogue); Collections shows all | ACCEPTED (E3, 2026-12-25) | Six newest and Collections-all exist (accepted) | Missing: the conditional "See all" links | P7-5 E (Part 3) | P3 | — |
| SEARCH-06 | Results: compact rows, covers or form icons, time or chapters, thin separators, scarlet diagonal arrows, count, helpful no-results, less empty space, discreet collapsible tips | ACCEPTED (E3, 2026-12-25) | Result list exists | Per reference | P7-5 E (Part 3) | P3 | — |
| SEARCH-07 | Introduction, decorative line, Browse by form on the search page | **Decided: S2** (owner, 2026-12-18); ACCEPTED (E3, 2026-12-25) | Present | Keep heading and introduction; remove the scarlet rule and the repeated Browse by form; keep Browse by form in the no-results state | P7-5 E3 | P3 | — |
| SEARCH-08 | Desktop pill (cream, dark version, plain magnifier, "Search"/"खोज") that **opens the search page directly**, exactly like the phone's search icon (owner 2026-12-18, E3 decision update: no popover panel; ~~opening a small panel: focused box, form and collection shortcuts, Escape, outside click, close, focus return~~ SUPERSEDED); scarlet outline on the search page | ACCEPTED (E3, 2026-12-25) | Text link with icon | As listed; no live results, history, popular searches or tracking | P7-5 E (Part 3) | P2 | — |
| SEARCH-09 | Heading "Find something to read." with italic emphasis | VERIFICATION ONLY | Present | Nepali in wording review | 8 A | P3 | Yes |

### 3.10 Interaction polish (Part 1)

| ID | Item | Status | Phase | Pri | Owner |
|---|---|---|---|---|---|
| POL-01 | Buttons and icons: hover, focus, pressed (scale 0.98), disabled, loading — consistent | ACCEPTED (E1, 2026-12-18) (`src/styles/interaction.css`) | P7-5 E1 | P2 | — |
| POL-02 | Cards and Read next: title accent, arrow 3 px, cover rise 2 px; no zoom, no new shadows | ACCEPTED (E1, 2026-12-18) | P7-5 E1 | P3 | — |
| POL-03 | Link hover. Was: thin scarlet underline (OD-06 A, 2026-12-18). **Since 2026-12-28: POL-09** | ACCEPTED (E1, 2026-12-18) (the line fades in rather than drawing across: report section 2) | P7-5 E1 | P2 | — |
| POL-04 | Footer: Option C kept; alignment, spacing, wrapping; logo tilt 4° on hover | ACCEPTED (E1, 2026-12-18) | P7-5 E1 | P3 | — |
| POL-05 | "Back to top" / "माथि जानुहोस्" plain footer link moving focus to the top; no floating button | ACCEPTED (E1, 2026-12-18) (new string on the Nepali review list) | P7-5 E1 | P3 | — |
| POL-06 | Reaction acknowledgement on the pressed reaction only, never on load (300 ms exception recorded in DESIGN.md) | ACCEPTED (E1, 2026-12-18) | P7-5 E1 | P3 | — |
| POL-07 | Hover only on real-hover devices; touch targets about 44 px where practical | ACCEPTED (E1, 2026-12-18) (hover); search chips' height belongs to E3 | P7-5 E1 | P3 | — |
| POL-08 | Motion rules: ≤ 200 ms; reduced motion = none; no endless or scroll-linked animation; no page-wide theme fade | Rule. **K1 (2026-12-18):** E1's colour transitions faded header tools, buttons, the search clear control and reactions into a new theme (axe 3.26:1 half-way). Corrected (owner's option B): their hover colours change at once; reduced-motion transitions are 0s, so the whole page switches at once there too. Regression test samples every frame for 200 ms | all | P1 | — |
| POL-09 | One colour feedback for the whole site (owner, P7-8 B, 2026-12-28): links, titles and icons turn scarlet under the mouse and while pressed, 150 ms; no lines under standalone links; no movement; no stuck colour after a tap | BUILT 2026-12-28, look and wording approved by the owner 2027-01-01 (section 3.20) (`docs/status/2026-12-28-interaction-feedback-report.md`). Open: a look on a real phone | P7-8 B | P2 | Review |

### 3.11 Reactions, comments and endings (FR-14, FR-15)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| END-00 | Ending order: content/chapter list, closing mark, reactions, comment field, comments, Read next, up to two same-form works, Explore and Search; D5 placement (standalone: own ending; complete: final chapter; ongoing/not set: parent page; intermediate: navigation only); no duplicates; no unread tracking | ACCEPTED | Ending/comments (17e3525), D5 code | Preserve | — | — | — |
| COMMENT-00 | Five reactions with counts and selected state; guest prompt; newest three threads, replies oldest first under their parent, "Show all comments (N)" label unchanged, immediate post/edit, reporting, moderation, per-work toggle, post-moderation; newest-300 boundary with its note ("Only the newest N comments are shown here.") | ACCEPTED | Phase 5, ending/comments report | Preserve | — | — | — |
| COMMENT-01/02/03 | Avatar beside comments and replies; initial fallback | BUILT 2026-12-26, for the owner's review | Picture or first letter beside comments and replies; none on reactions; no public profile | Derived avatar (existing sanitised image) or initial; no avatar on reactions; no public profile | P7-7 B | P2 | — |
| COMMENT-04/05 | Avatar change and removal update every surface | BUILT 2026-12-26, for the owner's review | Header, account, comments and replies change together | Header, account, comments, replies (never the phone menu: NAV-01) | P7-7 B | P2 | — |
| COMMENT-06 | Private-safe avatar delivery | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) | Served as `/api/avatar/<comment>`: the stored file's name (it contains the account number) no longer appears in any page | Confirm this is acceptable for comment avatars (no email or private data in the path; deletion removes the file) | P7-7 B | P2 | — |
| COMMENT-07 | Two new comment strings in the Nepali review | OWNER CONTENT | Rows in `ne-ui-review.md` | Owner's wording review | 8 A | P3 | Yes |
| COMMENT-08 | Reactions and comments redesign after the owner's approved pictures (2026-12-27) | BUILT 2026-12-27, verified in CI (81ab050), look and wording approved by the owner 2027-01-01 (section 3.20) | Totals line, Like and Comment toolbar, floating choice, emoji alone once chosen, one line to write in with counter and guidelines, no empty-state text | Owner's visual review | P7-8 A | P1 | — |
| COMMENT-09 | One reaction per reader and work | BUILT in the site; ACTIVATION PENDING in the database (migration 19) | Quick presses, two windows and parallel requests end with one | Owner's approval, Backup | P7-8 A | P1 | Yes |
| COMMENT-10 | Who reacted: list with filters for signed-in readers | BUILT; ACTIVATION PENDING (migration 20): until then the list says the names cannot be shown yet | Earlier reactions are never named; notice under the toolbar | Owner's approval, Backup | P7-8 A | P1 | Yes |
| COMMENT-11 | The browser's "Please fill out this field" popup | CORRECTED 2026-12-27 | Cause: `required` on the empty field; Chromium shows the hint when the mouse rests on it. Removed from comment, reply, edit and report forms; the disabled button, the server and the messages beside the form remain | — | P7-8 A | P1 | — |

### 3.12 Protected reading (FR-29) and the return path

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| PROT-00 | Catalogue-only discoverability, key form, grants, rate limits, admin pause, key change and revocation end grants, private responses, protected media refused | ACCEPTED (automated) | Phase 5 C7, migration 14 | Preserve | — | — | — |
| PROT-01 | Presentation of every state: guest, signed in but locked, unverified, key entry, show/hide key, wrong key, cooldown, rate limited, paused, unlocked, returning, revoked, changed key, protected chapters, manga, PDFs, comments and reactions | VERIFICATION ONLY (built 2026-12-25, CI passed; accepted for development progression 2026-12-26; its look not separately approved) | Phase 7 design on the landing, the key form and its answers; show/hide key; focus back after a wrong key; ended access said neutrally. **Limit:** a reader whose single grant the administrator removed leaves no record (migration 14 deletes the row), so they see the ordinary key form: kept for V1 by the owner, 2026-12-25 | Each state designed and captured in both languages and themes | P7-6 B | P2 | — |
| PROT-02 | No leakage through metadata, search, caching, chapter lists, previews, direct media | ACCEPTED (automated) | Tests in Phase 5, FR-22, Batch B; repeated in both languages in P7-6 B (CI passed) | Re-run in P7-6 B; hosted in 8 B | P7-6 / 8 B | P1 | — |
| PROT-03 | Hosted positive path, revocation, key change (release gate) | VERIFICATION ONLY | Local stack; owner reported a successful unlock | `docs/runbooks/phase-5-owner-live-check.md` | 8 B | P1 | Owner session |
| **AUTH-01** | **Registration return path** (Codex finding, **confirmed 2026-12-18**) | **CORRECTED 2026-12-25** (reproduced first; CI passed; accepted for development progression 2026-12-26) | Before: `ProtectedLanding.tsx:83` passes `next` to sign-up; **`sign-up/page.tsx` ignores it**; `signUp` (`actions.ts:69`) sends every confirmation to `/{locale}/account?welcome=1`; the guest prompt's sign-up link (`WorkEnding.tsx:189`) has no `next`; the sign-in page's "create account" link drops `next`. `/auth/confirm` already accepts a validated `next` (`nextPathSchema`). **Now:** the work or chapter travels inside the account address and is checked again on arrival (`readingReturn`, stricter than `nextPathSchema`) | Registration from a protected work, the guest prompt, and sign-in → registration all return to the original work after verification, in both languages; invalid/expired links and cross-device fall back safely; `nextPathSchema` stays the only gate (no open redirect); no token, password, key or protected content in any URL | P7-6 B, first item (approved 2026-12-18); P7-7 A verifies | **P1** | — |

### 3.13 Authentication (FR-12)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| AUTH-00 | Email + password registration with verification, sign-in, sign-out, reset, generic anti-enumeration answers, honeypot, rate limits, password rule (12+, mixed case, digit) | ACCEPTED | Phase 5 C1/C2 | Preserve | — | — | — |
| AUTH-02 | Presentation: literary introduction (desktop), compact phone layout, show/hide password, "Continue as guest", clear validation | BUILT 2026-12-26, for the owner's review | Introduction on wide screens, one compact column on phones, show/hide password, Continue as guest, clear answers | Per reference | P7-7 A | P2 | — |
| **AUTH-03** | **D7 wrong-email correction** (approved) | **BUILT 2026-12-25** (CI passed; accepted for development progression 2026-12-26) | `SignUpSent` in `forms.tsx`: the same answer for every address, the entered email (in the browser only), "Use a different email" | Generic safe confirmation; the entered email shown; spam/junk hint; "Use a different email" returns to the form without a refresh, password cleared; rate limits and anti-enumeration unchanged; nothing in URL or storage; no auto-deletion of unverified accounts | P7-6 B, first item with AUTH-01 (approved 2026-12-18); P7-7 A verifies | **P1** | — |
| AUTH-04 | Safe resend with cooldown | BUILT 2026-12-26, for the owner's review | Offered after every refused sign-in, so it never says whether an address is known; existing limits apply | Assess Supabase `resend` with existing limits; propose before building | P7-7 A | P3 | Yes (scope) |
| AUTH-05 | Keep the email after a failed sign-in | BUILT 2026-12-26, for the owner's review | The email stays, the password is cleared | OD-09; recommended: keep email, clear password | P7-7 A | P2 | Yes |
| AUTH-06 | Password recovery journey: request, confirmation, email, new password with confirmation and show/hide, invalid and expired links, success, phone email-link, cross-device HTTPS | BUILT 2026-12-26, for the owner's review; hosted HTTPS and another device remain (8 B) | Presentation of every step, show/hide on the new password | Presentation, show/hide, hosted HTTPS and cross-device check | P7-7 A / 8 B | P2 | — |
| AUTH-07 | Phone email-verification redirect failed locally (owner observation) | INVESTIGATION | Laptop link worked | Expected on local HTTP (site URL); verify on hosted HTTPS | 8 B | P2 | — |

### 3.14 Reader account (FR-13, FR-18, NFR-08)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| ACCT-00 | Profile, avatar upload, preferences (language, theme), protected works, password change, export (JSON), deletion with recent password, acknowledgement, admin refusal, cascade and session end | ACCEPTED | Phase 5 C2, C5 | Preserve | — | — | — |
| ACCT-01 | Desktop sidebar and phone section selector; sections Profile, Preferences, Protected works, Security, Privacy | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20); phones and tablets rebuilt the same day after the owner's approved picture | Wide screens: a column beside the section. Phones and tablets: the account page leads to one page for each section, each with its way back; the name and picture have their own edit page and change only when saved | Per reference; no new controls | P7-7 B | P2 | — |
| ACCT-02 | Protected works: valid grants only vs today's "(ended)" entries | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) | Only what the reader can open now | OD-10 | P7-7 B | P3 | Yes |
| ACCT-03 | Deliberately expanded deletion section | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) | Behind a deliberate click; every safeguard unchanged | Expand on a deliberate click; safeguards unchanged | P7-7 B | P2 | — |
| ACCT-04 | Avatar consistency (header, account, comments, replies; not the phone menu: NAV-01) | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) | With COMMENT-01 to 05 | With COMMENT-01 to 05 | P7-7 B | P2 | — |
| ACCT-05 | Mobile theme persistence (owner observation: icon tap had no effect; device theme applied after refresh) | RESOLVED, ACCEPTED (E3, 2026-12-25): development-only cause (`allowedDevOrigins`), production unaffected; opt-in `DEV_ALLOWED_ORIGINS` | Recorded only in the local design reference | Reproduce on HTTP vs HTTPS and after hydration; fix if real | P7-5 E (theme control moves) | P2 | — |
| ACCT-07 | Phone account after the owner's picture (2026-12-26): account page, Edit profile, Preferences, Protected works, Security, Privacy | BUILT 2026-12-26. Visual direction approved by the owner 2026-12-27 (picture about 164 px, spacing, rows, edit page) with small wording and colour changes, made the same day; **Protected works visually reviewed and approved by the owner 2026-12-27**; final artistic acceptance (P7-8 B) pending | `e2e-auth/account-pages.spec.ts`; completion report, section 3a | The approved picture; no wrapped buttons, nothing repeated | P7-7 B | P1 | — |
| ACCT-06 | No public profiles, followers, messaging | Rule (OUTSIDE V1) | — | — | — | — | — |

### 3.15 About, Contact, Privacy, Terms, footer (D8)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| INFO-00 | About placeholders at `/ne/about`, `/en/about` | SUPERSEDED 2026-12-28 by INFO-01 | Batch C | — | — | — | — |
| INFO-01 | About content | **APPROVED by the owner 2027-01-01**: the English sentence unchanged, the Nepali sentence as shown | Signature, name, the one sentence; in the footer and the sitemap (`docs/status/2026-12-28-gauruh-branding-report.md`) | — | P7-8 B | P1 | — |
| INFO-02 | Contact | BUILT 2026-12-28, look and wording approved by the owner 2027-01-01 (section 3.20) | `/ne/contact`, `/en/contact`: name, email, message; tested with a local mail capture; **switched off until the delivery settings exist** (`docs/runbooks/gauruh-email-setup.md`, ADR-032) | Provider, sender and settings (owner); platform limit (Phase 8) | P7-8 B / 8 | P2 | Yes |
| INFO-03 | Privacy information | OWNER CONTENT | The page exists and says honestly that the text is not published yet; noindex, not in the sitemap | Owner-approved text, both languages; no invented assurances | 8 A | P1 | Yes |
| INFO-04 | Terms, copyright wording | OWNER CONTENT | The page exists with the same notice; copyright line: © year Gaurab Subedi. All rights reserved. | Owner text | 8 A | P2 | Yes |
| FOOT-00 | Option C footer (mark, tagline, Explore links, copyright) | SUPERSEDED 2026-12-28 by FOOT-01 | P7-3 | — | — | — | — |
| FOOT-01 | Final identity, signature, informational links | BUILT 2026-12-28, look and wording approved by the owner 2027-01-01 (section 3.20) | The owner's outline signature, Explore and Information, the four social icons (MEMBER-01) | Owner's acceptance | P7-8 B | P2 | Yes |
| MEMBER-01 | The author's pages elsewhere and the contact form for signed-in readers only (owner, 2026-12-28): icons and link visible to everyone, sign-in prompt for guests, return to the same place, addresses kept on the server | BUILT 2026-12-28, look and wording approved by the owner 2027-01-01 (section 3.20) | ADR-033; `docs/status/2026-12-28-members-only-report.md` | Owner's acceptance; the settings on the hosting platform | P7-8 B | P1 | Yes |
| BRAND-01 | The owner's branding package (2026-12-28): original logos, favicon, tab titles, search wording, sharing cards, account emails, loading / missing / error / offline screens | BUILT 2026-12-28, **APPROVED by the owner 2027-01-01**; the Author Studio since 2027-01-01 | `docs/status/2026-12-28-gauruh-branding-report.md` | Hosted email templates; a look on a real phone | P7-8 B | P1 | Review |
| CONSENT-01 | Cookie banner and preferences; analytics only after an explicit yes (owner's decision 9) | BUILT 2026-12-28, look and wording approved by the owner 2027-01-01 (section 3.20) | ADR-034; `docs/status/2026-12-28-policies-and-account-screens-report.md` | Owner's acceptance; 588 to 757 bytes more script on text pages (owner's decision) | P7-8 B | P1 | Yes |
| POLICY-01 | Privacy policy and Terms of use, the owner's drafts in both languages | BUILT 2026-12-28, look and wording approved by the owner 2027-01-01 (section 3.20); drafts | `docs/status/2026-12-28-policies-and-account-screens-report.md` | Legal check; effective date; the differences in the report's section 6 | P7-8 B | P1 | Yes |
| HELP-01 | Public Help & Support, four topics (decision 1) | BUILT 2026-12-28, look and wording approved by the owner 2027-01-01 (section 3.20); delivery not set up | `docs/status/2026-12-28-policies-and-account-screens-report.md` | The `CONTACT_*` settings; a hosting limit for `POST /help/*` | P7-8 B | P1 | Yes |
| AGE-01 | Minimum age 13, confirmed at registration (decision 2) | BUILT 2026-12-28, look and wording approved by the owner 2027-01-01 (section 3.20) | `docs/status/2026-12-28-policies-and-account-screens-report.md` | A self-declaration checked by the site, not by the database | P7-8 B | P1 | Yes |
| ACCT-08 | New account deletion page (approved design 08) | BUILT 2026-12-28, look and wording approved by the owner 2027-01-01 (section 3.20) | `docs/status/2026-12-28-policies-and-account-screens-report.md`; `e2e-auth/account-deletion.spec.ts` | First run in CI against the real local database | P7-8 B | P1 | Yes |
| MOD-01 | Warnings, comment pauses, restrictions, suspensions (decision 8) | NOTICES ONLY, in the test preview; no enforcement | `docs/plans/account-decisions-proposal.md` | Owner's decision; one migration; a control in the Studio | after P7-8 B | P1 | Decide |
| RETAIN-01 | Keep the promised periods: 12 months (messages), 90 days (security logs), 30 days (backups) | OPEN: nothing enforces the first two; the owner's local backup copies have no end | `docs/status/2026-12-28-policies-and-account-screens-report.md` section 6 | Owner's routine or corrected text; hosting log settings | 8 C | P1 | Yes |

### 3.16 System states and edge cases

| ID | Item | Status | Remaining / done when | Phase | Pri |
|---|---|---|---|---|---|
| STATE-00 | True 404 for missing works, chapters, collections and unknown addresses in both languages (Codex observed) | ACCEPTED (OI-26) | Preserve | — | — |
| STATE-01 | Matrix: loading; empty home, favourites, catalogues, single-item catalogues, collections, search, no results; missing work/chapter; unpublished; missing artwork; failed media; invalid/expired auth links; expired session; protected denied; revoked; rate limited; offline and reconnecting; failed form; general error; confirmation and destructive dialogs; long titles; long Nepali text; missing optional metadata | PARTIAL | Each state captured in both themes and applicable languages; a 200 response alone is not a pass | P7-6 C builds the reader's system screens; P7-8 A reviews the whole matrix (states belonging to a milestone are done in it) | P2 |

### 3.17 Four batches (owner, 2026-12-28)

Built locally during P7-8 B; parts 2 to 4 go beyond the first scope of Phase 7. Nothing here is accepted, pushed or
applied. Details, tests and links: `docs/status/2026-12-28-four-batches-report.md`.

| ID | Item | Status |
|---|---|---|
| HDR-02 | Returning header on every reader page (replaces the listing-only rule of HDR-01) | BUILT, for the owner's review |
| POL-10 | Bright scarlet for everything interactive, with measured exceptions | BUILT, look and wording approved by the owner 2027-01-01 (section 3.20) |
| POL-11 | One typography on every reader page; headings in the normal weight everywhere (owner approved 2026-12-29) | BUILT, look and wording approved by the owner 2027-01-01 (section 3.20) |
| CONSENT-02 | "Reject all"; the reading pages' 0.6 to 0.8 KB exception approved | BUILT, look and wording approved by the owner 2027-01-01 (section 3.20) |
| LEGAL-02 | Policy versions, effective dates, previous versions, 14 days' notice, visitors' line, acceptance of updated Terms with a record | BUILT; migrations 21 and 22 not applied; the texts are drafts until launch |
| ANALYTICS-02 | Country and kind of device, as totals | BUILT; migration 23 not applied |
| MOD-01 | Report categories, serious reports, temporary hiding, flags, five levels, appeals, the Studio's Moderation | BUILT; migration 24 not applied |
| NOTIFY-01 | Notifications in the account, emails about replies (grouped, optional, one press to stop) | BUILT; migration 21 not applied; needs a provider and a scheduler |
| PERF-06 | **Specific exception (owner, 2026-12-29):** +1.2 KB of script on reading pages for the four batches. Limits unchanged, no precedent | APPROVED by the owner. A work page 162,983 B for visitors, 1,369 B below the limit; the growth is the returning header |
| SUPPORT-02 | Open requests without news: reminder after 30, review after 60, closing decision after 90 days; never closed by time alone; 12 months from the final closure (owner, 2026-12-29) | BUILT; migrations 25 and 26 not applied |
| REVIEW-01 | Consolidated review: Nepali wording, policy sentences, differences, open questions (`docs/status/2026-12-29-consolidated-review.md`) | Wording and design **answered by the owner 2027-01-01** (section 3.20); the legal review stays open |
| SUPPORT-01 | Help & Support with numbers, states, pictures, answers and the Studio's Support | BUILT; migration 25 not applied |
| RETAIN-01 | Retention periods in one place, counting only | BUILT; migration 26 not applied; deletion off until the owner switches it on |

### 3.18 The 20 decisions and the consistency audit (owner, 2026-12-30)

Built locally; not pushed, nothing accepted, migrations 27 to 30 prepared and not applied
(`docs/security/migrations-27-30-review.md`). Report: `docs/status/2026-12-30-twenty-decisions-report.md`. Audit:
`docs/status/2026-12-30-consistency-audit.md`. Every decision with its state: `docs/plans/requirements-register.md`.

| ID | Decisions | Item | Status |
|---|---|---|---|
| WORDS-01 | 1, 3 | Nepali wording, "म" for personal statements, exact deletion texts | BUILT, look and wording approved by the owner 2027-01-01 (section 3.20) |
| THREAD-01 | 16, 18 | A deleted comment leaves a neutral place while others' replies stay; a removed comment takes its replies | BUILT; migration 27 not applied |
| AGE-01 | 12 | The confirmation of 13 or older with its time; none for earlier accounts | BUILT; migration 27 not applied |
| BAR-01 | 14, 19 | No new account with the address of a permanently suspended one; coded mark for 12 months | BUILT, **off** until the professional review; migration 28 not applied |
| RECOVER-01 | 13 | Deleted things stay deleted after a restore; a restored database stays closed until then | BUILT; migration 29 not applied; the restore test on GitHub runs with the next approved push |
| BACKUP-01 | 5 | 30 and 90 days, the newest working copy always stays, warnings in the Studio | BUILT; migration 29 not applied |
| RETAIN-02 | 4, 6, 8, 9 | Kept words 90 days, statistics 25 months, flags 90 days, temporary technical information disclosed | BUILT; migration 30 not applied |
| SUPPORT-03 | 15 | Privacy requests pointed out after 7, 14 and 21 days | BUILT; migration 30 not applied |
| EXPORT-01 | 10 | The wider download as a ZIP, with a list of what is left out | BUILT; needs migration 30 for all of it |
| LEGAL-03 | 7, 11, 20 | Appeals within 90 days or while a decision applies, groups of providers, unused accounts | BUILT, for the owner's review; questions 12 to 21 for the professional review |
| POL-12 | 17 | Semi-bold headings on phones and tablets in the reader's account | BUILT, look and wording approved by the owner 2027-01-01 (section 3.20) |
| DRIFT-01 | audit | One place for the numbers, a test that compares them, a checklist for later changes (`docs/legal/keeping-policies-true.md`) | BUILT |

### 3.19 Feature freeze and final corrections (owner, 2026-12-30, evening)

**Feature freeze: no unrelated features, no redesign of approved pages, no reopening of settled decisions.** Built
locally, not pushed, nothing accepted. Migration 31 prepared, not applied (`docs/security/migration-31-review.md`).
Report: `docs/status/2026-12-30-final-corrections-report.md`. What has to be switched on, in order:
`docs/plans/phase-8-activation-checklist.md`.

| ID | Section | Item | Status |
|---|---|---|---|
| UNCONF-01 | 1, E1 | Registrations nobody confirmed end after 30 days; confirmed accounts never for want of use | BUILT; migration 31 not applied; deletion off |
| WORDS-02 | 1 to 3, 6 | The owner's Nepali words, चित्रकथा everywhere, the neutral refusal email, who can read a removed comment | BUILT, look and wording approved by the owner 2027-01-01 (section 3.20) (E4: approved with conditions, not a legal approval) |
| SR-08 | 1, E5 | No Turnstile at launch; when to look again: `docs/security/turnstile-review.md`, section 6 | DECIDED |
| RECOVER-02 | 4 | Choices and decisions after a restore; the last list; the copy outside; an hourly list | BUILT; migration 31 not applied; **needs a private place outside (owner, Phase 8)** |
| RECOVER-03 | 4 | **LAUNCH-BLOCKING:** what a reader deleted after the last surviving list comes back after a complete loss | **OPEN. Built and tested 2026-12-31 with a stand-in** (owner's approval of that day: Backblaze B2, EU, development and tests only): migration 33, notes, the reader's second sentence, the Studio's warnings, reading after a loss (ADR-049). No account, purchase or activation. Closed only in Phase 8: `docs/plans/recovery-gap-solution.md` |
| AGE-02 | 5 | The age is asked of every new account by the database and the server | BUILT; migration 31 not applied; question 15 for the professional |
| FILES-01 | 7 | Pictures of readers and of help requests stay out of the backups; how they are asked for again | DECIDED AND DOCUMENTED (`docs/runbooks/backup-restore.md`, section 10) |
| APPEAL-01 | 8 | The deletion page says what becomes of an open appeal | BUILT, for the owner's review |
| CI-01 | — | **One push for testing (owner, 2026-12-30): `976bf2f`, PR #23, complete GitHub run** | DONE; report `docs/status/2026-12-30-github-test-report.md`. Corrections are local commits; the second push (`ca443c0`, same day) is DONE: 4 failures left of 21; report `docs/status/2026-12-30-second-github-run-report.md`. New corrections are local; a third push **needs the owner's approval** |
| CI-02 | — | **Fourth push for testing (owner, 2026-12-31): `0962f0a`** | DONE; `docs/status/2026-12-31-fourth-push-final-report.md`. All browser tests pass. The database run failed in `race-checks-test.sh`, which did not know the numbers of migration 33: corrected locally, so the function check, the types and the copy chain have not run on GitHub with migration 33. A fifth push **needs the owner's approval** |
| CI-03 | — | **Fifth push for testing (owner, 2027-01-01): `93bdf59`** | DONE; every workflow passes, the database run with migration 33 too; ordinary Firefox 162 red on purpose. Two corrections made after it (`4c7c4e3`, `e2b4277`) have not run on GitHub: a sixth push **needs the owner's approval** |
| RECOVER-04 | 4 | A restored database was left open: `restore-db.sh` looked for the closing function under its old signature | CORRECTED locally (`close-restored.sh`, with proof); **the encrypted test on GitHub passes since `ca443c0`**; for independent review |
| REVIEW-01 | — | **Independent review by Codex (2026-12-30): ten findings.** All ten confirmed on the code, one of them in one half only | CORRECTED locally: migration 32 (not applied), the recovery scripts, the copies outside, the registration form; `docs/status/2026-12-30-independent-review-corrections.md`, `docs/security/migration-32-review.md`. Not pushed; GitHub's part not run. Second look: REVIEW-02 |
| REVIEW-02 | — | **Second independent review by Codex (2026-12-30): five findings, A to E, and three smaller ones.** All confirmed | CORRECTED locally, in migration 32 (still not applied), the recovery scripts, the reading of the copies and the test script; `docs/status/2026-12-30-second-review-corrections.md`. Looked at again: REVIEW-03 |
| REVIEW-03 | — | **Third independent review by Codex (2026-12-30): six findings, R1 to R6, and two remarks on the policies.** All confirmed; one went further than described | CORRECTED (`6456203`): migration 32 (still applied nowhere), the recovery scripts, the reading of the copies, the test scripts, which now refuse a database that is not marked as throwaway (ADR-048, `docs/security/migration-32-review.md`) |
| REVIEW-04 | — | **Fourth independent review by Codex (2027-01-01), of `6456203` and the final migration 32: four findings.** The marking of a throwaway database (medium); two states of one help request on a list (medium); the switch for periods in copies of older backups (operational); held lines of confirmed people (low) | All four confirmed on a real PostgreSQL and CORRECTED (ADR-050), with tests; report `docs/status/2027-01-01-fourth-review-final-report.md`. **The fourth version of migration 32 has not been seen by the reviewer** |
| REVIEW-05 | — | **Fifth independent review by Codex (2027-01-01), of migration 33 with the corrected 32: five findings.** Account called deleted after a refusal (high); the 201st deletion called recorded (high); notes of two competing databases put together (high); a deleted account's request opened again (medium); storage settings accepted with the wrong protection (medium). From its questions: a deadlock and late receipts | All confirmed with made-up data and CORRECTED locally (ADR-051), with tests that fail on the old code; report `docs/status/2027-01-01-fifth-review-final-report.md`. Sixth push (`fa38313`): the deletion check with the real sign-in service passes in every browser. The corrected versions have not been seen by the reviewer |
| REVIEW-06 | — | **Found by GitHub in the sixth push (2027-01-01):** `next_list()` in migrations 32 and 33 changed the settings row without a `WHERE`; Supabase's API refuses that, so the whole list of deletions never left the database. Three tests red in each browser, 11 behind them not run | CORRECTED locally (`where id`; `tests/unit/safe-updates.test.ts`), new checksums. Cause and correction **proven locally on 2027-01-02** through the real API program with the real `safeupdate` (REVIEW-07). **DONE: shown by GitHub in the seventh push (`81cfd35`, 2027-01-02),** `recovery-api.spec.ts` and the 14 tests in all three browsers |
| REVIEW-07 | — | **Sixth independent review by Codex (2027-01-02), of `fa38313` and correction 8: five findings.** A receipt for a list of another database counted (high); a note's word about a list counted as the list (high); a later list of the parent hid its earlier note when the restored one was chosen (high); `40003` taken for a certain refusal (medium); the text `"3"` accepted as version 3 by the database only (low) | All five confirmed with made-up data and CORRECTED locally (ADR-052), with tests that failed before; correction 8 proven through the API. Report `docs/status/2027-01-02-sixth-review-final-report.md`. Pushed `81cfd35` (the one seventh push the owner approved): every required check green, report `docs/status/2027-01-02-seventh-push-final-report.md`. Codex confirmed R1, R3, R4, R5 and correction 8 on 2027-01-02; R2 had a second way, see REVIEW-08 |
| REVIEW-08 | — | **Independent review after the seventh push by Codex (2027-01-02), of `81cfd35`: one finding, S7-1 (high in an emergency).** The reading of the copies did not look at a note whose deletion the list knew already, although it may be the only sign of a newer list; an older list was then written as if nothing were missing, and a withdrawn work could be public again | Confirmed on a real PostgreSQL with made-up data and **CORRECTED locally** in `open-list-copy.mjs` only (ADR-053); migrations 17 to 33 unchanged. Tests failed before and pass now, also in the chain test that GitHub runs. Report `docs/status/2027-01-02-s7-1-and-phase-7-report.md`. Not pushed: GitHub's checks on this commit **need the owner's approval for an eighth push** |
| RECOVER-05 | — | After a restore: withdrawn, protected and deleted works stay closed; every list has a number and an origin; copies are never written over | BUILT with REVIEW-01. **Does not close RECOVER-03** |
| POL-13 | — | Privacy Policy, section 6: the sealed list also says which registrations are not confirmed yet and when help requests were resolved or closed | **APPROVED by the owner 2026-12-31 and corrected in both languages**; the exact words are in the consolidated review |
| FOOT-01 | 10 | Footer on phones: the six Information links always two and two, also in a wide font | Two columns **approved by the owner 2026-12-30, subject to the final look**. One difference of 0.25 px in GitHub's wide font corrected locally (`e2317c7`), not pushed |

### 3.20 The owner's final artistic approval (2027-01-01)

The owner's artistic and wording decisions are complete. This is **not** the acceptance of Phase 7: final technical
acceptance depends on the GitHub results of the sixth push and on Codex's independent review.

| ID | Decision | Status |
|---|---|---|
| ART-01 | About page: the English sentence stays; the Nepali sentence एउटा केटो, हिजोभन्दा दयालु र हिजोभन्दा मूर्ख। | APPROVED; both were already in place, unchanged (`e2e-auth/site-pages.spec.ts`) |
| ART-02 | Message when a deletion is recorded late, both languages | APPROVED as it is |
| ART-03 | Message when an account is deleted and recorded late, both languages | APPROVED as it is |
| ART-04 | Privacy Policy, section 6, both languages | Wording APPROVED. Before publication: a professional legal review, and a check of the real retention settings against the text |
| ART-05 | Author Studio: Gauruh, the original smile logo and the favicon instead of "Untitled" and the dotted ring; layout, functions, typography and themes stay | BUILT 2027-01-01 (`e2e/admin.spec.ts`, `e2e-auth/admin-auth.spec.ts`) |
| ART-06 | The whole of V1: appearance, typography, colours, navigation, footer, responsive layouts, account screens, English and Nepali wording, light and dark theme | APPROVED |
| ART-07 | V1 is frozen. All further creative improvements and new features belong to V1.1 | STANDING RULE |
| PUSH-06 | Exactly one sixth push to draft PR #23, for testing only. No seventh without the owner's permission; no merge, deployment, real migration, automatic deletion, purchase or real email | USED 2027-01-01 (`fa38313`); report `docs/status/2027-01-01-sixth-push-final-report.md` |

## 4. Author Studio register (FR-06–FR-10; paused, reader work first)

The existing studio is **functionally complete and accepted** (Phase 3). What remains is the
interface redesign (OD-11: layouts approved before implementation) and a few carried items.
Editing, publishing, autosave, offline recovery, revisions, draft separation and exact literary
content are preserved.

| ID | Item | Status | Phase | Notes |
|---|---|---|---|---|
| STUDIO-00 | Dashboard, works, editor (literary blocks, figures, image-only), chapters, parts, collections, series, media, PDF, manga import (image, PDF, HTML), page order, protected-work management, comment moderation and reports, analytics, Trash with explicit permanent deletion, admin sign-in, MFA, audit | ACCEPTED (function) | — | Preserve |
| STUDIO-01 | Dashboard: responsive sidebar, phone navigation, welcome, quick create, real published/draft/collection counts, recent drafts and publications, favourites panel, analytics summary when active, audit activity, expandable security; remove stale milestone text | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) (draft PR #23) | P7-7 C | Favourites panel exists |
| STUDIO-02 | Works: title search, status/form/language filters, sorting, desktop table, phone cards; edit, preview, export, history, access, publish, unpublish, Trash safeguards | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) (draft PR #23) | P7-7 D | |
| STUDIO-03 | New work: four form choices, language, title, editable suggested address, uniqueness, correct Devanagari handling, private draft | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) (draft PR #23) | P7-7 D | "Both" language not adopted (superseded) |
| STUDIO-04 | Editor layout: writing first; Writing/Details/Access/Translations/History; word count; save state; preview; publish | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) (draft PR #23) | P7-7 E | |
| STUDIO-05 | Focus mode: spacious canvas, minimal toolbar, save state, word count, exit and Escape, cursor/selection/undo kept, no remount, unsaved content kept | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) (draft PR #23) | P7-7 E | |
| STUDIO-06 | Remaining admin pages redesigned: collections and ordering, media, manga import/edit/preview/page order, PDF, protected works, moderation, reports, analytics, Trash, login, MFA, security, audit | BUILT 2026-12-26, look and wording approved by the owner 2027-01-01 (section 3.20) (draft PR #23) | P7-7 F | |
| STUDIO-07 | Admin overflow at 320 and 390 px | CHECKED 2026-12-26: no Studio page is wider than the window from 320 to 1920 px | P7-7 C–F | Phase 5 finding 4 fixed the nav; re-check all pages |
| STUDIO-08 | Editor completion control (D5) | ACTIVATION PENDING | 8 B | Shows "available once migration 18 is applied" |
| STUDIO-12 | Toolbar/status-bar band at the end of a chaptered work's editor | CORRECTED 2026-12-26: the status line follows the text and never covers the toolbar | P7-7 E | Plan 9b (P7-4); check top and bottom of long editors |
| STUDIO-13 | Covers, **proposed improvements (2026-12-25; authorised with P7-7 on 2026-12-26):** (a) cover upload inside the work editor; (b) preview before uploading; (c) the current cover shown; (d) replace and remove controls; (e) media library with thumbnails; (f) reuse of eligible existing images; (g) safe deletion of unused images with dependency checks; (h) recommended dimensions beside the uploader | BUILT 2026-12-26 (a to h; authorised with P7-7), for the owner's review | P7-7 D/E (a–d, h), P7-7 F (e–g) | Today: Media page only, file names without pictures, no deletion; a shared image has no cover button (corrected earlier, COVER-03). Collection, series and chapter covers stay deferred (BL-12, MANGA-LANDING-05/06) |

**Author Studio page inventory (for P7-7 and P7-8):** login · MFA · dashboard · works list ·
new work · work editor (writing, details, access, translations, history, preview) · chapter editor
and preview · focus mode · collections list and editor · media library · manga check/import ·
analytics overview and per work · comments and reports · Trash · favourites panel · security and
audit. Each tracked for function, design, phone and desktop, themes, keyboard, accessibility,
overflow at 320/390 px and owner acceptance.

## 5. Functional requirements FR-01 to FR-29

| FR | Requested | Built and accepted | Remaining (IDs) | Gates |
|---|---|---|---|---|
| FR-01 | Home: curated selected + recent; literature dominant | Recent four, browse, collections (P7-4); favourites code | HOME-01–07 (owner content, MIG-17) | 8 A, 8 B |
| FR-02 | Poetry; exact verse | Phases 3–4; P7-5 A/B | Content matrix (8.4) | Fidelity sign-off |
| FR-03 | Stories: single and chaptered, navigation, contents | Phases 3–4; D5 code | STORY-01–04, CHAPTER-01–05 | — |
| FR-04 | Personal writings | Phases 3–4; P7-5 A | — | — |
| FR-05 | Manga: scroll and paged, keys, swipe, preload, alt text | Phase 3 M5, Batch C | MANGA-01 | Devices, listening |
| FR-06 | Admin dashboard | Phase 3 | STUDIO-01–07 (design) | — |
| FR-07 | Literary blocks incl. image with caption | Phase 3; FR-07 accepted 2026-12-14 | — | — |
| FR-08 | Drafts, autosave, revisions | Phase 3, OI-43 fixes | OI-28 (test) | — |
| FR-09 | Publish, unpublish, Trash, permanent delete; scheduling | Phase 3 | Scheduling DEFERRED (BL-04) | — |
| FR-10 | Uploads: validation, limits, metadata stripping, variants | Phase 3 M5 | Hosted media checks (OI-40) | 8 B |
| FR-11 | PDF viewer, per-work download | Phase 3 M5, Batch C | PDF-01–08 | 8 B, 8 D |
| FR-12 | Registration, login, logout, recovery | Phase 5 C1 | AUTH-01 (defect), AUTH-02–07 | Hosted C1, production email |
| FR-13 | Profile, avatar, preferences, deletion | Phase 5 C2/C5 | ACCT-01–05, COMMENT-01–06 | — |
| FR-14 | Five reactions | Phase 5; D4 emoji | POL-06 | Nepali labels (OI-08) |
| FR-15 | Comments, post-moderation | Phase 5; newest-first | COMMENT-01–07 | — (Turnstile: not at launch, 2026-12-30) |
| FR-16 | First-party analytics | Phase 6 (inactive) | — | Production settings (F2, A8) |
| FR-17 | Reading time | Works | CHAPTER-05, STORY-04, COL-01; calibration BL-17 | — |
| FR-18 | Themes, OS default, persisted | Phase 5 FR-18; reader themes Batch C | ACCT-05 investigation | — |
| FR-19 | Nepali default, English, content language, translations | Phases 1, 4; FR-19 accepted | Wording review (OI-08) | 8 A |
| FR-20 | Responsive | All phases | Section 2.3 matrix; devices | 8 D |
| FR-21 | Collections and series | Phases 3–4, P7-4/5 B | COL-01–08 | — |
| FR-22 | Search (V1 basic) | Accepted 2026-12-13; P7-4 filters | SEARCH-02–08; body search DEFERRED (BL-05) | Access-log privacy |
| FR-23 | RSS/Atom | — | DEFERRED (BL-03) | — |
| FR-24 | Manga formats (image, PDF, HTML) | Phase 3 M5 | — | Hosted media |
| FR-25 | Illustration layers, real bubble text | Phase 3 M5 | Listening (bubbles) | Screen readers |
| FR-26 | Parts, chapters, pages, covers, navigation, full screen, zoom, progress, modes, themes | Phase 3 M5, Batch C | MANGA-02, MANGA-03, MANGA-LANDING | — |
| FR-27 | Originals preserved byte for byte | Phase 3 M5; backups | Recovery of originals (8 C) | — |
| FR-28 | HTML manga import, sanitised, scripts never run | Phase 3 M5 | Manga sandbox intermittency (OI-S1) | — |
| FR-29 | Protected works | Phase 5 C7 | PROT-01–03, AUTH-01 | Hosted positive path, key logging |

**Release gates attached to NFR and SR:** NFR-01 INP and real-user vitals (Phase 8); NFR-02 the
120 KB objective (after V1); NFR-03 listening and devices; NFR-05 SEO (8 E); NFR-10 iOS Safari
16+ on a device; SR-08 decided (no Turnstile at launch, 2026-12-30); SR-11 headers on the real domain (OI-18); SR-12 Option B
passed, repeat if backups change materially.

## 6. Codex independent audit: disposition of every finding

| Finding | Disposition | Entry |
|---|---|---|
| Home items (name, logo, signature, introduction, favourites, activation, header, polish, responsive) | Recorded | HOME-01–10 |
| Catalogue checks (latest, duplicates, omissions, protected, covers, openings, order, empty, long titles, Nepali, phones, completion, Recently published filters) | Resolved by P7-4/P7-5 B evidence; completion → activation; long titles → verification | CAT-00–02 |
| COL-01–08 | Confirmed missing (01–05, 07, 08 partial); 06 already accepted | 3.3 |
| READ-01–11 | 01 missing (= COL-07); 02 resolved by the newer short-date decision; others accepted or verification | 3.4 |
| STORY-01–08 | 01–04 partial/missing; 05–07 accepted; 08 activation | 3.5 |
| CHAPTER-01–10 | 01–05 missing (sidebar, phone list, chapter time); 06, 08, 10 accepted; 07 verification; 09 accepted | 3.5 |
| MANGA-LANDING-01–08 | Partial or design-only; 08 investigation | 3.6 |
| MANGA-01–04 | 01 verification; 02, 03 owner decisions; 04 accepted | 3.6 |
| PDF-01–09 | Hosted items verification; 07 investigation; 08 partial (agree the test does not use an extreme cover image); 09 accepted | 3.6 |
| Phone menu, returning header, search, polish | Recorded as the P7-5 E scope | 3.7–3.10 |
| COMMENT-01–06 | Confirmed: no avatars beside comments | 3.11 |
| Protected states | Recorded; key show/hide confirmed missing | PROT-01 |
| **Registration return path** | **Confirmed defect** (section 3.12 evidence) | AUTH-01 |
| Sign-in, D7, resend, recovery | D7 confirmed missing; show/hide and "Continue as guest" missing; email retention owner decision | AUTH-02–07 |
| Reader account (sidebar, valid grants, deletion, avatars) | Confirmed: single column; ended grants listed | ACCT-01–04 |
| No Contact/Privacy/Terms routes | **Confirmed** (route list, 2026-12-18); built 2026-12-28 | INFO-02–04 |
| System states, 404s | 404s accepted; matrix recorded | STATE-00/01 |
| Database and open issues | Recorded | Sections 7, 9 |

**Disagreements or refinements:** none of Codex's findings was found wrong. Three are refined:
(1) READ-02 is settled by the newer short-date decision, not open; (2) COL-06 (previous/next in
collections) already exists in Read next; (3) MANGA-LANDING-08's "quieter footer" conflicts with
nothing accepted but needs a proposal, not a fix.

## 7. Activation pending: migrations 17 and 18

| | Migration 17: home favourites (D3) | Migration 18: completion status (D5) |
|---|---|---|
| File | `supabase/migrations/20261216120000_home_favourites.sql` (SHA-256 bbb7f23b…99ca) | `supabase/migrations/20261217120000_work_completion.sql` |
| Implemented | Admin panel (`FavouritesPanel.tsx`), home section hidden when empty, at most three, explicit order, add/remove/reorder, audit, ineligible works drop out | Not set / Ongoing / Complete; existing works stay Not set; admin control; catalogue labels; D5 placement; protected works; no duplicates |
| Tested | pgTAP and E2E in CI | pgTAP 180; E2E for the pre-migration fallback **to confirm before activation** |
| Reviewed | P7-4 report section 4 (security) | `docs/security/migration-18-review.md` |
| Order | First | After 17 |
| Before applying | Owner approval; a fresh verified Backup taken just before applying (49803667549 no longer qualifies: daily Backups have run since); compatibility check | The same; fallback coverage confirmed |
| After applying | Permissions, dashboard, public presentation, regression, audit records, post-migration Backup | The same |
| Status | **ACTIVATION PENDING** | **ACTIVATION PENDING** |

Migrations 19 (one reaction) and 20 (who reacted) are prepared too, not applied: `docs/security/migration-19-20-review.md`; 19 before 20, both independent of 17 and 18.

A feature is never reported as hosted and working only because its migration and code exist.

## 8. Owner registers

### 8.1 Decisions (grouped, highest priority first)

| ID | Decision | Needed by | Recommendation / note |
|---|---|---|---|
| OD-06 | Link hover: thin scarlet underline or colour only | **Decided 2026-12-18: A** | Text colour kept, 150 ms, instant with reduced motion. **Replaced by the owner 2026-12-28: colour only, no line (POL-09)** |
| OD-13 | Search page: keep or trim the introduction, decorative line and Browse by form | **Decided 2026-12-18: S2** | Browse by form kept in the no-results state; placeholders approved provisionally |
| OD-09 | Keep the email after a failed sign-in | **Built 2026-12-26** | Email kept, password cleared (owner's preferred option) |
| OD-10 | Account protected works: valid grants only, or keep ended ones marked | **Built 2026-12-26** | Valid only; ended access is not listed |
| OD-08 | Manga completion on tall final pages (MANGA-03) | **Decided 2026-12-25** | Finished when the bottom of the last page has genuinely been on screen; separate from the author's completion status |
| OD-07 | Default manga layout on desktop and phones | **Decided 2026-12-25** | One page on computers and tablets; scroll on phones for image and HTML manga; PDFs one page; saved choices win |
| OD-14 | Long reading-page dates ("17 December 2026") | Optional | Short dates are accepted; change only if wanted |
| OD-11 | Author Studio layouts (dashboard, works, editor, focus mode) | **Delegated to Claude 2026-12-26** | Built; look and wording approved by the owner 2027-01-01 (section 3.20) with P7-8 B |
| OD-15 | Migrations 17 and 18: when to apply | Any time | Separate approvals and Backups |
| OD-16–20 | Domain; hosting; transactional email provider; monitoring; a private place for the list of deletions (RECOVER-02). Turnstile: **decided 2026-12-30, not at launch** | Phase 8 E | Costs approved separately |
| OD-21 | Launch and its costs | Phase 8 G | — |
| OD-22 | Publishing the saved owner brief | **Decided 2026-12-18:** laptop only, never published | Safe local preparation approved and done (section 12) |

### 8.2 Material only the owner can supply

(Supplied 2026-12-28: website name, smiley, signature, favicon, About, copyright wording, contact address, the four social addresses.)
Contact delivery (provider, sender) · homepage
introduction · favourites heading · the three favourite works ·
(English and Nepali wording approved 2027-01-01; the policies still need a professional legal review) · owner-approved representative real works for the final
content check.

### 8.3 Language review (OI-08)

Navigation, home, footer, forms, search, Start reading, dates, reading times, completion,
reactions, comments, manga and PDF controls, authentication, account, errors, admin terms.
Check Devanagari substitution, conjuncts, punctuation, wrapping, clipping and mixed-language
lines; correct `lang` declarations.

### 8.4 Content-fidelity matrix (release gate)

Indented poetry · multiple stanzas · empty lines · Nepali punctuation and conjuncts · mixed Nepali
and English · long stories · chaptered stories · essays with literary blocks · figures and
captions · image-only works · translation-linked works · protected works · image manga · PDF
manga · imported HTML manga · export and restore fidelity. Fabricated during development; the
owner's real works only with separate authorisation, never in CI. OI-43 stays closed unless a
real regression appears.

## 9. Open issues register (technical, security, verification)

The ROADMAP OI register remains the detailed history; this is the current list.

| ID | Issue | Status | Phase |
|---|---|---|---|
| Finding 7 | Firefox (Playwright) page crash at C2 and other points; never skipped or reported as passed | **Accepted by the owner 2026-12-31 as not blocking Phase 7**; no test removed or weakened; the check with stable Firefox 163 stays before the launch; its tests pass unchanged since Playwright 1.66.1 (Admin auth 52765297522), cause as OI-S27; reproduced on demand 2026-12-26 (scan, then a step without a reload); workaround as for finding 13, not a fix | 8 D (released-Firefox manual check) |
| Finding 11 | Firefox crash during the admin sign-in scan (2/40) | **Accepted by the owner 2026-12-31 as not blocking Phase 7**; no test removed or weakened; the check with stable Firefox 163 stays before the launch; its tests pass unchanged since Playwright 1.66.1 (Admin auth 52765297522), cause as OI-S27 | 8 D |
| Finding 12 | Firefox crash during the accessibility scan of a work page showing Continue reading (every time under Playwright's test runner, also on 22a2a33; never from a plain script, 48 of 48). Separate from finding 7 until a relationship is established (owner, 2026-12-25) | **Accepted by the owner 2026-12-31 as not blocking Phase 7**; no test removed or weakened; the check with stable Firefox 163 stays before the launch; its tests pass unchanged since Playwright 1.66.1 (Admin auth 52765297522), cause as OI-S27 | 8 D |
| VIS-01 | Long Continue reading button labels (owner's review of P7-5 F, 2026-12-25) | CORRECTED 2026-12-26: the label takes two lines; Start and Continue are equally high; for the owner's review | P7-8 A |
| VIS-02 | Phone footer link distribution (same review) | CORRECTED 2026-12-26: three and two links, never one alone, in every browser; for the owner's review | P7-8 A |
| VIS-03 | Excessive vertical spacing where applicable (same review) | CORRECTED 2026-12-26: one line per opening, smaller gaps; for the owner's review | P7-8 A |
| VIS-04 | Desktop chapter sidebar readability at 100% zoom (same review) | CORRECTED 2026-12-26: larger titles and numbers, a wider column from 1440 px; for the owner's review | P7-8 A |
| OI-28 | Autosave crashed-tab test intermittent; owner-approved context-level blocking in place (6319ab0); passed since; not closed by passes | OPEN (watch) | 8 D |
| OI-S1 | Manga sandbox intermittent failure (seen once, P7-0 run 1) | OPEN | 8 D |
| OI-S2 | Manga `ECONNRESET` on a media request (a pooled connection of the test, closed by the server while idle) | CLOSED 2026-12-25 (owner): test-only correction, own connection for each check; passed in all six runs since | P7-6 A |
| OI-S4 | Phone WebKit menu test needed its retry once (CI 51617283952): it measured the button while the header slid in, so the tap could miss (E3 report 4b) | CLOSED 2026-12-25 (CI 51682715508 on 1335c17: every phone menu test passes without a retry, without JavaScript and during the slide). The first correction hung in Firefox without JavaScript; replaced (P7-5 F report, sections 6 to 8) | P7-5 F |
| OI-S5 | The new protected-work test (`reading-navigation.spec.ts`) expects an English address after sign-in, but sign-in opens the reader's saved language (Nepali for the test reader). It stops the rest of that test and the 14-state accessibility test after it, in every browser | CLOSED 2026-12-25 (Admin auth 51682715439 on 1335c17: passes in Chromium, WebKit and Firefox; test fault, corrected and made stricter; P7-5 F report, sections 7 and 8) | P7-5 F |
| OI-S6 | WebKit on the Windows laptop, under the test runner only: choosing a chapter in the manga chapter list sometimes hangs (develop edd1aaf 5 of 16, P7-6 A 4 of 16; plain script 0 of 24 on each; CI passes) | OPEN (watch) | 8 D |
| OI-S7 | Test reports crowd out the nightly Backup: 388 MB on 2026-12-25, refused above 400 MB. Retention strategy approved and built 2026-12-25 (runbook, section 3; P7-6 A report 6b) | VERIFICATION ONLY (watch the next Backups) | P7-6 A / 8 A |
| OI-S3 | Design review: axe `scrollable-region-focusable` on the manga chapter reader (1 of 4 variants, en light, run 50229736274; clean in Batch C). Likely a check-timing race: axe runs straight after the window returns from 3440 to 1440 px, before the reader re-measures; the reader's code and CSS were unchanged in E1 (E1 report, section 5). Root cause not established. **Settled 2026-12-18 (E1 report section 10.2):** reproduced; for two frames after the return to 1440 px the pages are still sized for 3440 px, and axe run at once reports exactly this row (12 of 12), after settling never (0 of 12); 375 + 135 coverage checks clean; the reader is correct. Test-only fix 2675ce6 (settle before axe; a reader resize regression check) | **CLOSED** (design review 50282025516 on 8c6a405 clean in all four manga chapter variants) | — |
| OI-37 / PDF-07 | TBT; PDF work 132–307 ms (reported target 200 ms); part of the cause removed in P7-6 A | PARTIAL | 8 D |
| OI-39 / OI-41 | Devanagari font swap and Latin subset (230 KB allowance on Nepali work pages) | OPEN | 8 D |
| OI-02 | 120 KB JS objective (V1 limit 160 KB) | DEFERRED | after V1 |
| OI-42 | Work pages `no-store` for everyone; page-level caching design | OPEN | 8 E (never weakening protected access, revocation or privacy) |
| OI-40 | Hosted media publication and revocation (covers, PDFs, manga, chapter figures) | OPEN gate | 8 B |
| OI-06 / OI-18 | Public CSP `'unsafe-inline'`; HSTS and headers on the real domain | OPEN | 8 C/E |
| OI-07 | Transitive install scripts (supply chain) | OPEN | 8 C |
| OI-09 | Screen-reader listening (NVDA, TalkBack, VoiceOver) | OPEN gate | 8 D |
| OI-13 | Site-wide `noindex` during preview | Intentional | 8 H |
| OI-14 | Dev-server "Could not validate instant" warning | Known, dev only | 8 C review |
| OI-10/19/20 | Dependabot #6 held, #9 and Next 16.5 deferred, TypeScript 7 blocked | OWNER DECISION when relevant | 8 C |
| OI-23/24 | Advisor warnings accepted (leaked-password check needs Pro; unused indexes) | Accepted | 8 C re-check |
| ACCT-05 | Phone theme persistence | RESOLVED, ACCEPTED (E3, 2026-12-25): development-only cause (`allowedDevOrigins`), production unaffected; opt-in `DEV_ALLOWED_ORIGINS` | P7-5 E |
| STUDIO-12 | Editor toolbar band near the end of chaptered works | CORRECTED 2026-12-26 (P7-7 E) | P7-7 E |
| AUTH-01, AUTH-03 | Registration return path; D7 wrong-email correction | Built 2026-12-25; CI passed in Chromium and WebKit, new journeys pass in Firefox; accepted for development progression 2026-12-26 | P7-6 B |
| OI-S8 | The account pages (sign-in, registration, key form) show nothing without JavaScript: their content is streamed and a script puts it in place. Older than P7-6 B, found there; reading public works is not affected | CORRECTED 2026-12-26 (P7-7 A): the forms arrive in the page itself and work without JavaScript; a refused form's sentence is still not shown without it (Next.js) | P7-7 A (investigation, owner 2026-12-25) |
| OI-S9 | The header's language switch drops the return address on the sign-in and registration pages (as before P7-6 B). A way without added script is described in the P7-6 B report, section 11; not built | CORRECTED 2026-12-26 (P7-7 A): the switch keeps the work or chapter; no script added to public pages | P7-7 A (investigation with OI-S8, owner 2026-12-25): no added public-page script; `Referer` optional and untrusted; strict destination checks; safe fallback |
| OI-S10 | `manga-layouts.spec.ts:588` in Firefox: a late security-policy message from the previous page is counted against the manga page (Admin auth 51794729454). Test timing; no site fault found | Test-only correction approved and made 2026-12-26 (586bc32): the reader signs in on a separate page, every assertion kept. Rehearsed locally in Firefox: old version failed 20 of 20, corrected one passed 20 of 20; a real refusal still fails the test in all three browsers. CI pending with the next approved push | Next push |
| Finding 13 | Firefox crashes when a work is unlocked right after an accessibility scan on the same page (Admin auth 51775910304; reproduced locally; not seen without the scan) | **Accepted by the owner 2026-12-31 as not blocking Phase 7**; no test removed or weakened; the check with stable Firefox 163 stays before the launch; its tests pass unchanged since Playwright 1.66.1 (Admin auth 52765297522), cause as OI-S27; workaround in the journeys (fresh load around the scan, Firefox only), original steps kept as failing diagnostics (cover report, section 4) | 8 D (normal-Firefox manual check, with unlocking and accessibility interactions) |
| OI-S11 | Coming back with the browser's Back opened the editor with an old draft and a false conflict; a refresh while saves failed locked it (P7-8 A review) | CORRECTED 2026-12-26 (08dbda1), tested in three browsers; OI-43 report, section 10 | P7-8 A |
| OI-S12 | A wrong address under the account or the Studio was a blank page | CORRECTED 2026-12-26 (c9abf03); it answers with status 200 (private, `noindex`) | P7-8 A |
| OI-S13 | The database does not refuse to delete a picture that stands inside a text; the application checks before every deletion | OWNER DECISION: a small migration would add the second lock; not prepared | 8 C |
| OI-S14 | `autosave.spec.ts:116` reached its 90 s limit once in the design-review job (adbe939), passed in the other job | CORRECTED 2026-12-26 (00e86b3): a test fault. It pressed "New work" while the Studio was still changing to the Works page, then waited for the button of the page it had left. It now waits for the Works page; confirmed in CI (design review of 0836058: 255 passed) | P7-8 A |
| OI-S16 | Test artifacts filled the storage and delayed pushes and Backups | CORRECTED 2026-12-27: 54 superseded artifacts removed after verified copies; small bundles by default, 1 and 3 days, a 200 MB limit of their own (`docs/status/2026-12-27-ci-storage-report.md`). Confirmed on 0836058: five uploads, 1.6 MB | 8 F |
| OI-S17 | On a 320 px phone the last footer link could stand alone on its line, depending on the system font (Firefox in CI, 0836058, all three attempts) | CORRECTED 2026-12-27: balanced lines with real spaces between the links; no lonely link in 324 combinations of browser, language, width and letter size. Confirmed in CI (27a8328) | P7-8 A |
| OI-S18 | The Chromium and WebKit sign-in job was stopped at its 35-minute limit (0836058): 239 tests passed, 1 skipped, 97 without a result | CORRECTED 2026-12-27: limit 45 minutes, no test changed. Confirmed in CI (27a8328) | P7-8 A |
| OI-S15 | After one account picture replaced another, the header kept the old one until the page was loaded again (since P7-7 B; the browser reuses a picture it already has under the same address) | CORRECTED 2026-12-26, tested in three browsers | P7-8 A |
| OI-S19 | After a reaction, the refreshed page can lose its title for about 0.3 s (the browser tab shows the address): 1 of 144 reactions now, 5 of 384 on 388693a, so older than the branding; the framework redraws the title apart from the page | OPEN (minor; the accessibility scan in `engagement.spec.ts` waits for the title, as the other scans do) | 8 D |
| OI-S20 | Like pressed twice quickly: a second press within about 40 ms of the server's answer gave the reaction again instead of taking it back (WebKit, about 1 in 3 test runs; older than the branding) | CORRECTED locally 2026-12-28 (`use-reaction.ts` measures against the newest answer): 16 of 16 in WebKit | P7-8 B |
| OI-S21 | Hosted as one plain server (`next start`), a list or policy page that expired but was not visited before a restart can come back from the disk after it: Next.js remembers expiry in memory only. Works are not affected (their text is never on disk); lists and policies recover within an hour at most | OPEN: a hosting condition. Choose hosting that keeps the expiry (managed Next.js hosting does), or empty `.next/server/route-cache` at every start | 8 E |
| OI-S22 | Safari: part-way down a page, a press on the logo or another header link moved the page to the top and did nothing (Safari focuses the header, not the link; the header took that for Back to top). On the listing pages since E2/E3, on every reader page since batch 1 | CORRECTED locally 2026-12-29, new test in all browsers. **A real iPhone check stays before launch** | P7-8 B |
| OI-S23 | Two smaller faults of the returning header: after the browser's Back it could switch itself off for that page; a long jump down within half a second of Back to top left it shown | CORRECTED locally 2026-12-29, tested | P7-8 B |
| OI-S24 | Help & Support: Send, pressed while a picture was still being prepared, did nothing and said nothing | CORRECTED locally 2026-12-29: it waits ("Sending…") and goes by itself; a refused picture stops it. Tested | P7-8 B |
| OI-S25 | WebKit on Windows starts a page's scripts late in some loads (up to 10 s, with everything downloaded after 0.3 s and the processor idle). The same with the version before the four batches (6e1b904); never in Chromium or Firefox | OPEN: the test browser on this laptop, as far as can be seen; look at it once more in CI and on a real iPhone | 8 D |
| OI-S26 | The tab of a missing page said only “Gauruh” instead of “Page not found \| Gauruh”, once in the public Chromium run of 2026-12-30 (phone size). Not seen again in 140 further loads, also with the processor slowed down. That code has not changed since 28 December | OPEN: cause not known; the page itself was right; look at it again if CI shows it | 8 D |
| OI-S27 | The test Firefox crashes in accessibility scans of public pages (`branding`, `consent`, `help`); an ordinary Firefox 162.0.2 too | **ACCEPTED by the owner 2026-12-31 as not blocking Phase 7. The check with stable Firefox 163 stays a requirement before the launch. GitHub, 2026-12-31 (52765297985): 162.0.2 without the scanner 0 crashes in 60, with it 50 in 60, a tiny foreign page 5 in 5; 163 beta 0 in 125. Cause established:** Mozilla bug 2090055, corrected in Firefox 163 (planned 2027-01-08); it needs the scanner together with the test tool, not this site (`docs/security/phase-5-review.md`). Finding 11 reproduced on 2026-12-31 in the same way: 162.0.2 only with the scanner, 163 beta never. Playwright updated to 1.66.1 (owner, 2026-12-30), which reads names another way. `e2e-firefox/`, `released-firefox.yml`: the 162.0.2 row stays red on purpose | 8 D |
| OI-S28 | After signing in with the keyboard, the next Tab landed in the footer, not at the top of the new page | **CORRECTED 2026-12-31 (`e7ee7ad`).** It was so in Firefox **and** Chromium: the page left behind stays in the document, hidden. The header gets the focus now, as with Back to top; also after a new password. Test in all three browsers: `account-pages.spec.ts` | — |
| OI-S29 | WebKit, `returning-header.spec.ts:478`: the header stayed hidden after a reload, once on GitHub (2026-12-30), then passed. Probably the 7 seconds without a database | Not seen again in the second run (52687656820); passes in WebKit | — |
| OI-S30 | The two policy pages paused for about a second after a press on a line of the contents in WebKit 27.2 (Playwright 1.66.1): grids inside grids. `policies.spec.ts:44` failed on GitHub (52765297472) | **CORRECTED locally 2026-12-31 (`16d8dd9`)**, every position unchanged; **passed on GitHub** (52847093046) | — |
| OI-S31 | Dates on works and comments are the day in UTC; the Studio and the statistics use Nepal time, decisions the time the owner chose. What appears before 05:45 in Nepal (11:00 in Sydney in summer) shows the day before. Seen on 2026-12-31 while making the review pictures | OPEN, small: one clock for readers needs the owner's choice; the reading pages may not get script for it | after Phase 7 |
| COVER-01 | Covers taller than their box are cut off at the bottom: home and Recently published tiles (42–45% of a portrait cover seen), search rows (about 70%), story cards (89%); all three browsers (cover investigation, 2026-12-25). The picture keeps its natural height inside `.card-art` and `.result-cover` | **ACCEPTED for functional completion 2026-12-26** (CI passed in three browsers, ff425df; `docs/status/2026-12-26-cover-fixes-report.md`). Approved conditions: the whole cover without cropping, stretching or distortion, for portrait, landscape and square pictures, in the approved Phase 7 design; checked on every affected page, phone and desktop, both themes and languages, all three browsers; before-and-after pictures for the owner | After P7-6 B |
| COVER-02 | A cover's alternative text saved after the page was read stays old for readers until the work's cache expires (`saveAltText` expires no cache tag; same investigation) | **ACCEPTED for functional completion 2026-12-26** (CI passed in three browsers, ff425df): every work with the cover is refreshed. Approved with COVER-01, same conditions | After P7-6 B |
| COVER-03 | A shared image has no cover button on the Media page, although the database accepts it as any work's cover (cover investigation, 2026-12-25) | **ACCEPTED for functional completion 2026-12-26** (CI passed in three browsers, ff425df). Approved conditions: choose the work for an eligible shared image from a list; reuse without a second upload; image ownership and references kept; one work's cover never affects another's; public and protected rules intact; a published work asks for confirmation. No migration. Claude never assigns a cover to the owner's works | After P7-6 B |
| Skips | 10 documented `skip(` calls in e2e and e2e-auth; each must keep its written justification | VERIFICATION ONLY | 8 F |
| iOS | Safari iOS 16+ (NFR-10) on a real iPhone | VERIFICATION ONLY | 8 D |
| Dev branch | `diag/p75-batch-c-249fffb` kept for housekeeping review | OWNER (no deletion) | housekeeping |

## 10. Phase 8 and launch checklist

**8 A Branding and content:** section 8.2; final footer links; About/Contact/Privacy/Terms
designs, navigation and indexing proposed after the owner's text.

**8 B Database and hosted verification:** MIG-17, MIG-18 (approvals, Backups before and after);
hosted C1 registration and reset; protected positive path, revocation and key change; media
publication and revocation (OI-40), PDFs, manga, covers, chapter figures; AUTH-07 phone link;
`docs/runbooks/phase-5-owner-live-check.md`.

**8 C Security, privacy, recovery:** server-side auth, RLS and grants re-audit, MFA and aal2,
draft/revision and reader isolation, admin-only publishing, password policy, email verification,
sessions, recovery, deletion, audit logging; media (private originals, authorised serving, type
validation, metadata removal, limits, SVG complexity, HTML/CSS sanitisation, sandbox, original
integrity, self-hosted fonts, no third-party reading requests); protected works (unlock, failure,
revocation, key change, rate limits, abuse alert, private caching, media access, nothing sensitive
in logs); key logging condition on production (migration 14 F3, extended to analytics);
headers, CSP, HSTS (OI-06, OI-18); secret scanning; `npm audit` (no high/critical); supply chain
(OI-07); analytics privacy (DNT, GPC, identifier expiry, no raw IP, no search queries, admin and
test exclusion, export, retention); hosting access-log review (search URLs, analytics requests);
trusted client-address header and analytics settings (Phase 6 F2, A8); backups: scheduled,
encrypted, recovery key available, migrations 17/18 included after activation, originals and
security configuration restorable, the source-less disaster variant
(`docs/runbooks/backup-restore.md` section 9); Option B passed (2026-12-13), repeated only if
backups change materially. No destructive test against live data.

**8 D Accessibility and performance:** WCAG 2.2 AA on every template; NVDA, TalkBack, VoiceOver;
physical phones; released-Firefox manual journeys (findings 7, 11, 12, 13), with protected unlocking and accessibility interactions; OI-28, OI-S1, OI-S2; budgets
with exact bytes; INP lab measurement (theme, language, menu, manga and PDF turns, reactions,
comments, editor typing) via the Event Timing API; slow network and long content; PDF-07.

**8 E Production infrastructure and SEO:** separate production project and keys; domain and
redirects; HTTPS; production email; monitoring (free tier, approved); OI-42
caching; canonical URLs, `hreflang`, sitemap, robots, structured data, social metadata, favicon;
published/unpublished behaviour; true 404s; no protected content in metadata; About exclusions
until approved; `noindex` removed only at the authorised production stage.

**8 F Final integrated verification:** owner-approved real content in a non-public check;
content-fidelity sign-off; every automated suite together on the release candidate (unit, pgTAP,
E2E with accessibility and performance, Admin auth in three browsers, backup restore test and
drill); reader and author journeys; branding and informational pages; final security checks.

**8 G Owner launch approval:** consolidated readiness report, remaining limitations, costs.

**8 H Authorised launch and monitoring:** deployment only after explicit approval; live smoke
tests; domain, HTTPS, email; search eligibility; analytics; backup monitoring; real-user Web
Vitals (first-party, daily histograms per page kind, no per-reader data, needs its own reviewed
migration and must fit the JS limit; p75 over the first 28 days with at least 100 views per page
kind, fewer reported as insufficient data); post-launch corrections.

## 11. Superseded decisions (newer wins; history kept in the reports)

2026-12-26: print layouts (O12) move to after V1 (BL-16). The design work on remaining
interfaces, first held for the owner's mockups, was then given to Claude (plan section 9b).

| Older | Newer (date) |
|---|---|
| Lora (and OI-03 synthesised italics) | Gelasio with true italic + Noto Serif Devanagari (D1, 2026-12-16) |
| Batch A ending: Read next before reactions and comments | Reactions, comment field, comments, then Read next (2026-12-17) |
| Comments oldest first, all shown | Newest three threads, rest behind "Show all comments (N)", label unchanged when open |
| Pre-moderation | Post-moderation (ADR-018, 2026-12-10) |
| Latest chapter treated as final | Explicit completion status, set by the author only (D5) |
| Master reference: no engagement on the manga landing | D5: ongoing/not-set chaptered works (manga included) keep engagement on the work page (owner, 2026-12-17) |
| Full-screen phone search overlay (Open Decisions, 2026-12-17 proposal) | The search icon opens the existing search page (owner, 2026-12-17) |
| Search language-filter row (accepted P7-4) | Removed; both languages searched; old `lang` links still open |
| Search empty state: four category cards and four recent works (reference) | Six newest of the chosen kind, with conditional See all |
| Phone header: logo, search, menu, language, theme, account → planned "Logo, ने/EN, Search, Menu; theme and account in the menu" (P7-5 E proposal) | **Reversed (owner, 2026-12-18): the existing header stays (Logo · Search · Menu · ने / EN · Theme · Account); theme and account never move into the menu** |
| Author Studio paused indefinitely | Part of V1 (P7-7 C–F) |
| No About route (D8 pending) | Placeholder routes authorised (Batch C) |
| Soft delete for 30 days | Trash, explicit permanent deletion (M4, 2026-12-03) |
| Public media | Private originals, publication-aware media route (SR-04) |
| Search over body text (FR-22 original) | Metadata search in V1; body after V1 |
| JS 120 KB as the V1 limit | 160 KB V1 limit; 120 KB long-term objective |
| Full dates on reading pages (26-section brief, 7D) | Short dates everywhere (Batch A review); long dates optional (OD-14) |
| "Explore all collections" omitted (no index route) | Collections & Series index exists (D9, P7-4) |
| "Both" work language (mockup) | Not adopted: per-work language and manual translation links |
| ROADMAP Phase 7: "proposed, awaiting approval", Lora italic | Updated by this reconciliation (ROADMAP Phase 7 note) |

FR-07 and FR-19 acceptance (2026-12-14) and the Option B pass (2026-12-13) stand.

## 12. Repository and publication notes

- **The repository is public.**
- **The owner's 26-section brief stays on the owner's laptop only** (owner, 2026-12-18). It is
  never published, nor the names of the owner's private conversations, nor unnecessary personal
  file-system details. Published documents refer to it only as "the owner's private brief"; its
  requirements are carried into this checklist.
- **Outgoing history check (2026-12-18):** the brief and the conversation names exist only in
  the local commit 8eec16a. The laptop path with the Windows user name was already pushed in the
  PR branch (7 files, 8 commits; none on `develop`); it is replaced by the relative
  `..\Phase 7 design evidence` in the current documents.
- **Safe publication preparation (approved and done 2026-12-18):**
  - every unpushed commit was inspected individually: private markers were found in the added
    lines of 7f84aa6, 8eec16a and 7b3b450;
  - the unpushed commits were rebuilt byte for byte without them, with a first commit replacing
    the already-published laptop paths;
  - the final tree equals the approved state except that the brief is untracked;
  - the original history is kept on the local-only branch `local/p7-5-d-with-brief`, and the brief
    stays on the laptop (in place, and as a copy outside the project);
  - safeguards beyond `.git/info/exclude`: local pre-commit and pre-push checks refuse the brief,
    any private marker in added lines, messages or file names, and any `local/` branch;
  - the push was a plain fast-forward (no force-push), together with E1: 39cd2b1..9d9d720,
    2026-12-18, the pre-push checks passing;
  - the squash of the Phase 7 stack into `develop` was approved and done 2026-12-25 (22a2a33).
- The local design references (`docs/design/`) are excluded from git (`.git/info/exclude`) and
  stay local; their decisions are recorded here in words.
- `.codex/` stays untracked and untouched.
- Commits published with E1 (the clean, rebuilt history): 7d0abcf (relative paths), 996d09b
  (Batch C report), 42b7f4d (part-list test fix), 4e8dfad (acceptance notes), 2bb229d
  (reconciliation), 5664a34 (clarifications and the P7-5 E plan), 9d9d720 (E1). The E1 report
  commit is local until the next authorised push.

## 13. Post-V1 backlog

**Approved deferrals (owner decisions):** BL-01 Novel category · BL-02 Drama category · BL-03
RSS/Atom (FR-23) · BL-04 scheduled publishing (FR-09) · BL-05 full-body search (FR-22) · BL-06
fuzzy or spelling-tolerant search · BL-07 Bikram Sambat dates (OI-11) · BL-08 remembered visitor
locale (OI-11) · BL-09 "on hiatus" status · BL-10 panel-by-panel manga · BL-11 editable homepage
introduction · BL-12 uploaded collection covers (option a, recorded as a later idea) · BL-13 120 KB
JS optimisation (OI-02) · BL-14 Devanagari subsetting beyond V1 (OI-01).

**Listed in ROADMAP "Later" (not separately approved):** BL-15 audio readings · BL-16 print
stylesheet / EPUB export (owner, 2026-12-26: print layouts are
deferred until after V1; this replaces "approved in principle", O12 in the Phase 7 plan) · BL-17 real-reader reading-time calibration (OI-38) · BL-18 reader
bookmarks / highlights · BL-19 opt-in newsletter (also listed as out of scope in REQUIREMENTS
section 7: needs the owner's decision before any work) · BL-20 additional import formats.

**Version 1.1 (owner, 2026-12-31):** the features of Version 1 stay frozen. All creative ideas discussed lately belong to Version 1.1
and are planned only after the launch. A settled decision is opened again only for a real defect, a contradiction or a new risk.

**Outside V1 (not to be introduced):** multiple authors · paid subscriptions · advertising ·
reader-submitted works · native apps · real-time chat · machine translation · public reader
profiles · followers and social features · direct messaging.

## 14. The owner's instructions behind this checklist

- **26-section brief (2026-12-17; private, kept on the owner's laptop only).** Sanitised summary
  of what it requires, all carried into this checklist:
  1. Finish Batch C, then reconcile the whole project before further development (sections 1, 6).
  2. One permanent checklist reconciled with every project document (this file).
  3. Preserve the vision: Nepali default, English second, per-work language, separate
     translations, poetry, stories, writings, manga, collections and series, protected works, a
     private author environment, a quiet reading-first site; the warm paper look, dark theme,
     Gelasio with true italic, Noto Serif Devanagari, restrained scarlet; phones designed for
     phones; nothing of the owner's identity or literature invented.
  4. Batch C evidence and the review concerns A–F (done; Batch C report).
  5. Keep every accepted manga and PDF reader decision (MANGA-00, PDF-00).
  6. Interaction polish in three parts (sections 3.7–3.10; P7-5 E).
  7. Reading-page reconciliation: chaptered stories, manga landing, collections, metadata
     (sections 3.3–3.6).
  8. Keep the accepted ending and comments design (END-00, COMMENT-00).
  9. Protected and special reading (P7-6; section 3.12).
  10. Authentication, wrong-email recovery and the reader account (sections 3.13–3.14).
  11. System states (section 3.16).
  12. Migrations 17 and 18: implementation and activation kept separate (section 7).
  13. The Author Studio redesign stays in V1 (section 4).
  14. Branding, About and owner material (sections 3.15, 8.2).
  15. Language and literary-content acceptance (sections 8.3, 8.4).
  16. A permanent issue register (section 9).
  17. Accessibility, performance and responsiveness (section 2.3; Phase 8 D).
  18. Security, privacy and production readiness (section 10).
  19. Analytics and real-user performance, activation separate (sections 9, 10).
  20. SEO and public presentation (Phase 8 E).
  21. Final artistic acceptance (P7-8).
  22. A post-V1 backlog (section 13).
  23. Superseded decisions recorded (section 11).
  24. A recommended development order (section 2.1).
  25. Working rules (section 2.2; CLAUDE.md).
  26. The reconciliation report A–N.
- **P7-5 D instructions (2026-12-18):** working arrangement (Claude Code sole developer; Codex
  Desktop independent planner and reviewer); authorisation limited to inspection and
  documentation; statuses (section 1 rules); FR review (section 5); Codex's reader-facing audit
  (section 6); the owner's visual references for the phone menu and search (3.7, 3.9); the
  working roadmap (2.1); page inventory (section 15); milestone rules (2.2); testing and memory
  rules (2.3); registers (8, 13); deliverables A–N (returned in the reconciliation report).

## 15. Page acceptance inventory

**Reading this table:** a page is complete only when its last four columns are empty and the
owner has accepted it. "Accepted foundation" is what already works and must be preserved;
"Missing function" is behaviour that does not exist yet; "Design remaining" is presentation only;
"Verification / activation" is built but not yet proven or switched on; "Owner" is waiting for
the owner. Shared behaviour (header, footer, polish) is listed once (row 61) and verified once.

| # | Surface | Accepted foundation | Missing function | Design remaining | Verification / activation | Owner |
|---|---|---|---|---|---|---|
| 1 | Home | Four newest, browse by form, collections, empty states | — | — | Favourites (MIG-17); responsive acceptance (HOME-10) | Name, logo, introduction, favourites heading and works (HOME-01–06) |
| 2–5 | Poetry, Stories, Writings, Manga catalogues | Latest feature, full listing, covers, openings, protected metadata | — | — | Completion labels (CAT-01, MIG-18); long titles (CAT-02) | — |
| 6 | Recently published | Listing, form filters | — | — | — | — |
| 7 | Collections index | Index, grouping, typographic covers | — | — | — | — |
| 8–9 | Collection, series | Cover, description, count, Start reading, numbered order, locks; previous/next in Read next (COL-06) | — | — | — | — |
| 10–13 | Poem, standalone story, writing/essay, image-only | Full reading, figures, translations, endings | — | — | Mixed-language check (READ-10) | — |
| 14 | Chaptered story landing | Chapter list with parts, parent body | — | — | Completion label (STORY-08, MIG-18) | — |
| 15–16 | Chapter, intermediate chapter | Number, title, text, previous / all chapters / next, resume, navigation-only endings | — | — | — | — |
| 17 | Final chapter of a complete work | D5 ending code | — | — | MIG-18 activation | — |
| 18 | Ongoing / not-set chaptered work | Engagement on the work page (today's behaviour) | — | — | Labels after MIG-18 | — |
| 19 | Manga landing | Description, parts, chapter addresses | Chapter pictures (deferred, needs a migration) | — | Completion label (MIG-18) | — |
| 20–22 | Image, HTML, PDF manga chapters | Batch C reader (MANGA-00) | — | — | Physical devices (MANGA-01) | — |
| 23 | Standalone PDF | Batch C reader (PDF-00) | — | — | Hosted protected PDF, ranges, caching (PDF-01–04); devices (PDF-05); real artwork (PDF-06); blocking time (PDF-07) | — |
| 24 | Translation-linked works | FR-19 | — | — | — | — |
| 25–29 | Locked work, key form, unlocked, protected chapter, protected manga/PDF | Security flow (PROT-00, PROT-02) | — | Look of the P7-6 B screens: owner's confirmation | Hosted positive path, revocation, key change (PROT-03) | — |
| 30 | Search, initial | Six newest per kind, Collections all, filter row, rounded field, conditional See all, introduction (S2) (E3) | — | — | — | — |
| 31–33 | Search results, filtered, no results | Engine, filters, counts, no-results help, one filter row, old `lang` links, compact rows, tips (E3) | — | — | — | — |
| 34 | Phone menu | Full-screen menu with the four forms and Collections & Series (E3); header order unchanged (NAV-01) | — | — | Physical devices (8 D) | — |
| 35 | ~~Desktop search panel~~ (removed by the owner 2026-12-18: the pill opens the search page) | Pill (SEARCH-08, E3) | — | — | — | — |
| 36–38 | Reactions, comments and replies, guest prompt | Reactions, newest-first comments, replies, reporting, moderation, guest prompt | Avatars beside comments and replies (COMMENT-01–03); guest sign-up keeps the work: built in P7-6 B (AUTH-01) | — | Avatar updates and delivery (COMMENT-04–06) | Nepali strings (COMMENT-07) |
| 39–40 | Sign-in, registration | Forms, validation, generic errors, safe `next` on sign-in | Return address on registration built in P7-6 B (AUTH-01); password show/hide and Continue as guest (AUTH-02) | Literary introduction, phone layout (AUTH-02) | — | Keep email after failure (OD-09) |
| 41–42 | Registration confirmation, wrong-email correction | Generic anti-enumeration message | D7 correction built in P7-6 B (AUTH-03); resend to assess (AUTH-04) | — | — | — |
| 43 | Email verification and return | `/auth/confirm` with a validated `next` | Built in P7-6 B (AUTH-01) | — | Phone link on hosted HTTPS (AUTH-07) | — |
| 44–46 | Password recovery, new password, invalid/expired links | Request, reset, invalid-link notice | Show/hide on the new password (AUTH-06) | Presentation (AUTH-06) | Hosted and cross-device check (AUTH-06) | — |
| 47–53 | Account: profile and avatar, preferences, protected works, security, export, deletion | Every function (ACCT-00) | Avatar in comments (ACCT-04; never in the phone menu: NAV-01) | Sidebar and phone selector (ACCT-01); expandable deletion (ACCT-03) | Theme persistence (ACCT-05) | Ended grants (OD-10) |
| 54 | About | The owner’s signature, name and sentence (no placeholder since 2026-12-28); the Nepali sentence waits for the owner | — | Final design after the text | — | About text (INFO-01) |
| 55–57 | Contact, Privacy, Terms | Built 2026-12-28 | Delivery settings; the owner's texts | Design | — | Texts (INFO-02–04) |
| 58 | Footer | Option C, Back to top, spacing, logo tilt (E1) | Informational links after INFO pages (FOOT-01) | — | — | Identity and signature (FOOT-01) |
| 59–60 | Loading, empty, missing and error states | True 404s (STATE-00) | — | State matrix (STATE-01) | Each state captured in both themes and languages | — |
| 61 | Shared: header, polish, returning header | Header, avatar, language and theme switches, feedback states (E1), returning header (E2, E3) | — | — | Physical devices (8 D) | — |

Each row is accepted only when its function and design are complete in English and Nepali, light
and dark, desktop and phone, by keyboard and touch, with accessibility, performance budgets,
security checks and automated tests passing, the physical-device check done (Phase 8 D), and the
owner's acceptance recorded. Author Studio surfaces are listed in section 4.
