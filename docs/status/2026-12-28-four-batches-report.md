# Four batches: design, privacy, moderation, support

**Date:** 2026-12-29 · **Branch:** `design/p7-author-studio` · **Status:** built and tested on the laptop; for the
owner's review. Not pushed, merged or deployed. No migration was applied and no real email was sent. Phase 7 is not
declared accepted.

## 1. What is done

### Batch 1: website design and consistency

| Requirement | Result |
|---|---|
| Returning header on every reader page | Done. Leaves on scrolling down, returns on scrolling up; still on short pages, with an open menu, a focused field and the phone keyboard. Fullscreen manga and PDF are unchanged |
| Footer | Unchanged; the compact footer is cancelled. Help & Support is open to guests; social links and Contact are for signed-in readers |
| Bright scarlet | #FF0018 for interactive elements, icon and label together. **Exception:** small text on the cream background uses #E00016, because #FF0018 does not reach the needed contrast of 4.5:1 there. Danger, warning, protected, disabled and status colours are unchanged |
| Typography | Every reader page was measured as it is really drawn; five stray texts were corrected. No new font download |
| "Reject all" | Done in both languages, as prominent as "Accept all"; refuses everything optional |

### Batch 2: privacy, terms, analytics, retention

| Requirement | Result |
|---|---|
| Reactions | Guests see totals on public works; signed-in readers see who reacted; protected works show nothing without access, also to direct requests. Earlier reactions stay unnamed. Policy and account wording corrected |
| Analytics | Country and phone, tablet or computer, as daily totals. No address is stored; nothing runs before a yes |
| Backups | Rules written: automatic 30 days, own encrypted copies 90 days, original works kept apart. Nothing real was deleted and no cleanup is switched on |
| Security records | 90 days, prepared, switched off |
| Help requests | 12 months from the day they were resolved, with pictures, prepared, switched off |
| Effective date | Both policies are drafts without a date. The date is set when the first version is published in the Studio |
| Policy changes | Notice in the account, line at the top for visitors, email, at least 14 days; an urgent reason can shorten it; small corrections tell nobody |
| Previous versions | Link on both policies; versions, dates, summaries, both languages; a published version cannot be changed |
| Updated Terms | The approved dialog, enforced by the database also for open sessions. Policies, help, data download, deletion and sign-out stay open. It is not a yes to analytics |
| Acceptance records | Account, version, time. Account → Privacy → history. Deleted with the account |
| Legal enquiries | Through Help & Support, also for guests; no private address is shown |

### Batch 3: moderation, restrictions, notifications

| Requirement | Result |
|---|---|
| Who decides | Only the owner. Reports and flags never restrict an account |
| Five levels | Warning; no comments for 24 hours or 7 days; suspended for 30 days or for good. Skip, reduce, end, reverse; they end by themselves; enforced in the database |
| Reports | Nine categories; a reason is required, words only for "Other"; the reporter is never named to the reported reader |
| Automatic flags | All five thresholds, one flag per incident |
| Temporary hiding | For serious reports, with the two approved sentences; replies stay. Against misuse: the reporting account is at least a day old, three a day, none after two dismissed ones, and a comment the owner restored is not hidden again |
| Removal | A comment goes with its replies and leaves nothing; a reply goes alone |
| Records after deletion | Level, category and dates for 90 days; no name, address or text |
| Appeals | One per decision; uphold, reduce, overturn, reopen |
| Studio → Moderation | Overview, reports, flags, restrictions, appeals, history, counts, urgent marks |
| Notifications | In the account, no bell; a scarlet dot on the picture and beside Notifications; read one or all; 90 days; open cases stay |
| Replies | At once on the site; by email after five minutes in one letter, without the reply's words; can be switched off in the account or from the email |
| Deleted replies | Notice and unsent email disappear; an old link says "This reply is no longer available." |

### Batch 4: Help & Support

| Requirement | Result |
|---|---|
| Sending | Confirmation on the page with a number (GAU-2026-00125). "We have sent you a confirmation by email" appears only when the provider accepted it |
| Tracking | Account → Support requests; five states; guests by a private link. The number alone opens nothing |
| Reopening | Within 14 days by writing back; afterwards it closes itself |
| Pictures | Three of 5 MB; JPEG, PNG, WebP, checked by content, drawn anew without camera or place data; private; deleted with the request |
| Studio → Support | New and urgent first, conversation, pictures, answer, state, priority, category, search by number, filters, resolve, reopen, counts |
| Categories and priorities | Ten in one list; the priority is suggested, the owner changes it, readers never see it. "Appeal a decision" leads signed-in readers to the decision itself, so there are no double cases |
| Limits | Five an hour for readers, three for guests, the same words within ten minutes count once, two more for safety and privacy. Many guests in one network are asked to confirm by email, not refused |
| Hiding | A reader can hide a finished request; nothing is deleted |
| Typed words | Kept after a failure, a lost connection or an ended session |

