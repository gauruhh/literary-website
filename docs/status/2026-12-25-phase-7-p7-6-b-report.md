# Phase 7 P7-6 B: returning readers and protected works

**Status (2026-12-25): built and tested locally; not pushed, not yet checked in CI, not for
acceptance yet.** The one approved push waits for the scheduled Backup of 2026-12-26 and a check of
storage headroom. Section 9 is completed after CI. Branch `design/p7-6-b-protected-access`, from
P7-6 A (eb62995).

No migration, dependency, raised limit, weakened check, merge or deployment. Migrations 17 and 18
stay unapplied; analytics stays inactive. Fabricated works, keys and addresses only.

## 1. What changed for readers

**Coming back after registering (AUTH-01)**

- The defect was reproduced first: from a public work and from a protected chapter, the
  confirmation email led to the account page.
- Now the reader arrives at the exact work or chapter. For a protected work without access, at its key
  form; once unlocked, that same chapter opens.
- It also works when the email is opened in another browser, and when the link is opened again. An
  expired or used link leads to sign-in, which keeps the destination.
- "Create an account" keeps the destination from the guest prompt, the protected page and the
  sign-in page.

**A mistyped email (AUTH-03)**

- After registering, the page shows the same answer as before, the address entered, a hint about the
  spam folder, and **Use a different email**.
- That returns to the form at once: name and email kept, password empty, cursor in the email.

**Protected works (PROT-01)**

- The public page, the key form and every answer use the approved Phase 7 design, on phone and
  desktop, in both themes and languages.
- The key can be shown and hidden. It starts hidden and is hidden again on sending.
- A wrong key empties the field and puts the cursor back in it. Too many attempts, paused, email not
  confirmed and failed each have their own calm message, without counts or times.
- While the key is checked the button says so, and a second press does not use another attempt.
- After unlocking, one line says that the key was accepted.
- **Ended access:** the approved sentence, for the signed-in reader it concerns only, never why. The
  account page's "(the key changed)" is now only "(Access ended)", because it gave the reason.

## 2. Limit to know: one kind of ended access cannot be recognised

| How access ended | What the reader sees |
|---|---|
| The key was changed or withdrawn, or the work was public for a time | The approved message |
| The administrator removed **that one reader's** access | The ordinary key form, without the message |

In the second case the database deletes the reader's record (migration 14), so nothing is left to
recognise them by. Changing this needs a small migration, which was not authorised. **The owner
keeps this for V1 (section 10).**

## 3. Security

**The return address**

- Hosted email links may lead to account pages only. So the reading page travels *inside* the account
  address and is checked again on arrival. No hosted setting changes.
- Only a work or a chapter is accepted, in Nepali or English, with nothing after it. So no key, email
  address, other page or other site can travel with it. Anything else is dropped.
- The older, wider rule for sign-in is now stricter too: it refuses `.` and `..` parts, plain or
  encoded.
- Tested as hostile: other hosts, `//host`, backslashes, encoded forms, `..`, scripts, queries,
  fragments, repeated parameters, look-alike hosts and over-long addresses.

**Unchanged and checked again**

- The database still decides all access; keys, grants and limits are untouched. The marks in an
  address (`chapter`, `welcome`, `unlocked`) only choose a line of text or the page to open.
- A chapter that does not exist gets the same answer as one that does.
- The answer after registering is identical for a new and an already used address. The entered email
  is shown from the reader's own form, not sent back by the server, and is not stored.
- The key is never in an address, in a page, in browser storage or in the audit log.
- Private pages keep `no-store`, `noindex` and the strict script policy; no style attributes.

**Leak checks, both languages** (visitor, and signed-in reader without access): home, Recently
published, listings, collections, search, the work's public page and chapters, the private addresses,
the account, the data export, the sitemap, the site's own background page requests, and the database's
public interface. None contained the protected text, a chapter title or the key.

## 4. Tests

| Check | Result |
|---|---|
| Unit tests | 821 pass (804 before; 17 new) |
| Types, lint, format | Pass |
| New browser tests (`protected-journeys.spec.ts`, 7 of 8) | Pass in Chromium, WebKit and Firefox, **locally against a stand-in** for the database and email |
| Accessibility scan of every state | No finding in Chromium, both languages |
| Sideways scrolling at 320, 390 and 1440 px | None |
| **Real local database, real emails, full CI** | **Not run yet: needs the push** |

