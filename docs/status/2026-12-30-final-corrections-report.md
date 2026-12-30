# Final corrections and feature freeze: report

30 December 2026, for the owner's review. Everything is in local commits on `design/p7-author-studio`. **Nothing was
pushed, merged, deployed, applied to a hosted database, sent, bought or deleted. This is no legal approval. Phase 7 is
not accepted and Phase 8 has not begun.**

**The most important limit:** the laptop ran out of memory during the large browser test (307 tests), and the system stopped it after 20. I did not start it again. The changed functions were tested one by one instead. The complete run is still missing; it can happen on GitHub when you allow the push.

The review page with pictures, the full policies and all changed words is in the owner's evidence folder, outside this
public project: *P7-8 B final corrections 2026-12-30 (fabricated data)*, `review.html` (one file, 107 pictures).

## 1. The one list of what is open

### A. Defects and missing proof

| What | Why it is open | What I recommend | When |
|---|---|---|---|
| Large browser tests on the final version | Stopped by the system: too little memory on the laptop | Allow the push, so that GitHub runs all of them | Before you accept Phase 7 |
| Firefox: the test browser crashes during accessibility scans (findings 7, 11, 12, 13) | Cause unknown; the version before crashes about as often | Read the result on GitHub, then try the pages by hand in an ordinary Firefox | Before the launch |
| WebKit (Safari’s engine) on Windows: slow scripts and the Tab key | Mostly the speed of this laptop and a known limit of this browser on Windows; not proven for all | Read the result on GitHub, then try an iPhone | Before the launch |
| Firefox: one sign-in took longer than 5 seconds (`reader-account.spec.ts:170`) | Seen once, not repeated | Watch it on GitHub | Before you accept Phase 7 |
| A missing page once had the wrong tab title (OI-S26) | Seen once, then not in 140 tries | Watch it | No hurry |
| A comment deleted by its writer after the last outside copy comes back if the whole database is lost | Only after a complete loss. The hourly copy makes the gap one hour instead of one day | Switch on the hourly copy in Phase 8 (group B) | Before the launch |

### B. Settings outside the website (Phase 8)

| What | Why it is open | What I recommend | When |
|---|---|---|---|
| **A private place for the sealed list of deletions.** This is the one new choice | It must not be in the same place as the database. The list contains no name, address or text, and is encrypted | A small private storage at another provider. Until then the list goes only with the nightly backup | Before the launch |
| Hosting, email provider, domain, a scheduler for the regular job | None is chosen | In the order of the Phase 8 checklist | Before the launch |
| Migrations 17 to 31 | You apply them, between two Backups, after an independent review | See the list of migrations | Phase 8 |
| Switching on the deletion after 30 days, 90 days and 12 months | It is off on purpose. Until it is on, section 6 of the Privacy Policy is not true, so the policy must not be published before | Look at the numbers first, then switch it on | Before the policies are published |

### C. Questions for a professional

| What | Why it is open | What I recommend | When |
|---|---|---|---|
| 25 questions, listed further down | I am not a lawyer. Most important: is 13 with a box enough in Australia and elsewhere (question 15), and may the code of a suspended address be kept for 12 months (question 14) | Ask them together, with the four policies | Before the launch |

### D. Personal and artistic

| What | Why it is open | What I recommend | When |
|---|---|---|---|
| Your artistic review of the whole website | Only you can do it | Look at the pictures, then at the website itself | Phase 7 |
| The Nepali sentence on the About page: “एउटा केटो, हिजोभन्दा दयालु र हिजोभन्दा मूर्ख।” | The English sentence is yours. The Nepali one is **my translation**, and you have not confirmed it | Confirm it, or write your own | Before the launch |
| The words of the policies and emails | You approved them with conditions (E4). The new words of this round are marked green | Read the green words | Before the launch |

## 2. What was corrected

