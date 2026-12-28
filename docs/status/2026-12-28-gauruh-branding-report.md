# Gauruh branding (P7-8 B): report for the owner's review

**2026-12-28. Built and tested on the laptop; not pushed, merged or deployed.** Code ff50e29, on top of the pushed
388693a. Checklist BRAND-01, ADR-032, DESIGN.md 5b. Artistic acceptance is the owner's and is not given.

No migration was applied, no email sent, no hosted setting, account, work or Studio screen changed, nothing bought.

## 1. Every requirement of the instructions

| # | Requirement | State |
|---|---|---|
| 1 | Home: Gauruh, the italic tagline beneath, same layout, no byline | Done. The introduction stands where it stood |
| 2 | Smiley in the header 48 / 36 px, sign-in and registration 56 px, the supplied favicon | Done. The originals are byte-identical to the supplied files; nothing redrawn or recoloured |
| 3 | Browser tabs | Done, both languages. A protected work's chapter names never appear |
| 4 | Footer: signature, cream circle in the dark theme, Explore, Information, copyright | Done. The year follows the calendar by itself |
| 5 | Facebook, X, WhatsApp Channel, Instagram | Done. Since later the same day for signed-in readers only: `2026-12-28-members-only-report.md` |
| 6 | About: signature, name, one sentence | Done. The Nepali sentence is a proposal. The social icons close the page |
| 7 | Contact, private delivery | Built and tested with a local mail capture; since later the same day for signed-in readers only. **Switched off until delivery is set up** (section 5) |
| 8 | Search title and description | Done, in the sharing title, description and structured data. The HTML title stays the short "Gauruh": a page has only one, and a search engine chooses what it shows |
| 9 | Sharing cards 1200 × 630 | Done: home (both languages), text only, with artwork (never cut or stretched), long and Nepali titles |
| 10 | Registration and password emails | Done, both languages, with a plain link under the button. **The hosted project still sends the old ones** until the owner pastes them in |
| 11 | Loading, missing page, error, offline | Done. When the browser itself has no connection before a page opens, it shows its own screen; a site cannot change that |

Privacy policy and Terms of use exist as pages that say honestly that their text is not published yet.

## 2. Registration and password recovery

Unchanged: no edit to the sign-in, registration, recovery, confirmation or permission code, or to Supabase settings.
Around it changed only the tab titles and the smiley above two forms. In the two emails the link, its one-time token
and its return address are exactly as before; only the design around them is new.

Run on the final design in Chromium, WebKit and Firefox against a stand-in for Supabase: registration, confirmation, a
corrected address, sign-in, the key of a protected work, ended access, and forgotten password through the link in the
new email. **Not yet run with the new emails:** the real Supabase in CI (needs a push) and the hosted project.

## 3. Test results

| Check | Result |
|---|---|
| Types, lint, formatting | Clean |
| Unit tests | 908 of 908 |
| Production build and its guards | Pass; the test preview is absent from a normal build |
| Public site, four browser setups (3634225) | 613 passed, 123 skipped, **16 failed**: all WebKit on Windows, see below |
| Public site again on the final code, Chromium computer and phone | 334 passed, 43 skipped, 1 failed: too few frames drawn on the busy laptop; 20 of 20 when repeated |
| Signed-in tests (account, protected works, reactions and comments, covers) | 41 of 41 in each of Chromium, WebKit, Firefox |
| Contact form | Accepted, refused, lost answer and retry (delivered once), offline, missing fields, hidden field, hourly limit, without JavaScript, keyboard and labels |
| Pictures of 11 pages in 2 languages, 2 themes, 3 sizes | 132, no sideways scrolling |
| Work page before and after, pixel by pixel | Only the logo differs |
| Script per page | Work 161,006 B, chapter 159,951 B, home 158,759 B (limit 164,352 B) |

**The 16 WebKit failures** press Tab and expect a link. WebKit on Windows skips links: it does so on a bare test page
with one link and one button too. The same tests pass in CI's WebKit. Nothing was changed or skipped for this.