## 2. Local commits

On `design/p7-author-studio`, not pushed:

| Commit | Content |
|---|---|
| 980fbc3 | Batch 1: header, scarlet, typography, "Reject all" |
| 43b4736 | Migrations 21 to 26, prepared |
| e6435e4 | Batch 2: policies, Terms, analytics, email queue, regular job |
| 9271b25 | Batch 3: moderation, appeals, notifications, reply emails |
| 712743b | Batch 4: Help & Support |
| a92ad01 | Corrections from the final tests |
| (this one) | Report and project documents |

## 3. What changed

Reader pages: Help & Support, a request (reader and guest), Notifications, a decision with its appeal, Support requests,
Preferences (emails), Privacy, Terms history, policy versions, the Terms dialog, report form and placeholders in comments.
Studio: Moderation, a reader's page, Support, Policies, Analytics (countries and devices), Comments. Behind them: the
email queue and letters, the regular job, the picture route.

Documents: ADR-035 to 038 (`ARCHITECTURE.md`), `DATABASE.md`, `TESTING.md`, `docs/plans/four-batches-design.md`,
`docs/plans/policy-corrections.md`, `docs/security/migrations-21-26-review.md`, `docs/runbooks/regular-jobs.md`,
`backup-restore.md`, `gauruh-email-setup.md`, the master checklist (3.17), the Nepali wording list.

## 4. Migrations, in this order

17, 18, 19, 20 (prepared earlier), then 21 `reader_messages`, 22 `policies_terms`, 23 `analytics_audience`,
24 `moderation`, 25 `support`, 26 `retention`. **None of 17 to 26 is applied.** They were tested in an isolated local
database only. Going back: each file says how; before applying, a Backup with originals. Until they are applied the site works as
before and the new parts say that they are not available yet.

## 5. Security and privacy review

`docs/security/migrations-21-26-review.md`: nothing blocking. It is my own review of my own work; an independent one is
recommended before the migrations are applied. Rules hold in the database, not only on the page. The service-role key is
not used. Three things to know: comments refused by the database on a direct request are not counted for the "ten in a minute"
flag; someone suspended for good can register again, because the site keeps nothing that would recognise them; a suspended
reader can still change their name and picture.

## 6. Tests

Run on the laptop with made-up data, on the production build. "Signed-in" tests use a local copy of the database service.

| Suite | Passed | Failed | Skipped |
|---|---|---|---|
| Unit tests | 1,043 | 0 | 0 |
| Database tests (all migrations up to 26) | 1,425 | 0 | 0 |
| Signed-in, Chromium, complete run on a fresh database | 290 | 0 | 0 |
| Public, Chromium, computer and phone | 414 | 0 | 38 (made for the other screen size) |
| New journeys, Firefox (moderation, help, Terms, account pages, deletion) | 26 | 0 | 0 |
| New journeys, WebKit (the same) | 26 | 0 | 0 |
| Public, Firefox and WebKit | 353 | 23 | 76 |

After the last corrections (a92ad01) the touched signed-in files ran again in Chromium and passed. Two tests stopped in
some runs and passed when repeated: a load time (2.53 and 3.05 s once each, limit 2.5 s; two clean runs afterwards:
1.71 to 2.37 s on all pages) and the tidy-up of the Terms test (corrected).

The 23 of the last row:

- 16 in WebKit: the Tab key on Windows (known; those checks pass in CI).
- 3 in WebKit: the page's scripts started late (OI-S25). With more waiting time they pass.
- 3 in Firefox: the test browser crashes during accessibility scans (known, findings 7, 11 to 13). It happened on more pages
  this time: sign-in to the Studio, cookies, help, the branding pages. Chromium and WebKit scan the same pages clean. **Open, not
  passed.**
- 1 in Firefox: a real fault in the header, corrected; the test passes now.

The moderation journeys need more time in WebKit on this laptop (up to 7 minutes for one) than their limit allows; they were run with a longer
limit, with every check unchanged. In CI the ordinary limit applies: the first run there will show whether it is enough.
Coverage of the required code: 84.2% of lines (required: 80%).

## 7. Known and new problems

**Found by the final tests and corrected (a92ad01):**

1. **Safari and iPhone: the logo and the other links of the header did nothing part-way down a page.** On the list pages this was so
   since the header was first built; batch 1 would have brought it to every page. New test in all browsers (OI-S22).
2. The header could switch itself off after the browser's Back, or stay after Back to top and a long jump (OI-S23).
3. Help & Support: Send did nothing while a picture was still being prepared (OI-S24).
4. After a new policy version, Firefox could show the old one once more.

**Open:**

- Firefox findings 7, 11, 12 and 13, and the Tab key in WebKit on Windows: as before.
- OI-S25: WebKit on this laptop sometimes starts scripts late, up to 10 s. The version before the four batches does the same;
  Chromium and Firefox never do. To be looked at on a real iPhone.