| Section | Asked | What happens now | Tested |
|---|---|---|---|
| 1 · E1 | Registrations nobody confirms end after 30 days | They are deleted 30 days after the registration, or after the newest confirmation link if one was sent later. A confirmed account never ends because it is not used. **The deletion is switched off** | Database tests, also just before and just after the 30 days |
| 1 · E2 | Keep the 90 days | Unchanged | Database tests |
| 1 · E3 | चित्रकथा everywhere | Menu, pages, descriptions, search and both Nepali policies | Unit tests; pictures |
| 1 · E5 | No Turnstile at the launch | Not installed. Five signs that show when it may be needed are written down, with numbers | Document only |
| 2 | Nepali words | थिम, प्राथमिकताहरू, सूचनाहरू, उजुरी गर्नुहोस्, चित्रकथा; the message about the Terms; the words for encrypted backups | Unit tests; browser tests for the cookie window and branding |
| 3 | A neutral email after a refused registration | Your exact words. It does not say why, nor whether an account exists. The registration page answers as always | Unit tests; signed-in browser test |
| 4 | Choices and decisions after a restore | Deletions are done again. Suspensions, hidden comments, ended access and accepted Terms are put right. Where a choice about emails is unknown, emails stay **off**, and the reader is told in the account. A restored site stays closed until this is done | Rehearsal of both cases with copies of the test database |
| 5 | The age for every new account | Also accounts made around the registration page are asked. Until the answer, the server and the database refuse comments, reactions, reports and protected works. No date of birth, and no invented confirmation for older accounts | Database tests; signed-in browser test |
| 6 | Who can read a removed comment | The policy says it now: only the author, and the writer in their own download | Unit test comparing both languages |
| 7 | Pictures of readers and help requests | They stay out of the backups. How a missing picture is asked for again is written down. No storage was bought | Document only |
| 8 | Deleting the account while an appeal is open | The page says beforehand what happens to the appeal, what stays for 90 days and how to ask later | Signed-in browser test, during and after an appeal |
| 9 | Four policies that agree | 18 changed passages, both languages line by line the same. Still drafts without a date. A checklist in order says what must be switched on before they are true | Unit test for all numbers and both languages |
| 10 | Branding | Name, logos, tagline, colours, emails, the picture for sharing and the 4:3 covers were checked. **Correction of my earlier reports:** the About page has no placeholder. It shows your signature, your name and your sentence | Browser tests; pictures |
| Found on the way | — | The backup warning in the Studio had no space around its text, and its link did not look like a link. Corrected | Looked at on the review website |

Decisions: ADR-043 to ADR-045. Migration 31: `docs/security/migration-31-review.md`. Changed policy passages with their
reasons: `docs/plans/policy-corrections.md`, third round.

## 3. Backups and recovery

> **Correction, later the same evening:** this section says that a restored database stays closed until the list was
> applied. With the version of this report `restore-db.sh` did **not** close it: it looked for the closing function under
> its old signature. The rehearsal here closed the database by another way and did not notice. No real restore was
> affected. Corrected and now proven by the script itself: `docs/status/2026-12-30-github-test-report.md`, section 3.

**What a restore puts right.** A copy from last night does not know what happened today. Before the website opens again, a list is applied to it. It contains numbers, kinds and times, and no name, address or text.

| What happened after the copy | After the restore |
|---|---|
| An account, comment, reaction or help request was deleted | Deleted again |
| A suspension, warning or end of one | Put right; the written reason is lost, and the record says so |
| A comment was hidden or removed by you | Hidden again |
| Emails about replies were switched off | Off again. If the choice is unknown, **off**, with a notice in the account |
| New Terms were accepted | The acceptance is put back |
| Access to a protected work was withdrawn | Ended again |
| An appeal or a help request was written | Its text is lost. The runbook says how readers are asked to write again |
| A picture of a reader or of a help request | Not in any backup. The reader sees a letter and can upload again |

**Tried on the laptop with invented data, both cases:**

- **The old database still answers.** It was closed, it gave its last list, and everything above that was tried was put right: an account, a comment, a decision, a hidden comment, an email choice and accepted Terms. Nothing came back.
- **The old database is lost.** The newest sealed copy from outside was used. The deleted account went again, and the decision, the hidden comment and the Terms were put right. All emails stayed off. **One comment deleted after that copy came back:** this gap remains. It is as long as the time since the last outside copy: up to one day, or about one hour when the hourly copy is switched on.
- A database that is open, and a copy that is not the last one, are both refused unless one says so on purpose. The same list a second time changes nothing.

**Not tried:** a real backup with encryption on GitHub. That test runs with the next push you allow. The rehearsal with hosted data must be repeated before the launch. No real backup was opened, changed or deleted.

## 4. What is still open in the website

