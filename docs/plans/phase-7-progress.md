# Phase 7 completion: live progress

**Authority:** the owner's authorisation of 2026-12-26 (`phase-7-plan.md`, section 9b). **To resume:** read this
file, then `git log` on the current branch. Update it at every commit that finishes a step.

## Branches

| Branch | Holds | Base | PR |
|---|---|---|---|
| `design/p7-reader-completion` | Six earlier local commits, P7-6 C, P7-7 A, P7-7 B, reader checkpoint | `design/p7-6-b-protected-access` (ff425df) | #22 (draft) |
| `design/p7-author-studio` | P7-7 C to F, and the two corrections PR #22's CI asked for | `design/p7-reader-completion` | see Tests |

## Batches

| Batch | State | Commits |
|---|---|---|
| P7-6 C system screens | Built; CI of PR #22 read, corrections on the Studio branch | with P7-7 B |
| P7-7 A authentication | Built; CI of PR #22 read, corrections on the Studio branch | with P7-7 B |
| P7-7 B reader account | Built; CI of PR #22 read, corrections on the Studio branch | 4aa8eb2, 88aeed4, 2d30b4e, b25172e |
| Reader checkpoint | After green CI: pictures and the checklist | |
| P7-7 C dashboard | Built, checked locally; CI next | 82b0509 |
| P7-7 D works management | Built, checked locally; CI next | 82b0509 |
| P7-7 E editor | Built, checked locally; CI next | 8cb1ef9 |
| P7-7 F remaining Studio | Built, checked locally; CI next | f5c8e53, d20ee06, 7e54424 |
| P7-8 A complete review | Next | |
| P7-8 B preparation | | |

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

## Defects found and corrected on the way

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

## Open defects and limits

- Firefox findings 7, 11, 12, 13: open. The corrected diagnostics (1808a36) and OI-S10 (586bc32) need CI. The steps
  of finding 7's diagnostic now use the preferences page, where the language is chosen since P7-7 B.
- Without JavaScript a refused form is refused correctly but its sentence is not shown (Next.js does not give the
  answer back to the page; the same before this work). A missing page is blank without JavaScript (also Next.js).
- The database itself does not refuse to delete a picture that stands inside a text; the application checks it before
  every deletion. A small migration would add the second lock (owner's decision, not prepared).
- The original smiley artwork is not in the project; the placeholder ring stays (D2).

## Next steps

1. Push the Studio branch, draft PR, CI; correct genuine failures. Then bring the reader corrections to PR #22.
2. Reader checkpoint: pictures and the checklist.
3. P7-8 A, then prepare P7-8 B.