- OI-S21: on a simple server without managed hosting, an old list or policy page can come back for up to an hour
  after a restart. Works are not affected. A condition for choosing the hosting.
- Before launch the hosting must not keep the questions part of three addresses in its logs (finding N6 in the security review).

## 8. Script sizes

Compressed scripts, both versions measured on 2026-12-29 with the same tool, production builds and the same local data:

| Page | Before (6e1b904) | Now | Change |
|---|---|---|---|
| A work | 161,763 B | 162,984 B | +1,221 B |
| Home, lists | 159,363 B | 159,613 B | +250 B |
| Search | 159,644 B | 159,902 B | +258 B |
| Style sheets, every page | 25,927 B | 27,198 B | +1,271 B |

**To decide:** work pages gained 1.2 KB: the longer report form, the replies' notices, the question about updated Terms and the header's
corrections. The approved exception (0.6 to 0.8 KB) was for the cookie choice only, and is already inside "Before". The limit test
measures up to 163,308 B on a work and 163,335 B on a chapter; the limit is 164,352 B, so about 1 KB is left. No limit was raised.

Largest picture or text on screen (LCP): 1.71 to 2.37 s in the last two clean runs, limit 2.5 s.

## 9 to 12. Pictures: before and after, sizes, languages, themes

In the evidence folder outside the repository, `P7-8 B four batches 2026-12-28 (fabricated data)`:

- `overview`: ten sheets for a quick look (phone, tablet, computer, Studio, emails, before and after);
- `pages`: 276 pictures: 27 screens, each on phone, tablet and computer, light and dark; reader pages also in English and Nepali;
- `emails`: the eight letters in both languages.

Earlier pictures of the same pages are in `P7-8 B policies and account screens 2026-12-28 (fabricated data)`.

## 13. Emails

Letters for: reply (one or several), decision, change or end of a decision, appeal answer, policy change, confirmation of a
help request, answer and state of a help request, and the notice to the owner. Each in English and Nepali, as HTML and as
plain text, with Gauruh's look. Tested with a local capture only. Missing for real sending: an email provider, a domain
for the sender, the four `CONTACT_*` settings (`docs/runbooks/gauruh-email-setup.md`). The two account emails (registration,
password) are unchanged and still go through Supabase.

## 14. Retention and the regular job

`docs/runbooks/regular-jobs.md`. One call a minute sends grouped emails, tells readers that a restriction has ended, and counts
what the retention periods would delete. **It deletes nothing until the owner switches it on.** Without a scheduler these
three things wait; everything else works, and restrictions still end on time.

## 15. What is needed from outside

Hosting, a scheduler, an email provider with a domain, two secret values (`SITE_SERVER_KEY`, `JOBS_SECRET`), the hosting's
country header for the statistics. The hosting may accept less than 16 MB in one request; pictures are made smaller in
the browser first.

## 16. Costs and storage

Nothing was bought. Possible later: a domain; an email plan (the free plan looked at allows 100 a day, so an announcement
to more than about 90 readers needs a larger one); a hosting plan with a job every minute. Pictures of requests use the
database project's file storage: at most 15 MB sent per message, much less after redrawing.

## 17. Wording for professional review

Every changed sentence, before and after, and eight questions: `docs/plans/policy-corrections.md`. The policies are **not
legally approved**, and nothing on the site says so.

## 18. Decisions for the owner

1. The look of the new screens and the changed policy sentences; the new Nepali wording (`docs/i18n/ne-ui-review.md`).
2. Applying migrations 17 to 26, after a Backup.
3. Help requests that were never resolved have no starting point for the 12 months. Proposal: close old ones by hand.
4. Decisions stay while the account exists. Proposal: keep it so.
5. Whether reply emails may be on by default everywhere (professional question 3).
6. Provider, domain, scheduler (Phase 8).
7. Deleting own encrypted backups older than 90 days is done by hand by the owner. Nothing was deleted.
8. Work pages gained 1.2 KB of script (section 8): accept it, or have it made smaller.
9. Bold headings in the approved pictures are drawn in the normal weight, following the typography rules. Say if you prefer bold.

## 19. Ready for GitHub?

Ready to be pushed after the owner's permission: types, lint, format, unit tests, coverage and the production build pass, and the CI
files know the new settings (made-up values). Before the push: a Backup less than 24 hours old and free artifact storage. To expect in CI:
the known Firefox failures, and possibly the time limit of the moderation tests in WebKit.

## 20. Phase 7 and Phase 8

Phase 7 waits for the owner's artistic review and acceptance. Phase 8 (hosting, provider, scheduler, migrations, live
checks, professional review) has not begun.

## Links for the review

The review site runs on `http://localhost:3000` with made-up works, readers and cases from a local database; the hosted project
is not touched. Links and test accounts are in the final message to the owner. The site is stopped and started again
as usual with `npm run dev`; it then shows the hosted development project, where the new parts say that they are not
available until the migrations are applied.