- **Nothing of migrations 17 to 31 works on your real project yet.** Until you apply them the website there keeps its earlier behaviour.
- **The deletion after the published periods is off.** The policies describe it, so they stay drafts until it is on.
- **The outside copy of the list needs a private place** (group B). Without it the list goes only with the nightly backup.
- **After a restore** the text of new appeals and help requests, written reasons and pictures of readers are lost (see Recovery).
- **While a restored database is closed**, the sign-in service of the new project still answers by itself. The website must not point to it before it is opened.
- **The mark of a suspended address** does not see that `name+1@…` and `name@…` can be the same mailbox. It stays off until the legal answer.
- **The list of help requests in the account** shows the newest 200.
- **The Author Studio** keeps its temporary dotted mark instead of your logo. Readers never see it.
- **Not measured:** how fast pages answer with real readers, and everything that needs real devices, screen readers or the hosting.

## 5. Tests

| Check | Version | Result |
|---|---|---|
| Types, code rules, formatting | Final | Passed |
| Unit tests | Final | 1,089 passed |
| Database rules with migrations 1 to 31 on an empty database | Final | 1,671 passed |
| Production build | Final, before the last style change in the Studio | Finished |
| Recovery rehearsal | Final | Both cases passed |
| Signed-in, Chromium, chosen files: sign-in of the author, age, moderation and appeals, Terms, deleting an account, account pages, contact, refused registrations | Final | All passed |
| Public, Chromium, computer: cookies and branding | Final | 25 passed, 1 skipped |
| Script and speed of 4 pages | Final | Inside the limits (below) |
| **Signed-in, Chromium, all 307** | Final | **Not finished:** stopped after 20 passed. On the version before: 300 passed, 5 skipped |
| **Protected works in the browser** | Final | **Not run again**; the database rules passed. On the version before: passed |
| **All other public tests, and Firefox and WebKit** | Final | **Not run** |

**Failures corrected in this round:** one test still expected the old refusal email. It now checks your exact words, and also that nothing about a suspension is said. Two other failures came from a test administrator that was not set up yet; both tests pass.

**Script and speed** (limits: 164,352 bytes and 2.5 seconds; no limit was raised):

| Page | Script now | Script before | Largest part visible after |
|---|---|---|---|
| A work, English | 163,310 B | 163,312 B | 2.1 s |
| A work, Nepali | 163,310 B | 163,312 B | 2.3 s |
| Home | 159,936 B | 159,938 B | 1.9 s |
| Search | 160,225 B | 160,227 B | 2.4 s |

Chapters and the manga reader were not measured again. Search is close to the limit of time.

## 6. Browser failure inventory

**None of the open ones is counted as passed.** “Version before” is the build of 28 December (`0c6be8b`) on the same laptop. “Last result” is from the state just before this round (`b9df45c`), unless the row says “final version”. **Firefox and WebKit were not repeated on the final version**, because the laptop had too little memory. GitHub has to answer them.

