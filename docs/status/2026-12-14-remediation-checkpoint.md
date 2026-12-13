# Audit remediation: checkpoint report (2026-12-14)

For the owner's review. It covers the work authorised in "Audit Remediation: Owner Decisions
and Continued Execution" and the revised Firefox priority, both 2026-12-13. Nothing here has
been applied to a hosted project or merged.

## 1. Where things stand

| Item | State | Evidence |
|---|---|---|
| OI-43 editor content integrity | Two editor defects fixed and verified in CI; R1 to R3 implemented and verified in CI. **The historical incident is not explained and OI-43 stays open:** it needs your review of the fixes and your live check | `docs/status/2026-12-13-oi-43-content-integrity.md`; PR #12; runbook `docs/runbooks/oi-43-owner-live-check.md` |
| FR-07 image with caption (F1 to F4) | Implemented; CI-verified on the local stack | PR #13 (draft); `docs/plans/fr-07-image-with-caption.md` |
| FR-19 translation links (T1 to T4) | Implemented; CI-verified on the local stack | PR #13; `docs/plans/fr-19-translation-links.md` |
| Migration 16 | Written and tested, **not applied**; awaiting your authorisation | `docs/security/migration-16-review.md`; `docs/runbooks/apply-migration-16.md` |
| Coverage (≥ 80% lines, unchanged scope) | **Met: 85.1%** (CI 49129214787); first measurement was 45.4% | `TESTING.md` section 1 |
| Firefox finding 7 | Deprioritised per your decision; still failing visibly in CI; never reported as passed | section 4 |
| Phase 7 | Not started | |

## 2. Repeated acceptance checks (Phase 3 and 4) and cross-phase regressions

**Runs:**
- Admin auth 49127194740 on db8a645. That commit holds every application change of this round,
  including the four fixes in section 3; later commits add only tests and documents.
- CI 49127194684 on the same commit.
- Database 49108279680 (926 pgTAP tests).
- The confirming runs on the final commit 6495a26, with the same results:
  - Admin auth 49129214785: Chromium and WebKit 168 passed, 3 skipped, 0 failed; Firefox
    finding 7 only.
  - CI 49129214787: public E2E 280 passed, none flaky; unit tests and coverage passed.
  - Database 49129214806: 926 pgTAP tests, PASS on re-run. The first attempt failed before any
    test, because the runner could not bind port 54324 when starting the containers; every
    migration, 16 included, had applied without error.

**Overall results:**
- Chromium and WebKit: **168 passed, 3 skipped, 0 failed**. The 3 skipped tests are the known
  Chromium-only measurements.
- Public E2E: **279 passed**, 24 skipped by design. One flaky test: Firefox "Page crashed"
  during the axe scan of the admin sign-in page; it passed on retry (section 4).
- Unit tests: 645 pass.

| Criterion (ROADMAP) | Evidence in these runs | Result |
|---|---|---|
| P3: autosave ≤ 3 s; a killed tab loses ≤ 5 s | `autosave.spec.ts` (autosave within 3 s; crashed tab restored; the OI-43 and R1 to R3 tests) | ✅ |
| P3: verse round-trips byte-identical | unit golden tests; `editor.spec.ts`; `verse-paste.spec.ts`; `publishing.spec.ts` (verse exact in /ne and /en) | ✅ |
| P3: editing a published work changes nothing public until republish | `publishing.spec.ts`, `public-cache.spec.ts` (draft edits stay private) | ✅ |
| P3: ST-09, ST-10, ST-12; uploads > 4.5 MB via signed URL | `media.spec.ts` (no file through the app; refused files; budget; rollback) | ✅ |
| P3: editor bundle absent from reader routes | `scripts/check-media-trace.mjs` in CI (also follows on-demand chunks) | ✅ |
| P3: access-token claims; role revocation | `admin-auth.spec.ts`; new unit tests of the server guard (`src/lib/auth/session.test.ts`) | ✅ |
| P3: MFA enforcement | `admin-auth.spec.ts` (aal1 held at MFA; TOTP; wrong code refused) | ✅ |
| **P3 reopened: FR-07 figure** | `figures-translations.spec.ts` (insert with alt and caption, alt required, decorative, database refusal, served copy only, original 404, axe, revocation on unpublish); pgTAP 140 | ✅ on the local stack. Hosted check after migration 16 and your upload approval |
| P4: V1 performance limits (LCP, CLS, JS, fonts) | `publishing.spec.ts` "reading pages stay within the V1 performance limits" (Chromium) | ✅ |
| P4: manga reader (keyboard, alt text, preload, formats) | `manga.spec.ts` reader journey; reader code unchanged in this round | ✅ |
| P4: OI-26 real 404s | `foundation.spec.ts` localised 404; `public-cache.spec.ts` (not-found becomes public after publishing) | ✅ |
| P4: publishing updates home, listing and work pages within 5 s | `public-cache.spec.ts` | ✅ |
| P4: axe 0 serious/critical; reflow at 320 px | `accessibility.spec.ts`, `foundation.spec.ts` responsive layout; figure axe test | ✅ (Firefox flaky crash noted, section 4) |
| P4: reading time within ±20% | `reading-time` unit tests (+10 s per figure, F3) | ✅ |
| **P4 reopened: FR-19 translation links** | `figures-translations.spec.ts` (draft linkable, listed partners only, both ways, JSON-LD, no `hreflang` alternate, Trash keeps the link, removal, audit); pgTAP 150 | ✅ on the local stack. Hosted check after migration 16 |

