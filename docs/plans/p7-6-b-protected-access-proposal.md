# P7-6 B: returning readers and protected works (proposal)

**Status (2026-12-25): authorised by the owner; decisions in plan section 9b, result in `docs/status/2026-12-25-phase-7-p7-6-b-report.md`.** Requirements: checklist 3.12 and 3.13
(AUTH-01, AUTH-03, PROT-01, PROT-02). Everything in PROT-00 and AUTH-00 stays as accepted: the
security policy, grants, rate limits, private responses and the generic answers. No migration, no
dependency and no script on text pages is expected. Findings below are read in the code; each is
reproduced in a test before it is corrected.

## 1. Sequence

One milestone, one push, one review. Each step has its targeted tests before the next begins.

| Step | What | Why in this order |
|---|---|---|
| 1 | AUTH-01: the reading destination survives registration | Confirmed defect; approved as first |
| 2 | AUTH-03: "Use a different email" after registering | Same form and same answer page |
| 3 | PROT-01: every access state, with show/hide on the key | Needs the journeys of 1 and 2 to reach some states |
| 4 | PROT-02 and CHAPTER-09: no-leak checks run again, whole journey in both languages | Proves steps 1 to 3 weakened nothing |

## 2. AUTH-01: the destination survives registration

**Where it is lost today:** the sign-up page ignores the address it is given; every confirmation leads
to the account page; the guest prompt's "Create account" and the sign-in page's "Create an account"
pass no address.

**Proposed:**

1. The guest prompt and the sign-in page pass the address on, as the protected page already does; the
   sign-up page reads it through the existing `nextPathSchema`, the only gate. The link from sign-up
   to sign-in keeps it too.
2. The form sends it with the registration. **The email link still leads to the account address and
   carries the destination inside it** (`/en/account?welcome=1&next=…`). Reason: the hosted project
   allows email links to account pages only (`docs/runbooks/phase-5-c1-live-check.md`, 1b). A work's own
   address would be refused there, though it would pass in CI. This way no hosted setting changes.
3. `/auth/confirm` checks the inner address again with the same rule and opens it. Without one, or
   with a bad one: the account page, as today.
4. An invalid or expired link leads to sign-in with its notice, and keeps a valid destination.
5. After confirming, the reader arrives signed in on the work; for a protected work, at the key form.
   A short line there says the email is confirmed (existing "welcome" wording where it fits).

**Never in an address:** token (beyond the one-time link that exists today), password, key, email or
protected text. A protected work's address holds only its public slug.

**Tests:** from a public work, a protected work and a protected chapter; Nepali and English; the email
opened in another browser; expired and used links; hostile destinations (`//site`, another
host, backslash, encoded forms); an address already registered gets the same answer.

## 3. AUTH-03: "Use a different email"

After registering, the page shows the entered email, the same generic answer as today, a hint to look
in spam, and **Use a different email**. That returns to the form without loading the page again: name and
email kept, password empty, focus on the email. Nothing is stored or put in an address; rate limits
and the generic answer are unchanged; unverified accounts are not deleted.

Without JavaScript the answer page offers a plain link back to the empty form. Resending the email
stays with P7-7 A (AUTH-04).

## 4. PROT-01: the access states

| State | Today | Proposed |
|---|---|---|
| Visitor on a protected work | Notice, two actions | The accepted Phase 7 style; same information |
| Signed in, locked | Key form | Title, form, help and one clear action on a phone's first screen |
| Key entry | Hidden, no way to see it | **Show / hide**, off by default, hidden again on sending |
| Wrong key | One message, field emptied | Same message; focus returns to the field |
| Too many attempts, paused, failed | One line each | A distinct, calm notice for each; no count or time that helps guessing |
| Email not confirmed | One line | The line, and where to look for the email |
| Unlocked, returning | Opens the work | Unchanged |
| Access revoked, key changed | The key form, no explanation | **Question 1** |
| Protected chapters, manga, PDFs | Works; touch swipe corrected in P7-6 A | Checked in every reader layout, with the new touch tests |
| Comments and reactions | For readers with access | Unchanged; checked |

Each state is captured in both languages and both themes, on phone and desktop, and scanned.
On these pages sizes and touch rules come from the style sheet, never from style attributes
(P7-6 A, fault A).

## 5. Limits and checks

- JavaScript: account pages only, measured before and after. Work and chapter pages must not grow.
- Required: full CI, Admin auth in three browsers, design review. New Nepali strings go on the
  wording-review list.
- Stays open: hosted registration, reset and protected reading (Phase 8 B), phone email links on hosted
  HTTPS (AUTH-07), production email.
- Risk: the confirmation route is security code. The change is small, keeps one gate, and ships with
  the hostile-address tests.

## 6. Questions for the owner

1. **When access has ended** (revoked, or the key changed), should the key form say so?
   Recommended: yes, one neutral line for both: "Your earlier access has ended. Enter the current key to
   read again." It tells only that reader about their own access.
2. **After confirming the email**, open the work at once? Recommended: yes, that is AUTH-01's purpose.
