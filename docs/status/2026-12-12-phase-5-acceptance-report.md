# Phase 5 (reader accounts, community and protected works): acceptance report

**Owner decision 2026-12-13: Phase 5 accepted for its implemented, automatically verified scope.** The open items in section 3 are not passed and remain gates; the live-check runbook is kept for a later session. Artifact storage optimisation accepted.

Prepared 2026-12-12 for the owner's acceptance decision. Fabricated placeholder content only;
no existing work, revision or account was read or changed.

**Recommendation:** accept Phase 5 **for its automated scope**, with the open items in section 3
carried as named release gates. Alternatively, accept after the owner live check (section 4), if
you prefer the hosted checks done first.

## 1. What Phase 5 delivered

| Checkpoint | Content | State |
|---|---|---|
| C1 | Reader sign-up, email confirmation, sign-in, password reset; reader and administrator separation | CI ✅; hosted check open |
| C2 / C2b | Profile, preferences, avatar, data export, account deletion with password re-authentication | CI ✅ (Chromium, WebKit); Firefox finding 7 |
| C3 | Reactions (5 kinds), exact totals, nothing personal in cached pages | CI ✅ all three browsers |
| C4 | Post-moderated plain-text comments: edit ("Edited"), reply, delete, report | CI ✅ all three browsers |
| C5 | Moderation (hide, restore, spam, remove, resolve, audited); database limiter (PT429) | CI ✅ all three browsers |
| FR-18 | Theme hand-off | CI ✅ |
| C7 | Protected works (migration 14, ADR-029): catalogue stays public; account plus the work's key; grants per account; key change, revoke, pause; limits; audit without keys | CI ✅ **all three browsers** (from 2026-12-12); hosted read-only verification ✅; hosted positive path open |
| C6 | Verification and the security review, including C7 | ✅ for the automated scope (`docs/security/phase-5-review.md` section 4) |

## 2. Acceptance criteria (ROADMAP Phase 5)

| AC | Result |
|---|---|
| Journeys 3 and 6 in Chromium, WebKit and Firefox | Journey 6 ✅ in all three browsers. Journey 3 ✅ in Chromium and WebKit; **Firefox ❌, finding 7 only** (the C2 test's page crash). Not marked passed |
| ST-05, ST-06, ST-11, ST-13 | ✅ (pgTAP 798 tests; E2E C4) |
| Comments and reactions do not make work pages dynamic (cache headers) | ✅ **as far as Phase 5 is concerned**: a reader's session gives identical headers, no cookie and no personal data. **New finding OI-42:** work pages are `private, no-store` for everyone and have been since Phase 3 (per-request rendering, cached data). Phase 8 |
| Account deletion removes everything and ends sessions | ✅ in Chromium and WebKit (C2 test; pgTAP); Firefox finding 7 |
| Readers cannot publish, restore or un-hide; counters exact | ✅ (pgTAP `040_community`; E2E) |
| C7 | ✅ in CI in all three browsers and verified read-only on the hosted project; the hosted positive path is open |

**Evidence runs (develop, 2026-12-12):**
- Admin auth 48989661181: Chromium + WebKit 123/123; Firefox 12/13, finding 7 only;
- CI 48987923127: 358 unit tests; 256 public E2E passed, 24 skipped by design;
- Database 48979910561: 798 pgTAP tests;
- Backup restore test 48979910621.

**Performance (lab, Slow 4G):**
- LCP 0.80–0.86 s;
- JS 155–157 KB (limit 160);
- fonts 199 KB and 227 KB (limits 205 and 230).

## 3. Open items: not passed, and carried as gates

| Item | Gate |
|---|---|
| Firefox journey 3 (finding 7, CI page crash) | Manual check in a released Firefox before launch |
| C1 hosted registration and reset | Owner live check, Part A |
| OI-40 hosted media publication and revocation | Owner live check, Parts B and D |
| C7 hosted positive path | Owner live check, Part C |
| OI-42 work pages not CDN-cacheable | Phase 8 hosting design |
| Turnstile; production email; key logging on production (migration 14 F3); Nepali wording; screen readers; Option B | Unchanged pre-launch gates |

## 4. Close-out changes made in this checkpoint

- **Finding 9 (fixed):** the work's description (catalogue, link previews, protected landing
  page) had no admin field. It is now a **Description** form on the work's page:
  - saved to the draft (aal2 RLS, 2,000 characters, NFC);
  - published with the work;
  - covered by the E2E journey.

  No migration.
- **Finding 8 (corrected):** earlier reports overstated browser coverage (C7 had run in Chromium
  only). Records corrected; C7 now runs in WebKit and Firefox.
- **Test fixes:**
  - each browser's C7 run starts with an empty key-attempt window (the Firefox run had met the
    correct per-minute limit left by WebKit);
  - a direct cache-header comparison was added (it found OI-42).
- **Owner live-check runbook** `docs/runbooks/phase-5-owner-live-check.md`: one session of about
  45 minutes for C1, OI-40 and C7, with fabricated content and full clean-up. Wording is checked
  against the UI.
- **Plans for approval (not started):**
  - `docs/plans/fr-22-search.md` (catalogue search, no migration; placed after Phase 5, before
    Phase 6);
  - `docs/plans/phase-6-plan.md`;
  - `docs/plans/option-b-restore-rehearsal.md`.
- **Dependabot assessment:** `docs/status/2026-12-12-dependabot-assessment.md`.
  - #3: approve after a rebase;
  - #6: hold;
  - #7: approve after a rebase, plus a Backup and restore-test run.

  Nothing is merged.
- **Artifact storage:**
  - 387.0 MB before the clean-up, 71.7 MB right after it;
  - 128.4 MB now, including today's close-out runs. Their reports expire after 2 days, and
    reports upload only for a suite that failed;
  - all 23 database and 10 media backups are kept, and so are the failure diagnostics for open
    findings;
  - headroom under the 400 MB backup cap: about 270 MB.

## 5. Decisions for you

1. Accept Phase 5 now (automated scope, gates in section 3), or after the live check.
2. When to run the live check (`docs/runbooks/phase-5-owner-live-check.md`).
3. The FR-22 search plan, the Phase 6 plan and the Option B plan (each has its own decisions
   section).
4. Dependabot #3, #6 and #7.