| Exact test | Actual failure | Result on the version before | Last result | Suspected cause | What a reader would notice | Corrected and tested again? | GitHub needed? | Real device needed? |
|---|---|---|---|---|---|---|---|---|
| `Firefox › admin.spec.ts:122:3 › admin sign-in page › has no serious accessibility violations` | The test browser itself crashes (“Page crashed”) | Not repeated there | Crashed once; then 3 of 3 passed | Firefox of the test tool together with heavy tests such as the accessibility scan (findings 7, 11, 12, 13); cause not proven | Unknown: an ordinary Firefox was never tried. The same pages pass in Chromium | No | Yes | Yes: an ordinary Firefox |
| `Firefox › consent.spec.ts:264:3 › inside every width, larger text and both themes; axe-clean; never over the end (ne)` | The test browser itself crashes (“Page crashed”) | Crashed 2 of 3 (Nepali), 1 of 3 (English) | Crashed once (Nepali); then Nepali 3 of 3 passed, English crashed 2 of 3 | Firefox of the test tool together with heavy tests such as the accessibility scan (findings 7, 11, 12, 13); cause not proven | Unknown: an ordinary Firefox was never tried. The same pages pass in Chromium | No | Yes | Yes: an ordinary Firefox |
| `Firefox › help.spec.ts:82:1 › axe-clean in both themes, inside every width, also with larger text` | The test browser itself crashes (“Page crashed”) | Crashed 1 of 3 | Crashed 4 of 4 | Firefox of the test tool together with heavy tests such as the accessibility scan (findings 7, 11, 12, 13); cause not proven | Unknown: an ordinary Firefox was never tried. The same pages pass in Chromium | No | Yes | Yes: an ordinary Firefox |
| `Firefox › interaction.spec.ts:185:3 › narrow phones (en): no link is left alone in the footer` | The test browser itself crashes (“Page crashed”) | Not repeated there | Crashed once, not repeated | Firefox of the test tool together with heavy tests such as the accessibility scan (findings 7, 11, 12, 13); cause not proven | Unknown: an ordinary Firefox was never tried. The same pages pass in Chromium | No | Yes | Yes: an ordinary Firefox |
| `Firefox › policies.spec.ts:67:1 › axe-clean in both themes, inside every width, also with larger text` | The test browser itself crashes | Crashed 2 of 3 | Passed once | As above | Unknown, as above | No | Yes | Yes: an ordinary Firefox |
| `Firefox, signed in › comments-order.spec.ts:297:1 › a signed-in reader: writing box first; their new comment, reply and edit show at once` | “Route is already handled”: the test did not wait for its own delayed scripts | Not run there | Failed once | A mistake in the test | None | Corrected; passes in Chromium, not repeated in Firefox | Yes | No |
| `Firefox, signed in › reader-account.spec.ts:170:1 › sign out, wrong password, sign in; reading pages carry nothing personal` | After 5 seconds the page still said “Signing in…” | Not run there | Failed once; the 6 tests after it did not run | Slowness of the laptop; not proven | Possibly a slow sign-in | No | Yes | Yes: an ordinary Firefox |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /ne: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /en: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /ne/poetry: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /en/poetry: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /ne/stories: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /en/writings: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /ne/manga: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /en/manga: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /ne/collections: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /en/collections: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /ne/latest: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /en/latest?show=poetry: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /ne/search: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /en/search: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › accessibility.spec.ts:52:5 › screen-reader structure (OI-09) › /en/missing: landmarks, headings and language` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › account-and-system.spec.ts:48:1 › OI-S9: the language switch keeps the work or chapter, and nothing else` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › account-and-system.spec.ts:101:1 › the page that is not there: said in the page's language, with two ways on` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › admin.spec.ts:88:3 › admin sign-in page › runs its scripts under the strict policy, in English, without CSP violations` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › admin.spec.ts:108:3 › admin sign-in page › a failed sign-in shows a generic message and reveals nothing else` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › admin.spec.ts:122:3 › admin sign-in page › has no serious accessibility violations` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › branding.spec.ts:101:1 › the footer: one signature in both themes, on cream in the dark one; every link leads somewhere` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › branding.spec.ts:303:1 › the new pages: axe-clean in both themes, inside every width` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › consent.spec.ts:72:1 › nothing is chosen for anyone: opening, closing and ignoring send and keep nothing` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › consent.spec.ts:93:1 › a refusal holds, on every page and after a restart; so does an agreement` | A part of the page was not ready in time | Failed as well, with one minute of patience | Failed, also with one minute of patience | Scripts start late in this browser on this laptop (OI-S25); not proven for this test | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › consent.spec.ts:130:1 › taken back in the footer, it ends at once; run out, the question comes again` | A part of the page was not ready in time | Failed as well, with one minute of patience | Failed, also with one minute of patience | Scripts start late in this browser on this laptop (OI-S25); not proven for this test | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › consent.spec.ts:160:1 › a browser that asks not to be tracked is not asked, and stays off after Accept` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › consent.spec.ts:185:1 › still asked after a change of language, and not again once answered` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › consent.spec.ts:264:3 › inside every width, larger text and both themes; axe-clean; never over the end (en)` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › consent.spec.ts:264:3 › inside every width, larger text and both themes; axe-clean; never over the end (ne)` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › foundation.spec.ts:58:3 › navigation (FR-20) › mobile contents menu opens, closes with Escape and restores focus` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › foundation.spec.ts:123:3 › theme (FR-18) › the reader's choice persists across reloads and pages` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › help.spec.ts:44:1 › one form for everything, from the footer, in both languages, without signing in` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › interaction.spec.ts:340:5 › K1: theme changes are instant for every control (en, motion no-preference)` | A part of the page was not ready in time | Failed as well, with one minute of patience | Failed, also with one minute of patience | Scripts start late in this browser on this laptop (OI-S25); not proven for this test | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › policies.spec.ts:67:1 › axe-clean in both themes, inside every width, also with larger text` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › policies.spec.ts:96:3 › registration › the age is asked, never decided: without it nothing is sent and nothing is lost` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › returning-header.spec.ts:110:1 › 4 and 6: small or alternating movements change nothing (no flicker)` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › returning-header.spec.ts:153:1 › 7: focus inside the header keeps it shown while the page scrolls` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › returning-header.spec.ts:233:1 › 10b: Back to top by mouse or touch, a history entry like any link; modified clicks leave this page still` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › returning-header.spec.ts:309:1 › 10c: after Back to top the header returns to normal: scrolling down hides it, every time` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › returning-header.spec.ts:336:1 › 10c-2: a long jump down right after Back to top hides it too` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › returning-header.spec.ts:350:1 › 10c-3: part-way down, the header's links work by click and by tap, in Safari too` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › returning-header.spec.ts:428:1 › 11-12: skip link, anchors and focus scrolling are never under the header` | In WebKit on Windows the Tab key skips links | Known since 18 December; not repeated there | Failed | This browser on Windows; Safari has its own setting for the Tab key | Not known for an iPhone or iPad with a keyboard | No | Yes | Yes: iPhone or iPad with a keyboard |
| `WebKit › returning-header.spec.ts:478:1 › 14-15: client navigation between pages; history and scroll restoration` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › returning-header.spec.ts:576:1 › 18: every reader page has the returning header: listings, reading, account, policies, help, missing pages` | A part of the page was not ready in time | Failed as well, with one minute of patience | Failed, also with one minute of patience | Scripts start late in this browser on this laptop (OI-S25); not proven for this test | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › returning-header.spec.ts:625:1 › 20: the header never comes back over a field that is being typed in` | A part of the page was not ready in time | Not repeated there | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › scarlet.spec.ts:24:3 › every interactive element is readable in scarlet (light)` | A part of the page was not ready in time | Failed as well | Failed; **passed with one minute of patience** | Scripts start late in this browser on this laptop (OI-S25) | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › scarlet.spec.ts:24:3 › every interactive element is readable in scarlet (dark)` | A part of the page was not ready in time | Failed as well, with one minute of patience | Failed, also with one minute of patience | Scripts start late in this browser on this laptop (OI-S25); not proven for this test | Possibly buttons that answer late on a slow device | No | Yes | Yes: iPhone |
| `WebKit › interaction.spec.ts:340:5 › K1: theme changes are instant for every control (ne, motion no-preference)` | A part of the page was not ready in time | Failed as well | Passed in the complete run, failed when repeated with one minute of patience | Scripts start late (OI-S25); not proven | Possibly a control that changes its colour late | No | Yes | Yes: iPhone |
| `WebKit › interaction.spec.ts:340:5 › K1: theme changes are instant for every control (en, motion reduce)` | A part of the page was not ready in time | Failed as well | Passed in the complete run, failed when repeated with one minute of patience | Scripts start late (OI-S25); not proven | Possibly a control that changes its colour late | No | Yes | Yes: iPhone |
| `WebKit › interaction.spec.ts:340:5 › K1: theme changes are instant for every control (ne, motion reduce)` | A part of the page was not ready in time | Failed as well | Passed in the complete run, failed when repeated with one minute of patience | Scripts start late (OI-S25); not proven | Possibly a control that changes its colour late | No | Yes | Yes: iPhone |
| `WebKit, signed in › account-deletion.spec.ts:127:1 › done: pressed twice, once deleted; signed out everywhere; the address is free again` | The time limit was reached, or a form was not ready | On 28 December 53 of 55 such tests passed | Failed | The laptop had too little memory; not proven | Unknown | No | Yes | Yes: iPhone |
| `WebKit, signed in › account-deletion.spec.ts:190:1 › by keyboard, on phones and wide screens, both languages and themes` | The time limit was reached, or a form was not ready | On 28 December 53 of 55 such tests passed | Failed | The laptop had too little memory; not proven | Unknown | No | Yes | Yes: iPhone |
| `WebKit, signed in › account-pages.spec.ts:148:1 › phones: the account leads to every section and back; nothing is repeated above them` | The time limit was reached, or a form was not ready | On 28 December 53 of 55 such tests passed | Failed | The laptop had too little memory; not proven | Unknown | No | Yes | Yes: iPhone |
| `WebKit, signed in › account-pages.spec.ts:218:3 › every width, both themes (en): nothing sticks out, targets are large enough, scans are clean` | The time limit was reached, or a form was not ready | On 28 December 53 of 55 such tests passed | Failed | The laptop had too little memory; not proven | Unknown | No | Yes | Yes: iPhone |
| `WebKit, signed in › account-pages.spec.ts:218:3 › every width, both themes (ne): nothing sticks out, targets are large enough, scans are clean` | The time limit was reached, or a form was not ready | On 28 December 53 of 55 such tests passed | Failed | The laptop had too little memory; not proven | Unknown | No | Yes | Yes: iPhone |
| `WebKit, signed in › account-pages.spec.ts:290:1 › a picture and a name change only when saved, then everywhere at once` | The time limit was reached, or a form was not ready | On 28 December 53 of 55 such tests passed | Failed | The laptop had too little memory; not proven | Unknown | No | Yes | Yes: iPhone |
| `WebKit, signed in › account-pages.spec.ts:373:1 › a refused, failed or offline save keeps the name and the picture as entered` | The time limit was reached, or a form was not ready | On 28 December 53 of 55 such tests passed | Failed | The laptop had too little memory; not proven | Unknown | No | Yes | Yes: iPhone |
| `WebKit, signed in › account-pages.spec.ts:490:1 › preferences: plain words, and saving is said aloud, also when the language changes` | The time limit was reached, or a form was not ready | On 28 December 53 of 55 such tests passed | Failed | The laptop had too little memory; not proven | Unknown | No | Yes | Yes: iPhone |
| `WebKit, signed in › account-pages.spec.ts:551:1 › protected works: what can be opened now, with the way to go on; ended access shows nothing` | Cut off when the run was stopped | On 28 December 53 of 55 such tests passed | No result | The laptop had too little memory; not proven | Unknown | No | Yes | Yes: iPhone |
| `Chromium › consent.spec.ts:219:3 › keyboard (ne): reached last, answered, and the page goes on` | The test looked for the button’s earlier word | Passed | Failed; now **passes on the final version** | The word had changed, the test had not | None | Yes; passed in the computer size. The phone size was not repeated on the final version | Yes | No |
| `Chromium, phone size › branding.spec.ts:40` | The tab said only “Gauruh” instead of “Page not found \| Gauruh” | Not seen | Failed once; then not in 140 tries (OI-S26) | Unknown | The wrong title in the tab, very rarely | No | Yes | No |
| `Chromium, signed in › barred-emails.spec.ts:54:1 › suspended for good, then deleted: registering again answers as always and makes nothing` | The test looked for the old subject of the email | Passed | Failed; now **passes on the final version** | The email had changed, the test had not | None | Yes | Yes | No |
| Chromium, signed in: the complete run on the final version | Stopped by the system after 20 passed tests | 300 passed, 5 skipped (`b9df45c`) | **No result** | Too little memory on the laptop | Unknown until it has run | No | Yes | No |

