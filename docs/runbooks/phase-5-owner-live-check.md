# Runbook: Phase 5 owner live check on the dev project (C1, C7, OI-40)

One session covering the three hosted checks that need your own sessions. Fabricated,
labelled placeholder content only; no real literature, no real key you use elsewhere. About
40–50 minutes. Nothing here changes an existing work, revision or account; everything is
created for the check and cleaned up at the end.

| Part | Covers | Why CI is not enough |
|---|---|---|
| A | **C1:** registration, email confirmation, password reset | The hosted email settings, templates and URLs with the built-in email service |
| B | **OI-40:** a published placeholder work's cover and PDF reach visitors, then disappear when unpublished | Hosted Storage and its CDN in front of the media route |
| C | **C7:** protect the work, lock out visitors, unlock as the test reader, key change ends access | The protected path has never run on the hosted project; no work there is protected yet |
| D | Clean-up: make public, unpublish, Trash; delete the test reader account | Leaves nothing protected or personal behind |

**Rules for the session:**
- Claude never signs in, never creates or reads accounts, and never writes to the hosted
  project. Claude's checks are read-only (Supabase MCP) and plain visitor requests to your local
  app.
- **Never send Claude a password or the access key.** The key is a made-up test value; type it
  only into the site.
- Do not change code during the session. Restart `npm run dev` once at the start (OI-31).
- If a step differs from "Expected", stop and send Claude the step number and the message
  shown.

## 0. Before the session (Claude, then you)

1. **Claude** confirms read-only that the dev project is as recorded:
   - migrations up to 14;
   - no protected work;
   - the counts;
   - the advisors.

   Claude then generates the two placeholder files into a folder it names:
   - `placeholder-cover.png` (line art);
   - `placeholder-document.pdf` (3 pages of labelled placeholder text).

   Claude reports their sizes and SHA-256 values.
2. **You:** on `develop`, up to date (`git switch develop`, `git pull`), then `npm run dev`.
   Close other heavy programs; the laptop has little free memory.
3. **You:** the Authentication settings of `docs/runbooks/phase-5-c1-live-check.md` section 1:
   - email confirmation;
   - the password rule;
   - Site URL `http://localhost:3000`;
   - the two account redirect URLs;
   - the two bilingual templates.

   Skip any that are already set.
4. **You:** choose a new test email address of your own, never used here. Use a fresh private
   browser window for the reader throughout, and your normal window for the admin.

## Part A: reader registration (C1)

| # | You | Expected |
|---|---|---|
| A1 | Private window: `http://localhost:3000/en/account/sign-up`; display name `Placeholder Reader`, your test address, a password meeting the rule | "Check your email…" |
| A2 | Open the email (bilingual subject and text); select **Confirm** | Account page: "Your email address is confirmed", your address and display name |
| A3 | **Sign out**; open `http://localhost:3000/ne/account/forgot-password`; enter the test address | The Nepali "check your email" message |
| A4 | Open the reset email's link; enter a new password twice | Account page: "Your password has been changed" |

The built-in email service sends only a few emails an hour. If one does not arrive, check spam,
then wait rather than retrying. **Tell Claude "A done".**

Then **Claude** checks read-only:
- exactly one new profile, with no administrator role and a confirmed email;
- nothing else changed.

## Part B: media publication (OI-40)

| # | You (admin window, signed in with your authenticator) | Expected |
|---|---|---|
| B1 | **Works → New work**: English, title `Placeholder live check (fabricated)`, address `placeholder-live-check`. Type `Placeholder line for the live check (fabricated).` **Save** | Saved |
| B2 | On the work's page, **Description (optional)**: `Placeholder description for the live check (fabricated).` **Save description** | "Description saved to the draft. Readers see it after the next Publish." |
| B3 | **Media**, Belongs to this work: upload both placeholder files; **Use as cover** on the PNG, **Use as the PDF** on the PDF | Both saved, attached |
| B4 | **Preview and publish**, then **Publish** | Published |