- The eighth new test (setting up the catalogue through the dashboard) can only run in CI.
- In Firefox the new tests do not run the accessibility scan, because scanning crashes the test
  browser there (finding 7). The tests that show finding 7 still run and still fail.
- One existing test now names the Unlock button, because the form has a second button. What it
  checks is unchanged.
- Another expected the guest prompt's old "Create an account" address, which was the defect itself. It
  now expects the work's address in it.

## 5. Performance (compressed, measured on the same laptop before and after)

| Page | JavaScript before | After |
|---|---|---|
| Work | 163,792 B | 163,791 B |
| Chapter | 162,733 B | 162,732 B |
| Protected chapter, with access | 170,666 B | 170,665 B |
| Listing | 161,456 B | 161,456 B |
| Key form | 172,436 B | 172,904 B |
| Sign-in | 170,160 B | 171,079 B |
| Registration | 169,079 B | 171,355 B |
| Account | 169,968 B | 171,325 B |

Reading pages gain no script. The shared style sheet grows by 321 B on every page.

## 6. Visual evidence

`Phase 7 design evidence\P7-6 B\local (new build, fabricated data)`: 64 pictures, 16 states each in
English light phone, Nepali dark phone, Nepali light desktop and English dark desktop. The "SECRETTEXT"
and grey covers in them are fabricated.

## 7. Found, not changed

- **OI-S8 (new, older than this milestone):** without JavaScript the account pages, key form included,
  show nothing, because their content is put in place by a script. Public reading is not affected.
  Suggested for P7-7 A.
- **The header's language switch (OI-S9)** drops the return address on the sign-in and registration pages, as
  it did before. Correcting it there would add script to every page. After signing in, the
  reader's saved language applies anyway.
- A password reset still ends on the account page, as before (P7-7 A, AUTH-06).
- On phones, the plain look of the sign-in and registration forms is P7-7 A's subject.

## 8. Still open

Firefox findings 7, 11 and 12; OI-28, OI-S1, OI-S6, OI-S7, OI-S8; PDF-07 (blocking time) and PDF-11;
OI-S9; the Nepali wording of 13 new or changed strings (`docs/i18n/ne-ui-review.md`); physical phones and
screen readers; hosted registration, reset, protected reading and revocation; production email; every
release gate.

## 9. CI, after the push

Not done yet.

## 10. Owner's decisions after the local review (2026-12-25)

1. **One removed reader** (section 2): keeps the ordinary key form in V1. A documented limitation; no
   migration.
2. **Nepali wording approved** and in place: "तपाईंको अघिल्लो पहुँच समाप्त भएको छ। पढ्न जारी राख्न हालको पहुँच कुञ्जी
   प्रविष्ट गर्नुहोस्।" The other 13 strings stay on the wording-review list.
3. **Language switch:** recorded as OI-S9 and investigated (section 11); not built.
4. **OI-S8** goes into P7-7 A for investigation.
5. The scheduled push goes ahead only after a successful Backup and a storage check.

After the wording change, the affected checks were run again: 821 unit tests, types, lint and format
pass, and 7 of 7 new browser tests pass in each of Chromium, WebKit and Firefox (local stand-in).

## 11. Language switch: a way without added script (OI-S9, proposal only)

**Cause:** the header's language links lead to the same page without what follows the `?`.

| Option | Added script | Remarks |
|---|---|---|
| **A. The server reads the page the reader came from (recommended)** | None | When the sign-in or registration page has no return address, it looks at the previous page's address, which the browser already sends to this site. If that was the same page in the other language, its return address is checked by the existing rule and kept |
| B. A small helper on those two pages | Those two pages only | Depends on the shared header's structure |
| C. Change the shared language switch | Every page | Not acceptable |

Checked locally: Chromium, WebKit and Firefox all send the previous address in full when the
language link is pressed. A browser that hides it would behave as today. Option A needs the same
hostile-address tests.

**Owner, 2026-12-25:** approved for investigation in P7-7 A, together with OI-S8; not built in P7-6 B.
Conditions: no added script on public pages; the previous page's address (the `Referer` header) is
optional and untrusted; strict destination checks stay; without a valid one, a safe fallback (the
account page, as today).