## 7. Independent review

I built and checked this myself; that is not an independent review. Recommended before the migrations are applied:

- **Codex Desktop** (your independent reviewer): the security reviews for migrations 17 to 31. Above all: who may call each function, the age question, the sealed list, and the recovery scripts.
- **Another reader of Nepali:** the policies, the emails and the new sentences.
- **A professional:** the 25 questions.

## 8. Ready for GitHub?

**Ready to be pushed when you allow it, but expect red checks.** 34 local commits wait on `design/p7-author-studio`.

- **Before the push:** a successful Backup less than 24 hours old. The last one is from 30 December, 01:26 UTC. Stored test files must be below 300 MB; there are 52 MB now. Then `scripts/ci/push-check.sh`.
- **Expected to fail:** Firefox, by the known crashes. To be watched: signed-in WebKit, OI-S26, and time limits in the moderation tests.
- **Runs for the first time there:** migrations 27 to 31 on the real Supabase image, and the changed recovery test with a real, encrypted dump.
- The hourly copy of the list is in the code but **switched off**.

## 9. Before Phase 7 can be accepted

- ☐ You have looked at the design, the wording and the pictures (P7-8 B). Only you can accept.
- ☐ You allow the push, and GitHub runs all checks on the final work.
- ☐ The complete Chromium run on GitHub has passed.
- ☐ The recovery test with a real dump has passed there.
- ☐ You have decided about the open findings in Firefox and WebKit: repair, or accept as known limits.
- ☐ You have confirmed or changed the Nepali sentence on the About page.
- ☑ Cover proportions: 4:3, decided by you.
- ☑ Feature freeze: no unrelated functions were added.

## 10. Related documents

- Phase 8, in order: `docs/plans/phase-8-activation-checklist.md`
- All requirements and migrations: `docs/plans/requirements-register.md`
- The 25 questions for a professional: `docs/plans/policy-corrections.md`
- When Turnstile may become necessary: `docs/security/turnstile-review.md`, section 6
