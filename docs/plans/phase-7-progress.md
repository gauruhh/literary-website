# Phase 7 completion: live progress

**Authority:** the owner's authorisation of 2026-12-26 (`phase-7-plan.md`, section 9b). **To resume:** read this
file, then `git log` on the current branch. Update it at every commit that finishes a step.

## Branches

| Branch | Holds | Base | PR |
|---|---|---|---|
| `design/p7-reader-completion` | Six earlier local commits, P7-6 C, P7-7 A, P7-7 B, reader checkpoint | `design/p7-6-b-protected-access` (ff425df) | #22 (draft) |
| `design/p7-author-studio` | P7-7 C to F, P7-8 A, and every correction, those for PR #22 included | `design/p7-reader-completion` | #23 (draft) |

## Batches

| Batch | State | Commits |
|---|---|---|
| P7-6 C system screens | Built; CI of PR #22 read, corrections on the Studio branch | with P7-7 B |
| P7-7 A authentication | Built; CI of PR #22 read, corrections on the Studio branch | with P7-7 B |
| P7-7 B reader account | Built; CI of PR #22 read, corrections on the Studio branch | 4aa8eb2, 88aeed4, 2d30b4e, b25172e |
| Reader checkpoint | Done within P7-8 A | |
| P7-7 C dashboard | Built; CI of PR #23 read, three corrections made | 82b0509 |
| P7-7 D works management | Built; CI of PR #23 read, three corrections made | 82b0509 |
| P7-7 E editor | Built; CI of PR #23 read, three corrections made | 8cb1ef9 |
| P7-7 F remaining Studio | Built; CI of PR #23 read, three corrections made | f5c8e53, d20ee06, 7e54424 |
| Phone account redesign (owner, 2026-12-26) | Built and tested locally in three browsers; CI with the next push | this commit |
| P7-8 A complete review | Done; phone account and reactions included; CI of 81ab050 green except Firefox findings 7, 12, 13 | 0c00623 to f8ce940 |
| P7-8 B preparation | Pictures done; report `docs/status/2026-12-26-phase-7-completion-report.md` waits for the CI results | |
| Four batches (owner, 2026-12-28): design consistency; privacy, Terms, analytics, retention; moderation and notifications; Help & Support | Built and tested locally, not pushed; migrations 17 to 26 not applied; report `docs/status/2026-12-28-four-batches-report.md`. **Waits for the owner's artistic review: nothing further starts before it** | 980fbc3 to a92ad01 and the report commit |

## Design decisions

