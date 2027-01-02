# Policies, consent, help, registration, notices and deletion (P7-8 B)

Date: 2026-12-28 · Built and tested on the laptop. Not pushed, merged or deployed. No migration, no real email, no real
account or work touched. For the owner's review. Decision record: ADR-034.

## 1. What was built

| # | Design | Status | What it does |
|---|---|---|---|
| 1 | Cookie banner | Working | Two equal answers. Nothing optional runs before one is given, and none after "Essential only" |
| 2 | Cookie preferences | Working | Dialog on computers, sheet on phones, from the banner and the footer. The switch is shown on as a proposal; only "Accept analytics and save" counts as yes. Kept 12 months |
| 3 | Privacy policy | Working, marked as a draft | Your text, word for word, in both languages, with a contents list and a summary |
| 4 | Terms of use | Working, marked as a draft | The same |
| 5 | Help & Support | Working; **sending is not set up** | Open to everyone: account, privacy, copyright, safety. Until the email settings exist the form says that it cannot send |
| 6 | Registration | Working | The new layout, the box "at least 13", links to both policies |
| 7 | Account notices | **Pictures of a future function** | Warning, 7-day comment pause, 30-day restriction, suspension. Only in the test preview, with made-up examples. **Nothing on the site can restrict an account yet** |
| 8 | Account deletion | Working | Its own page: what goes, what stays, a copy to take along, the password |

The ten decisions: 1, 2, 5, 7 and 9 work in the site. 3 and 4 are in the Terms, which says that no text can prevent copying.
6 is kept by the existing analytics, now behind the choice. 8 is a text and four pictures (row 7). 10 is partly true: section 6.

## 2. What was already there and was kept

Password check, data export, the database's deletion function and the sign-out afterwards · registration, confirmation and
the way back to the work · comments, reactions, reports and moderation · Contact and the four social icons for signed-in
readers only · analytics as built in Phase 6, now asked for first · the Author Studio, unchanged.

## 3. Test results