**Earlier CI (388693a, before the branding):** public, unit and database checks passed. The sign-in job failed for two
faults in the tests (corrected here, each run locally in three browsers; the reader-colour one in a shortened copy) and
for Firefox findings 7, 12 and 13. The design review never started (network on the runner). CI has not seen the branding.

**On this laptop, late in the session,** WebKit became very slow to start pages, on the old build as much as on the new
one, with little memory free. The last WebKit runs were given longer waits.

## 4. Found and corrected while testing

1. **Italic.** On a slow first visit the name, the tagline and every emphasis in the works stood upright, because the
   substitute font had no italic. It has one now.
2. **Home** had moved down by about 40 px. It is back.
3. **Like pressed twice quickly** could give the reaction again instead of taking it back (older than the branding; OI-S20).
4. **Every page downloaded a 30 KB logo** it did not show. Only the header's logo is fetched early now.
5. **A list that cannot be loaded** now uses the approved error design, with Try again.
6. Test faults: the header keyboard test's starting point, the theme test's timing, two waits.

## 5. What contact delivery still needs

1. An account at an email provider. The code speaks Resend's format; its free plan allowed 100 emails a day on
   2026-12-28. Opened with the approved contact address, it can send a private first test **without a domain**.
2. A key that may only send.
3. For the public site, a domain with the provider's DNS records, and a sender at that domain. A gmail.com address
   can receive, not send.
4. Four private settings in the hosting platform: `CONTACT_API_URL`, `CONTACT_API_KEY`, `CONTACT_FROM`, `CONTACT_TO`
   (the approved address; never in code or documents), then a new build and one test message in each language.

Steps: `docs/runbooks/gauruh-email-setup.md`. No code is missing.

## 6. Differences from the nine pictures

Intended:

- **Letters:** the site's own Gelasio instead of the pictures' substitute font; lines on the cards are up to 16 px wider.
- **Footer links** keep the site's sans-serif type and a 44 px touch height, so the phone footer is about 70 px taller,
  and Back to top stays. The outlined badge of the older desktop picture is replaced, as the instructions say.
- **Buttons** on the system screens keep the site's size and weight; the pictures' are wider and bold. A quiet link
  stands under them: Search the site, or Home page.
- **Emails** have the address in full below the button, for mail programs that block buttons.
- A failed list keeps its page's own title above the error design.

Nothing unintended is known.

## 7. Remaining defects and limits

- Firefox findings 7, 11, 12 and 13: open, never skipped. New evidence in `docs/security/phase-5-review.md`.
- OI-S19: after a reaction the tab can lose its title for 0.3 s (about 1 in 100; older than the branding).
- The contact form's hourly limit lives in the server's memory; the hosting platform's own limit is Phase 8.
- The year in the two emails is fixed text: renew it each January (one command).
- Not checked: real phones, real mail programs, listening with a screen reader, sharing services, the hosted project.

## 8. Phase 7

P7-0 to P7-8 A are complete. **P7-8 B, the owner's artistic review, is the only part left**; the branding and the
colour feedback wait in it. After approval: one push, CI, corrections if needed, then the merge of the draft PR.

## 9. Decisions for the owner

1. Facebook: make the page visible to visitors who are not signed in to Facebook, or keep it as it is.
2. The texts of the Privacy policy and the Terms of use.
3. The contact provider, and the site's domain.
4. Pasting the two emails into Supabase, with the sender name Gauruh.
5. The Nepali wordings proposed by Claude: the About sentence first, then the contact page, search description, system
   screens, legal notices and emails (`docs/i18n/ne-ui-review.md`).
6. The Author Studio still says "Untitled" in its tabs: keep or change.
7. A look on a real phone.
8. Approval to push (needs a Backup less than 24 hours old), with a new design review.
9. Still open from before: migrations 17 to 20 and the lock for pictures inside texts (OI-S13), cover shape 4:3 or
   16:10, the merge of PR #23, the Firefox findings.