| # | Decision | Reason |
|---|---|---|
| 1 | One illustration for a missing page: an open book in thin outline with the brand mark above it. The mark is the existing placeholder ring | The original smiley artwork is not in the project (D2); the drawing takes the real mark as soon as it exists |
| 2 | A still loading skeleton, shown only after 250 ms | Quiet; nothing flashes on a fast connection |
| 3 | One confirmation dialog (the browser's own `<dialog>`), Cancel first and focused | One component for the reader site and the Studio |
| 4 | Offline messages stand beside the action concerned; text reading pages get no script for them | Owner's rule |
| 5 | After a refused sign-in the email stays and the password is cleared (OD-09); the confirmation email can be asked for again after *every* refusal | The offer never says whether an address is known |
| 6 | "Use a different email" is the way to change an address. Changing the address of an existing account is not built | It needs new email templates and hosted settings: an owner decision, and a new feature |
| 7 | The account is five pages (Profile, Preferences, Protected works, Security, Privacy) with one navigation | ACCT-01; each has its own address and works without script |
| 8 | Protected works lists only what the reader can open now (OD-10) | Owner's instruction |
| 9 | Pictures are served as `/api/avatar` (own) and `/api/avatar/<comment>` | The stored file's name contains the account number, which no page shows any more (COMMENT-06) |
| 10 | The Studio is English only, with one navigation: a column on wide screens, one button on narrow ones | Owner's direction; the author reads English controls |
| 11 | A work's page opens on its text (or its chapters); everything else is in tabs with their own address. Panels stay mounted | Writing first; saving, undo and the cursor never depend on a tab |
| 12 | Every consequential Studio action asks in the page (one dialog component), and says what happens to readers | One component; the browser's own "leave?" question stays for unsaved text |
| 13 | Each library file has its own page: where it is used, alternative text, cover choices, deletion | The list stays a picture grid |
| 14 | A file is deleted only when nothing uses it: works, drafts, saved versions, chapters, parts, collections, Trash. Rows first, then the files | An interruption can leave a private orphan file, never a broken work |
| 15 | Cover tiles are 4:3 (they were 16:10) | HOME-10: more of a tall cover is seen, the row stays calm; compared with fabricated artwork |

| 16 | The phone account follows the owner's picture (`docs/design/references/`, local only). The account picture is about 164 px wide, as in the picture; the written text said 100 to 112 px. One value: `--avatar` in `account.css` | The owner made the picture the primary reference, and approved 164 px on 2026-12-27 |
| 17 | The name and picture are saved together by one action, which checks everything before it writes | Nothing changes before "Save changes", and a refused picture leaves the name alone |
| 18 | Leaving with unsaved entries asks; the browser's Back cannot be held, so Forward finds the entries again | No fragile history tricks |

## Defects found and corrected on the way

- The header kept the old account picture after a new one replaced it, until a reload (old; found by the new tests).

- **An old draft after the browser's Back** (08dbda1): the kept page opened the editor with the text it was first
  drawn with and then reported a false conflict; "Load" in that question would have lost the newer words. The editor
  now waits for a save under way and reads the newest draft. Possibly what happened in OI-43 (its report, section 10).
- A refresh of the page while saves were failing locked the editor behind the recovery question (08dbda1).
- A wrong address under the account or the Studio was a blank page (c9abf03). It answers with status 200, is private
  and `noindex`.
- A refused Studio form was emptied; a request that failed on the way replaced the whole page (963f81d).
- Files used as manga pages were shown as "not used" (the database refused their deletion all the same); a library
  above 1,000 files was cut off; a PDF uploaded from a chapter's page would have failed once deployed (9c80516).
- Escape did not leave focus mode from within the text; "3 image pages added." disappeared at once (09669aa).
- A manga or PDF page that cannot be loaded says so and offers "Try again" (d80a93b).
- A very long word in a title made phones scroll sideways (c186e30, ba8111a); a wrapped facts line began with a dot
  (f8ce940).
- Unlocking a protected chapter landed on the work's page: the router kept the locked page (2d30b4e).
- After a save on another tab the Writing tab opened again: Next.js did not know the tab's address (7e54424).
- Safari only: Escape did not close the Studio's phone menu (7e54424).

- Text typed while the previous comment was still being posted was wiped when it finished (old; test added).
- OI-S8: the account forms now arrive in the HTML and work without JavaScript.
- OI-S9: the language switch keeps the work or chapter, with no added script on public pages.

## Tests

- Local, 2026-12-26: types, lint and format clean; unit tests pass. Production build passes.
- Local browsers (stand-in database, fabricated data): the new `e2e/account-and-system.spec.ts` passes in
  Chromium, Firefox and WebKit. The signed-in account pages: 156 axe and width checks, no finding. WebKit on Windows
  fails 15 Tab-key checks in `accessibility.spec.ts`, the known Windows-only difference (they pass in CI).
- JavaScript (local measure, before → after): work 163,793 → 160,986 B, chapter 162,735 → 159,930 B, listing
  161,457 → 158,653 B. The error page no longer brings the translation library to every page.
- PR #22 (4aa8eb2) in CI: guard, types, lint, unit, build, public E2E and accessibility pass. Admin auth 263 passed,
  4 failed, 22 not run; design review 214 passed, 2 failed; two causes, both corrected on the Studio branch.
  Firefox: findings 7, 12, 13 and the same two.
- Studio, local (stand-in database): `e2e-auth/studio.spec.ts` passes in Chromium, WebKit and, without the axe scan,
  Firefox (with the scan Playwright's Firefox crashes, as in finding 7). 860 unit tests pass. Every Studio page has no
  axe finding and no overflow at 320, 390, 768, 1280, 1440 and 1920 px (Chromium; 390 and 1280 in WebKit).
- Reading pages are unchanged by the Studio work: work 160,988 B, chapter 159,932 B, listing 158,653 B.

- PR #23 (adbe939) in CI: guard, types, lint, unit, build, public E2E and accessibility pass. Admin auth 293 passed,
  3 failed, 5 not run; design review 215 passed, 4 failed (the same three, and one timeout of `autosave.spec.ts:116`
  that passed in the other job: watched), 20 not run. The design scan itself: 252 page states, no axe finding, no
  overflow; specimens 92 of 92. The three failures are corrected (09669aa and a test that measured buttons under an
  open menu). Firefox 66 passed, 3 failed: the two diagnostics and finding 12; OI-S10 did not come back.
- After the P7-8 A corrections, local: 867 unit tests; `studio.spec.ts` 10 of 10 in Chromium and WebKit, and in
  Firefox without the axe scan; `account-and-system.spec.ts` in three browsers (one WebKit time limit on this slow
  laptop, repeated by hand without a fault). Scripts: work 160,987 B, chapter 159,931 B, listing 158,653 B.
- Firefox findings: the crash needs Playwright's Firefox, its test runner and axe's ARIA-attribute rules together
  (`aria-allowed-attr` alone: 3 of 3; colour contrast alone: 0 of 5). Why the browser crashes is not established.

## Open defects and limits

- Firefox findings 7, 11, 12, 13: open. The corrected diagnostics (1808a36) and OI-S10 (586bc32) need CI. The steps
  of finding 7's diagnostic now use the preferences page, where the language is chosen since P7-7 B.
- Without JavaScript a refused form is refused correctly but its sentence is not shown (Next.js does not give the
  answer back to the page; the same before this work). A missing page is blank without JavaScript (also Next.js).
- The database itself does not refuse to delete a picture that stands inside a text; the application checks it before
  every deletion. A small migration would add the second lock (owner's decision, not prepared).
- A single word longer than a phone's line inside a poem still widens the page: the author's line is not broken.
- Two administrators' windows at the same instant: a picture placed in a text in the moment a deletion runs is not
  protected by the database (same small migration as above).
- The original smiley artwork is not in the project; the placeholder ring stays (D2).

## Next steps

1. Pushed on 2026-12-27 with the phone account, two test corrections and the smaller CI uploads
   (`docs/status/2026-12-27-ci-storage-report.md`).
2. CI of 0836058: design review 255 passed (phone account and both test corrections confirmed); public tests 543 passed,
   1 failed (OI-S17, a real fault, corrected); Firefox 78 passed, 3 known failures; the Chromium and WebKit job was
   stopped at its time limit (OI-S18, corrected). CI of 27a8328: everything passes except the three known Firefox
   failures.
   **Reactions and comments (owner, 2026-12-27; COMMENT-08 to 11):** built and verified, with migrations 19 and 20
   prepared, not applied. CI of 81ab050: everything passes (355 signed-in tests in Chromium and WebKit, 544 public, 1,047
   database, 887 unit, 268 design review) except Firefox findings 7, 12 and 13. **P7-8 A done.**
3. **P7-8 B, the owner's artistic review, is under way (2026-12-27).** Protected works is visually approved; the 4:3
   covers stay for the review; no design change until the owner's consolidated feedback. No merge, deployment or
   migration, and no Phase 8.
4. **One colour feedback for the whole site (owner, 2026-12-28; POL-09)** is built and tested locally:
   `docs/status/2026-12-28-interaction-feedback-report.md`. Pushed (388693a). CI: public tests, unit and database pass;
   the sign-in job had two test faults, corrected locally (a race in K1's work-page test; a colour written in another
   notation); Firefox findings 7, 12 and 13; the design review could not start (Docker network on the runner).
5. **Gauruh branding (owner, 2026-12-28; BRAND-01)** is built and tested locally, **not pushed**: `docs/status/2026-12-28-gauruh-branding-report.md`.
   Local commits ac77282 to ff50e29 and the report. Next: the owner's review and decisions (report, section 9).
6. **Social links and contact for signed-in readers only (owner, 2026-12-28; MEMBER-01)** are built and tested locally,
   not pushed: `docs/status/2026-12-28-members-only-report.md`. Next: the owner's review.
7. **Four batches (owner, 2026-12-28)** are built and tested locally, not pushed: design and consistency; privacy, Terms
   and analytics; moderation, notifications and appeals; Help & Support. Migrations 21 to 26 are prepared, **not applied**.
   Design `docs/plans/four-batches-design.md`, report `docs/status/2026-12-28-four-batches-report.md`. Next: the owner's
   review and decisions (report, section 18).
8. **Second round (owner, 2026-12-29)**, built and tested locally, not pushed: the consolidated review
   (`docs/status/2026-12-29-consolidated-review.md`), normal heading weight everywhere, open help requests pointed out after
   30, 60 and 90 days, the script exception recorded and made smaller. Report: `docs/status/2026-12-29-second-round-report.md`.
   Next: the owner's artistic review and decisions. Nothing is accepted, and Phase 8 has not begun.
9. **20 decisions and the consistency audit (owner, 2026-12-30)**, built and tested locally, not pushed: master checklist 3.18.
10. **Feature freeze and final corrections (owner, 2026-12-30, evening)**, built and tested locally, not pushed: master
    checklist 3.19, report `docs/status/2026-12-30-final-corrections-report.md`. Next: the owner's review. Nothing is
    accepted, and Phase 8 has not begun.
11. **Final artistic approval (owner, 2027-01-01):** look and wording of V1 approved, Gauruh branding in the Author Studio
    built, one sixth push authorised for testing only: master checklist 3.20. Final technical acceptance waits for the
    GitHub results and Codex's review.
12. **Sixth push (`fa38313`, 2027-01-01) and sixth independent review (2027-01-02):** correction 8 and the findings R1 to R5 are
    corrected locally, not pushed: master checklist REVIEW-06 and REVIEW-07, report
    `docs/status/2027-01-02-sixth-review-final-report.md`. Next: the owner's permission for a seventh push, testing only.
13. **Seventh push (`81cfd35`, 2027-01-02, approved for testing only): every required check green** in Chromium, WebKit and Firefox; ordinary
    Firefox 162 red on purpose. Report: `docs/status/2027-01-02-seventh-push-final-report.md`. Next: Codex's review, then the
    owner's decision about Phase 7. Migrations 17 to 33 stay on hold.
14. **Codex's review after the seventh push (2027-01-02): one finding, S7-1,** in the script that reads the copies outside. Corrected locally,
    not pushed (REVIEW-08, ADR-053; report `docs/status/2027-01-02-s7-1-and-phase-7-report.md`). Design and wording stay approved. Next: the
    owner's permission for one push for testing, then the decision about Phase 7.