| Test (on the laptop) | Passed | Skipped | Failed |
|---|---|---|---|
| Unit tests | 961 | 0 | 0 |
| All public pages, Chromium, computer and phone | 392 | 38 | 0 |
| All public pages, Firefox | 178 | 36 | 1 |
| All public pages, WebKit (Safari's engine), phone | 160 | 36 | 19 |
| Signed-in readers, Chromium | 55 | 0 | 0 |
| Signed-in readers, Firefox | 53 | 2 | 0 |
| Signed-in readers, WebKit | 53 | 2 | 0 |

Types, lint, formatting, the normal build and its guards are clean.

- **Firefox, 1 failure, open:** the test browser crashes during the page scan of the help pages. In earlier runs it also
  crashed on the policy, registration and banner scans. The same scans crash about as often on the version before this
  work (5 of 20 there, 5 of 20 now), so it belongs to the known findings 7 and 12.
- **WebKit, 19 failures.** 16 are the known Tab-key failures of WebKit on Windows. One hit the site's own limit of 30 help
  requests an hour, used up by earlier runs; it passes on a fresh server. Two (a help page slow to become ready, a theme
  change measured with too few frames) then passed 4 of 4 times each.
- **Signed-in tests** ran against a stand-in for Supabase with made-up readers. The table shows the last result of each
  test. Before that, three failed in Chromium: two did not expect the new banner, one was a gap in the stand-in. One
  failed in Firefox because the test pressed a link while the browser's own reminder was open; reordered, it passed 6 of 6.
- **The signed-in tests now begin with the cookie question answered** ("Essential only"). Until it is answered, the banner
  lies over the lower edge of the page and may cover part of a link there. The banner has its own tests.
- None of this has run in GitHub's CI.

## 4. Faults found and corrected on the way

1. **Analytics counted without asking.** Before this work a visit was counted unless the browser asked not to be tracked.
   Now the page and the server each require the yes. (It never ran on a public site.)
2. The question disappeared when a visitor changed the language before answering.
3. The way back after saving a choice could have led to another site through an address with two slashes.
4. With very large text the banner was wider than a small phone.
5. The test preview could no longer be built since the members-only change.
6. An unknown help address answered as if the page existed. It is a proper "not found" now.

## 5. Differences from the pictures

- The policy pages have your introduction paragraph and the line "Effective date pending"; the pictures leave them out.
- Registration keeps the password rules and the hint under the name.
- The deletion page also says that reports go and that other readers' replies stay, because both are true.
- The safety form has one more sentence: it is not an emergency service.
- The suspension notice does not appear at sign-in, because no suspension exists.

## 6. Promises checked against the site

| Promise in the policy | What the site does | Needed |
|---|---|---|
| Optional analytics only after a yes | True, checked in the browser and on the server | — |
| Visits grouped by country and device type | Neither is collected | Take it out, or a small migration later |
| Fully anonymous statistics, no end date | Daily totals, deleted after 25 months. During a day a scrambled visitor code exists; its key is deleted after 2 days | Better than promised; say 25 months |
| Backups up to 30 days | Database copies 30 days, picture copies 15. **Your own monthly copies on the laptop have no end** | Delete copies older than 30 days, or change the sentence |
| Security logs 90 days | Not set anywhere; no hosting provider yet | Phase 8 |
| Messages 12 months after resolution | Nothing does this for you | A yearly look through the inbox, or automatic deletion there |
| Deletion removes contributions | True. Also removed: other readers' reports about those comments. A technical record of actions stays, with an account number that leads to nobody | See question 3 |
| Reactions show totals only | True today. But **the account page says that signed-in readers see the name**, as prepared in migration 20 | See question 2 |
| Language, theme and sign-in are remembered | Also kept in the browser, not named in the policy: reading place, manga settings, unfinished comments | One more sentence |
| Gmail, Supabase and others | Named. Hosting and email provider are not chosen yet | Before launch |

- After a deletion, another device that was signed in can keep an empty account page for up to an hour. It shows nothing of
  the account and can do nothing.
- The age box is checked by the site. Someone who writes directly to the sign-in service could go round it.

**These texts are not legal advice and nobody has checked them legally.** Before launch a person who knows the law should
read both languages, above all the age limit in other countries, the switch that is shown on, and the privacy rights.

## 7. Not tested

- A real phone, and a screen reader.
- The deletion and the counting against the real local database: that runs only in GitHub, after a push you approve.
- Real delivery of a help request: the sending service is not set up.

## 8. For the owner

1. **Reading pages got a little heavier** (588 to 757 bytes: a work 161,006 → 161,763 B, a chapter 159,951 → 160,539 B; the limit is 164,352 B), for the choice about analytics. Your rule is that reading pages gain no
   script. The limit is kept. Do you accept this exception?
2. **Reactions:** totals only, as in the policy, or names for signed-in readers, as prepared? The page that is wrong gets
   corrected with your answer.
3. **Reports about a deleted reader's comments** disappear with them. Is that right, or should a finished case be kept?
4. **Suspensions:** build them before launch (one migration and a small form in the Studio), or launch without and change
   the Terms? Proposal: `docs/plans/account-decisions-proposal.md`.
5. **The policies:** the corrections of section 6, the effective date, and who checks them.
6. **Nepali wording** of the new screens, in `docs/i18n/ne-ui-review.md`.

Seen on the way, older than this work: when only the text is set to twice its size, the header is wider than the window;
an unknown address under the account answers with status 200.

## 9. Where to look

Review site on the laptop (`http://localhost:3000`; `/ne/` instead of `/en/` for Nepali):

- `/en` in a private window: the banner, then *Manage preferences*; later *Cookie preferences* in the footer
- `/en/privacy` · `/en/terms` · `/en/help` · `/en/help/account` · `/en/account/sign-up`
- `/en/account/notice-specimen/warning`, `/comments`, `/restricted`, `/suspended` (test preview)
- signed in as a reader: `/en/account/privacy`, then *Delete my account…*. **Deleting there is real**: use a test account.

Pictures: folder `Phase 7 design evidence`, *P7-8 B policies and account screens 2026-12-28 (fabricated data)*, with
*1 before* and *2 after* (computer and phone, both languages, both themes).