**Cross-phase regressions** (all passed in Chromium and WebKit in the same run):
- reader accounts and moderation (`reader-account`, `reader-moderation`);
- protected works (`protected-works`);
- search (`search`);
- analytics (`analytics`);
- export (`export-draft`, the publishing export);
- ordering (`reorder`);
- caching (`public-cache`).

The analytics log review (no visitor address or user agent in any log) passed in every Admin
auth run. The backup restore test and drill did not run in this round, because no backup file
changed. They run again with the Phase 8 final integrated regression suite.

**Not covered here, still open:**
- the hosted checks;
- the Nepali wording review;
- screen-reader listening;
- the released-Firefox manual check;
- all other pre-launch gates.

## 3. Defects found and fixed in this round

| Defect | Severity | Fix |
|---|---|---|
| OI-43 defect 1: Undo could step back across a restored or replaced text, and autosave stored it | High (content integrity) | PR #12, with regression tests |
| OI-43 defect 2: leaving through an in-app link within about a second of typing cancelled the save | High (content integrity) | PR #12, with regression tests |
| `claimedType`: a declared type such as `toString` matched an inherited member; preparation then returned no extension and used the PDF size limit | Low (administrator only; finalisation re-checks the bytes, so nothing unsafe was stored) | Own-property lookup; unit tests |
| `publishChapter` checked that the chapter belongs to the work only after publishing it | Low (administrator only, forged form) | Checked before writing; unit tests |
| `moveChapter` and `movePart` expired another work's pages for a mismatched form | Low | Checked before writing; unit tests |
| Coverage report showed an empty scope as a 100% pass | Process (could hide a regression) | Reports NOT MEASURED and fails |
| FR-19 E2E test used a Node variable inside a browser closure | Test only | Fixed; the application was unchanged |

## 4. Firefox (owner decision 2026-12-13: deprioritised, not abandoned)

**Results in this round:**
- The Admin auth Firefox job ran in every run. Its setup step always passed. The test step
  failed only with finding 7's "Page crashed", on the C2 test or the account-pages test,
  varying by run; 18 tests passed before the crash in each run.
- The public suite had one Firefox "Page crashed" during an axe scan, which passed on retry.
  This is the same symptom in a different suite. It is recorded here as more evidence for
  finding 7, not dismissed.
- No other Firefox failure appeared, so there is no sign of a regression introduced by this
  round.

**No further investigation this round,** per your decision: there was no meaningful new
evidence and no cheap fix. The manual check in a released Firefox stays mandatory before
launch. If the site works there but the automated crash persists, it will come to you as a
documented testing limitation.

## 5. Decisions and actions for you

1. **Review the OI-43 fixes and run the live check** (`docs/runbooks/oi-43-owner-live-check.md`,
   about 15 minutes, placeholder work only). OI-43 stays open until then.
2. **Migration 16 application.** Before you authorise it, read:
   - the scope, test results, data compatibility, residual risks and rollback:
     `docs/security/migration-16-review.md`;
   - the steps, with Backups before and after: `docs/runbooks/apply-migration-16.md`.

   Rollback order: revert the application; then a corrective migration 16a; a Backup restore
   only as the last resort. The file's SHA-256 is recorded in the runbook.
3. **Merge order** (each with your approval): PR #12 (OI-43) into `develop`; then migration 16
   by you; then PR #13.
4. **Coverage enforcement:** whether CI should fail below 80% lines from now on.
   Recommendation: yes, for lines in the requirement scope, as measured above.
5. **F1 (migration 16 review):** whether a work consisting only of an uncaptioned image should
   be publishable (today it is refused).
6. Hosted figure checks need your approval to upload a placeholder image to the dev project.

## 6. Next

After your decisions:
- the hosted verification of migration 16;
- the merges;
- the hosted FR-07 and FR-19 checks.

Phase 7 waits for your acceptance of this remediation.
