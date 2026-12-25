# Phase 7 completion: live progress

**Authority:** the owner's authorisation of 2026-12-26 (`phase-7-plan.md`, section 9b). **To resume:** read this
file, then `git log` on the current branch. Update it at every commit that finishes a step.

## Branches

| Branch | Holds | Base | PR |
|---|---|---|---|
| `design/p7-reader-completion` | Six earlier local commits, P7-6 C, P7-7 A, P7-7 B, reader checkpoint | `design/p7-6-b-protected-access` (ff425df) | see Tests |

## Batches

| Batch | State | Commits |
|---|---|---|
| P7-6 C system screens | Built, checked locally; CI next | with P7-7 B |
| P7-7 A authentication | Built, checked locally; CI next | with P7-7 B |
| P7-7 B reader account | Built, checked locally; CI next | "feat(reader): system screens, …" |
| Reader checkpoint | CI, then pictures and the checklist | |
| P7-7 C dashboard | Next | |
| P7-7 D works management | | |
| P7-7 E editor | | |
| P7-7 F remaining Studio | | |
| P7-8 A complete review | | |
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

## Defects found and corrected on the way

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
- CI: not yet run for this branch.

## Open defects and limits

- Firefox findings 7, 11, 12, 13: open. The corrected diagnostics (1808a36) and OI-S10 (586bc32) need CI. The steps
  of finding 7's diagnostic now use the preferences page, where the language is chosen since P7-7 B.
- Without JavaScript a refused form is refused correctly but its sentence is not shown (Next.js does not give the
  answer back to the page; the same before this work). A missing page is blank without JavaScript (also Next.js).
- `/account/...` answers status 200 when it sends a visitor to sign in (the redirect happens in the page), as before.
- The original smiley artwork is not in the project; the placeholder ring stays (D2).

## Next steps

1. Push, draft PR, CI; correct genuine failures.
2. P7-7 C on a branch of its own.