**Tell Claude "B done".** **Claude** then checks:
- **as a visitor (plain requests):** the work page shows the placeholder line; the cover and PDF
  load through `/media/<id>` with the expected headers; the catalogue lists the work;
- **directly against hosted Storage:** originals are refused;
- **read-only database:** the work, its media rows and checksums equal the generated files, and
  the audit entries belong to this work only.

## Part C: protected work (C7)

Choose a **made-up test key**: at least 12 characters, e.g. three random words and a number.
Never one you use anywhere else. Do not send it to Claude.

| # | Who | Step | Expected |
|---|---|---|---|
| C1 | You (admin) | On the work's page, **Access → Make this work protected**: type the key twice (the counters show characters and bytes); tick the acknowledgement; **Make protected** | "The work is protected…"; the panel says Protected, a key is set, 0 readers |
| C2 | Claude | Visitor checks | The work page shows only the title, cover, description and the lock notice. The placeholder line is absent. The PDF is refused (`/media/<pdf id>` not served, no-store). The Data API returns no row for the work. The catalogue entry has no opening lines. The sitemap and JSON-LD carry only catalogue fields. Read-only: one key row (Claude sees only that a bcrypt hash exists, never its value); audit `work.access_level_changed` and `access_key_set` without the key |
| C3 | You (reader window, signed in as the test reader) | Open `http://localhost:3000/en/works/placeholder-live-check`; select **Read with a key** | The key page under your account; the text is not shown |
| C4 | You (reader) | Enter a wrong key | "That key did not work."; still locked |
| C5 | You (reader) | Enter the right key | The work opens: placeholder line, cover and PDF readable |
| C6 | You (reader) | Open the account page | "Protected works you can read" lists the work |
| C7 | You (reader) | **A second browser** (another installed browser, not private mode): sign in as the test reader and open the work's reading page | Readable without the key (the grant belongs to the account, not the device) |
| C8 | Claude | Read-only | One grant for the reader, current; one wrong attempt counted; no alert; no key anywhere in the audit |
| C9 | You (admin) | **Change the key** to a second made-up key | "The key was changed…" |
| C10 | You (reader) | Reload the reading page | Locked again; the key page is shown |
| C11 | Claude | Read-only | The grant is no longer current; audit `access_key_set` (new version) without the key |

Optional (2 minutes): as admin, **Pause new unlocks**. As the reader, try the second key: you
get "Unlocking is paused for this work. Please try again later." Then **Allow new unlocks** again.

## Part D: clean-up

| # | Who | Step | Expected |
|---|---|---|---|
| D1 | You (admin) | **Make public** | "The work is public…"; all grants ended |
| D2 | You (admin) | **Unpublish** | Unpublished |
| D3 | Claude | **OI-40 revocation, at once:** visitor requests | The work page 404; the cover and PDF refused through the route (plain, with the earlier ETag, with a Range header); direct hosted Storage refused, including the CDN (no stale copy served) |
| D4 | You (admin) | Move the work to **Trash** (not permanent deletion) | In Trash |
| D5 | You (reader) | Account page → **Delete account**: the password and the confirmation | Signed out; signing in fails |
| D6 | Claude | Read-only | No profile, settings, grant, limiter event or avatar left for the reader. Totals of existing works, chapters, revisions and media unchanged; all new rows and audit entries belong to the placeholder work. Advisors unchanged |

## Afterwards

- **Claude records the results** here and in ROADMAP:
  - C1 hosted acceptance;
  - OI-40;
  - the hosted C7 positive path.

  A failed step stays open with its evidence; nothing is marked passed without its check.
- **Not covered here (still separate gates):**
  - released-Firefox manual check (finding 7): it can be done in the same session if Firefox is
    installed. Sign in as the test reader **before D5**, change language and theme together in
    Preferences, and complete the journeys;
  - production email;
  - Turnstile;
  - screen readers;
  - Option B.
