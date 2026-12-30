# Requirements register

One place for every requirement and owner decision, what became of it and what it still needs. Made on 2026-12-30 from
the requirements, the plans, the owner's recorded decisions and the code; it replaces no text of the owner. The latest
decision wins. Exact quotations of the policies, evidence and gaps: `docs/status/2026-12-30-consistency-audit.md`; the
final corrections of the same evening (E1 to E5, F3 to F8): `docs/status/2026-12-30-final-corrections-report.md`.
When something changes: `docs/legal/keeping-policies-true.md`.

What the words mean: **VERIFIED** works and was tested. **IMPLEMENTED BUT NOT ACTIVATED** is built and tested on the
laptop, and waits for a migration, a key or the first publication. **EXTERNAL CONFIGURATION REQUIRED** also needs a
provider or a setting outside the site. Nothing here is an acceptance by the owner.

| Status | How many |
|---|---|
| VERIFIED | 39 |
| IMPLEMENTED BUT NOT ACTIVATED | 45 |
| PARTIALLY IMPLEMENTED | 4 |
| POLICY CORRECTION REQUIRED | 0 |
| IMPLEMENTATION CORRECTION REQUIRED | 0 |
| EXTERNAL CONFIGURATION REQUIRED | 8 |
| PROFESSIONAL LEGAL REVIEW REQUIRED | 1 |
| GENUINE OWNER DECISION REQUIRED | 0 |

## The register

| ID | Decision | Feature | What it does | Kept | Needs | Status | Open |
|---|---|---|---|---|---|---|---|
| D1 | 1 · Nepali wording, “म” for personal statements, neutral system messages | Interface, emails, policies | The approved words are used in every place found; Gauruh and Gaurab Subedi stay in English | — | — | VERIFIED | Words Claude chose wait for the owner’s reading (E4) |
| D2 | 2 · Who reacted: picture, name, emoji | Reaction list | Signed-in readers with access see picture, name and reaction; not a link; a letter when there is no picture; guests see totals only; earlier reactions stay unnamed | While the reaction exists | Migration 19, 20 | IMPLEMENTED BUT NOT ACTIVATED | — |
| D3 | 3 · Honest deletion texts | Account → Delete | Says what goes at once, what stays and for how long | — | — | VERIFIED | — |
| D4 | 4 · Kept words of removed comments | Moderation | 90 days; longer only while a restriction, investigation or appeal is open; administrator only; in the writer’s own download | 90 days | Migration 24, 26, 30; deletion switched on | IMPLEMENTED BUT NOT ACTIVATED | — |
| D5 | 5 · Backups 30 and 90 days, newest working copy stays, warnings | Backups; Studio dashboard | Automatic files end after 30 days (original media: 15); own copies are recorded by hand, the newest cannot be marked as deleted; a warning after two days without a backup | 30 / 90 days | Migration 29 | IMPLEMENTED BUT NOT ACTIVATED | — |
| D6 | 6 · Daily totals 25 months | Analytics | Totals are deleted 25 months after the day | 25 months | Migration 15, 23, 30; deletion switched on | IMPLEMENTED BUT NOT ACTIVATED | — |
| D7 | 7 · One appeal, 90 days or while the decision applies | Appeals | One per decision; the administrator can open it again | While the account exists | Migration 24 | IMPLEMENTED BUT NOT ACTIVATED | — |
| D8 | 8 · Signs of unusual activity 90 days, never a punishment | Flags | Five thresholds; only the administrator decides; longer only while a case is open | 90 days | Migration 24, 30; deletion switched on | IMPLEMENTED BUT NOT ACTIVATED | — |
| D9 | 9 · Temporary technical information disclosed | Limits, statistics | Network code 1 h; counters 2 days; word code 1 day; visitor code until the end of the next day; not called anonymous | 1 hour to 2 days | Migration 15, 24, 25, 30; regular job | IMPLEMENTED BUT NOT ACTIVATED | — |
| D10 | 10 · Wider download | Account → Privacy | One ZIP: account, comments, removed comments’ words, reactions, reports made, notices, decisions, appeals, requests with pictures, Terms, age, access, sign-ins; README says what is left out and why | — | Migration 30 for all of it | IMPLEMENTED BUT NOT ACTIVATED | — |
| D11 | 11 · Groups of providers | Privacy policy | Five groups, no names; the real list is kept by the owner outside the repository | — | — | PROFESSIONAL LEGAL REVIEW REQUIRED | Question 13: names or countries may have to be said (Australian Privacy Principle 1.4(f), (g)) |
| D12 | 12 · Age 13, confirmed with its time | Registration | A box, never ticked beforehand; the confirmation and its time are kept; earlier accounts have none; no birth date | While the account exists | Migration 27 | IMPLEMENTED BUT NOT ACTIVATED | Question 15 |
| D13 | 13 · Deleted things stay deleted after a restore | Backups | List of deletions in a sealed file of its own; a restored database is closed until the newest list was applied and checked; repeatable | 90 days at least | Migration 29 | IMPLEMENTED BUT NOT ACTIVATED | The logical restore test runs with the next approved push |
| D14 | 14 · No new account after a permanent suspension | Registration | Same neutral answer for everybody; the mailbox is told once a day at most; free again when the decision is reversed; no device recognition | 12 months after deletion | Migration 28; secret key | IMPLEMENTED BUT NOT ACTIVATED | Off until the professional answer to question 14 |
| D15 | 15 · Privacy requests after 7, 14, 21 days | Studio → Support | Counted from arrival; high from 14, urgent from 21 days; others 30, 60, 90 days without news; nothing is closed by time | Until closed | Migration 30 | IMPLEMENTED BUT NOT ACTIVATED | Question 16 |
| D16 | 16 · A removed comment takes its replies | Moderation | All replies go with it, also those of other readers; no sentence is left | — | Migration 24, 27 | IMPLEMENTED BUT NOT ACTIVATED | — |
| D17 | 17 · Semi-bold headings on phones | Reader’s account | Weight 600 below 1024 px on account pages; 400 on computers, policies, help and public pages | — | — | VERIFIED | For the owner’s eyes |
| D18 | 18 · Own deletion keeps other readers’ replies | Comments | Neutral sentence where the comment was, only while a reply is there | While a reply is there | Migration 27 | IMPLEMENTED BUT NOT ACTIVATED | — |
| D19 | 19 · Protected code of a suspended address | Registration | HMAC with a key kept outside backups; 12 months; removed when the suspension is reversed | 12 months | Migration 28; secret key | IMPLEMENTED BUT NOT ACTIVATED | Question 14 |
| D20 | 20 · Unused accounts stay | Accounts | No deletion and no reminder for inactivity | While the account exists | — | VERIFIED | Question 12 |
| B1.1 | Batch 1.1 | Header | Returns on scrolling up on every reader page; full screen untouched | — | — | VERIFIED | Real iPhone check open (OI-S25) |
| B1.2 | Batch 1.2 | Footer | Unchanged; Help & Support for guests | — | — | VERIFIED | — |
| B1.3 | Batch 1.3 | Bright scarlet | #FF0018 for interactive things; #E00016 for small text on cream (contrast) | — | — | VERIFIED | — |
| B1.4 | Batch 1.4; 29 December | Typography | One pair of typefaces; headings normal weight except D17 | — | — | VERIFIED | — |
| B1.5 | Batch 1.5 | Cookie choice | Accept all, Reject all, Manage preferences, equally prominent; nothing optional before a yes; 12 months | 12 months in the browser | — | VERIFIED | — |
| B2.2 | Batch 2.2 | Statistics | Country and kind of device as daily totals; no address stored; stops when consent is taken back | 25 months | Migration 15, 23; hosting’s address and country headers | EXTERNAL CONFIGURATION REQUIRED | Inactive until the hosting settings exist |
| B2.4 | Batch 2.4 | Security records | 90 days; no passwords, codes or links in them | 90 days | Migration 26, 30; deletion switched on | IMPLEMENTED BUT NOT ACTIVATED | The hosting’s and the login service’s own logs: section 13 |
| B2.5 | Batch 2.5; 29 December | Contact and help | Requests 12 months after the final closure; contact messages lie in the owner’s mailbox | 12 months | Migration 25, 26; deletion switched on; mailbox by hand | IMPLEMENTED BUT NOT ACTIVATED | Mailbox: monthly by hand (maintenance checklist) |
| B2.6 | Batch 2.6 to 2.8 | Policy versions | Drafts without a date; published versions never change; 14 days’ notice in the account, on the site and by email; previous versions in both languages | For good | Migration 22; publishing at launch; email | IMPLEMENTED BUT NOT ACTIVATED | — |
| B2.9 | Batch 2.9, 2.10 | Updated Terms | Asked once they apply, also in open sessions; policies, help, download, deletion and sign-out stay; record of account, version, time | While the account exists | Migration 22 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B2.11 | Batch 2.11 | Privacy enquiries | Through Help & Support, also without an account; no private address is shown | 12 months after closing | Migration 25 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.1 | Batch 3.1 to 3.4 | Reports and flags | Nine categories, a reason; the reporter is never named; five thresholds; nothing automatic but hiding | 90 days after deciding | Migration 24 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.2 | Batch 3.2 | Five levels | Warning; no comments for 24 hours or 7 days; suspended for 30 days or for good; end by themselves; enforced in the database | While the account exists; then 90 days without a name | Migration 24 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.5 | Batch 3.5 | Hiding after a serious report | Sentence in place of the words; replies stay; limits against misuse | — | Migration 24 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.7 | Batch 3.7 | Records after deletion | Level, category and dates only; no account, name, address or text | 90 days | Migration 24, 26 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.10 | Batch 3.10, 3.11 | Notifications | In the account; a dot on the picture; read one or all; 90 days; open cases stay | 90 days | Migration 21 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.12 | Batch 3.12 to 3.15 | Emails about replies | Five-minute groups; no words of the reply; on by default, one press to stop; nothing for read, hidden, deleted or unreachable replies; old link: “no longer available” | 30 days, without the address | Migration 21; email provider; scheduler | EXTERNAL CONFIGURATION REQUIRED | Question 3 |
| B4.1 | Batch 4.1 to 4.10 | Help & Support | Number, five states, private link for guests, 14 days to write back, three pictures of 5 MB drawn anew, limits per hour, priorities only for the administrator | 12 months after closing | Migration 25; server key; email provider | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.9 | Batch 4.9 | Putting a finished request away | Only out of the reader’s list; nothing is deleted | — | Migration 25 | IMPLEMENTED BUT NOT ACTIVATED | — |
| S1 | 29 December | Script exception | +1.2 KB on reading pages; limits unchanged | — | — | VERIFIED | — |
| S2 | 29 December | Open requests | Never closed by time; 30, 60, 90 days | Until closed | Migration 25 | IMPLEMENTED BUT NOT ACTIVATED | — |
| FR-01 | Phase 4, 7 | Home page | Selected and recent works, real covers | — | — | VERIFIED | Cover proportions: 4:3 for the review |
| FR-02–05 | Phases 3 to 7 | Poetry, stories, writings, manga | Exact lines, chapters, readers with keyboard, swipe, full screen | — | — | VERIFIED | — |
| FR-06–10 | Phase 3 | Author Studio | Drafts, autosave, history, publishing, uploads; one administrator with a second factor | Trash until deleted by hand | — | VERIFIED | Studio design still under review |
| FR-11 | Phase 3, 7 | PDF reader | Page by page; download only when allowed per work | — | — | VERIFIED | PDF-07 (blocking time) open |
| FR-12 | Phase 5 | Registration, sign-in, recovery | Confirmed address; same answers for known and unknown addresses | While the account exists | — (works on the development project) | EXTERNAL CONFIGURATION REQUIRED | Real emails and addresses of the site: Phase 8. Unconfirmed registrations: owner decision E1 |
| FR-13 | Phases 5, 7 | Profile, preferences, deletion | Picture resized, no place or camera data; replaced pictures deleted; self-service deletion | While the account exists | — | VERIFIED | — |
| FR-14 | 27 December | One reaction | One per reader and work; replaceable, removable | While the account exists | Migration 19 | IMPLEMENTED BUT NOT ACTIVATED | Until then the site itself keeps to one |
| FR-15 | Phase 5 | Comments | Plain text, public at once, edit and delete one’s own | Until deleted | — | VERIFIED | — |
| FR-29 | Phase 5, 7 | Protected works | Title, cover and description public; text, totals, names and comments only with access; revocable at once | Until the access ends | — | VERIFIED | Hosted check open (gate) |
| FR-16 | Phase 6 | Statistics in the Studio | Estimates, export | 25 months | Migration 23 | EXTERNAL CONFIGURATION REQUIRED | — |
| FR-18 | Phase 4 | Light and dark | System choice first; kept in the browser and, when signed in, with the account | Browser; account | — | VERIFIED | — |
| FR-19 | Phases 4, 6 | Two languages, translations | Nepali first; translations of a work linked | — | — | VERIFIED | Nepali wording review open |
| FR-21, 22 | Phases 4 to 7 | Collections, series, search | Titles and descriptions; protected works only through them; search words are not stored by the site | — | — | VERIFIED | The hosting’s log could keep search addresses (section 13) |
| MEMBER-01 | 28 December | Social links and Contact | For signed-in readers; addresses never in the page | Mailbox | — (addresses set privately) | EXTERNAL CONFIGURATION REQUIRED | Email provider needed for Contact |
| NFR-01, 02 | All phases | Speed | Script limit 164,352 B on reading pages; largest picture or text within 2.5 s | — | — | PARTIALLY IMPLEMENTED | INP and real-reader measurements: Phase 8 |
| NFR-03 | All phases | Accessibility | No axe findings in Chromium and WebKit; keyboard | — | — | PARTIALLY IMPLEMENTED | Firefox scans crash (findings 7, 11–13); screen-reader listening open |
| NFR-08 | All phases | No trackers | No third-party scripts, no advertising; own fonts | — | — | VERIFIED | — |
| OI-42 | Phase 8 | Caching of pages | Personal pages never cached; public ones may be | — | Hosting | EXTERNAL CONFIGURATION REQUIRED | — |
| B3.8 | Batch 3.8 | Outcome of an appeal | Upheld, reduced or reversed, each with a reason; the reader is told; can be opened again | — | Migration 24 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.9 | Batch 3.9 | Studio → Moderation | Overview, reports, signs, restrictions, appeals, history; urgent ones marked; only the administrator with the second factor; every step is recorded | Record 90 days | Migration 24 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B3.6 | Batch 3.6 | Removing one reply | Only that reply goes; removing a comment takes all replies | — | Migration 24 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.2 | Batch 4.2 | Account → Support requests | Own requests only, five states; guests by a private link | — | Migration 25 | IMPLEMENTED BUT NOT ACTIVATED | The list shows the newest 200 |
| B4.3 | Batch 4.3 | Writing again within 14 days | Opens the same request; then it closes by itself | — | Migration 25, 26; scheduler | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.4 | Batch 4.4 | Pictures | JPEG, PNG, WebP; 3 of 5 MB; content checked, drawn anew, private; go with the request | As the request | Migration 25 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.5 | Batch 4.5 to 4.7 | Studio → Support | Search, filters, ten categories, priority seen by the administrator only, urgent first; appeals are not doubled | — | Migration 25 | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.8 | Batch 4.8 | Limits for requests | 5 an hour with an account, 3 without; the same words are refused for 10 minutes | 1 hour | Migration 25; hosting’s address header | IMPLEMENTED BUT NOT ACTIVATED | — |
| B4.10 | Batch 4.10 | Conversations | Typed words stay after a failure, a sign-out or without a connection; other people’s requests answer like unknown ones | — | Migration 25 | IMPLEMENTED BUT NOT ACTIVATED | — |
| FR-17 | Phase 3 | Reading time | Worked out when saving; different for Nepali and English | — | — | VERIFIED | — |
| FR-20 | Phase 7 | Phones, tablets, computers | Every page from 320 px | — | — | VERIFIED | Real devices: Phase 8 |
| FR-23, 09b | 12 December | RSS and scheduled publishing | Not in the first version, by decision | — | — | VERIFIED | — |
| FR-24–28 | 3 December | Kinds of manga, layers, parts, originals, HTML import | Images, PDF and HTML; originals kept unchanged and never served | Until deleted by hand | — | VERIFIED | — |
| NFR-04 | Phases 1, 7 | Nepali text | Own typeface; verse exactly as written | — | — | VERIFIED | — |
| NFR-05 | Phase 4 | Search engines | Titles, languages, sitemap. Closed until launch | — | Opened at launch | EXTERNAL CONFIGURATION REQUIRED | — |
| NFR-06 | Phase 3 | Autosave | Failed saves are shown and repeated; a crashed tab loses nothing | — | — | VERIFIED | OI-28: one intermittent test, watched |
| NFR-07 | All phases | Order in the code | Strict types, database types made by a tool | — | — | VERIFIED | — |
| NFR-09 | All phases | Costs | No paid service was created | — | — | VERIFIED | Costs of hosting and emails: your decision in Phase 8 |
| NFR-10 | All phases | Browsers | Chromium, Firefox and WebKit are tested | — | — | PARTIALLY IMPLEMENTED | Firefox findings 7, 11 to 13; Safari on a real iPhone |
| NFR-11 | Phase 3 | No outside requests while reading | Own fonts and scripts | — | — | VERIFIED | — |
| SR-01–03 | Phase 2 | Access rules in the database | Only the administrator writes; drafts are invisible to everybody else | — | — | VERIFIED | — |
| SR-04, 07, 14 | Phase 3 | Files | Private storage; content checked; imported HTML shut into a sandbox | — | — | VERIFIED | Hosted check open (OI-40) |
| SR-05, 10 | Phases 2, 3 | Sessions; second factor | Checked on the server; the administrator needs a second factor | — | — | VERIFIED | Cookies marked “secure” on the real address: check in Phase 8 |
| SR-06 | All phases | Checked input | Every form is checked on the server and in the database | — | — | VERIFIED | — |
| SR-08 | Phase 5 | Protection against spam | Limits, copies, hidden field | — | — | VERIFIED | No Turnstile at launch (E5) |
| SR-09, 11 | Phase 1 | Secrets; security headers | No secret in the browser or in the code | — | — | VERIFIED | HSTS works on the real address only |
| SR-12 | Phases 2, 6 | Backup and recovery | Rehearsed on 13 December; changed since (decision 13) | 30 / 90 days | GitHub run; one rehearsal with hosted data | PARTIALLY IMPLEMENTED | Repeat the hosted rehearsal before launch, as decided on 13 December |
| SR-13 | Phase 2 | Record of the administrator’s actions | Publishing, deleting, moderating | 90 days | Deletion switched on | VERIFIED | — |
| E1 | Final 1 · E1 | Registrations nobody confirmed | End after 30 days, only without a confirmed address, a sign-in or a role; confirmed accounts are never deleted for want of use | 30 days | Migration 31; deletion switched on | IMPLEMENTED BUT NOT ACTIVATED | Question 22 |
| E3 | Final 1, 2 · E3 | Nepali words | चित्रकथा, थिम, प्राथमिकताहरू, सूचनाहरू, उजुरी गर्नुहोस् everywhere; Manga in English | — | — | VERIFIED | — |
| E5 | Final 1 · E5 | No Turnstile at launch | The site’s own limits stay; the signs for looking again are written down | — | — | VERIFIED | — |
| F3 | Final 3 | Email about a refused registration | The owner’s neutral words in both languages; no word about a suspension; once a day at most | — | Migration 28; email provider; secret key | IMPLEMENTED BUT NOT ACTIVATED | — |
| F4a | Final 4 | Choices and decisions after a restore | Deletions, decisions, hidden comments, emails switched off, accepted Terms and ended access are put right; a lost reason is named as lost; nothing opens before it was checked | — | Migration 29, 31 | IMPLEMENTED BUT NOT ACTIVATED | What happened after the newest list stays unknown |
| F4b | Final 4 | The list outside the database | Sent sealed by the regular job when it changed; hourly on GitHub as a free second way | 30 days | A private place outside (your decision); Migration 31 | EXTERNAL CONFIGURATION REQUIRED | Until then: the nightly list, up to a day |
| F5 | Final 5 | Age asked of every new account | An account made around the registration page takes part in nothing until it gives the declaration; earlier accounts are not asked; no birth date | While the account exists | Migration 31 | IMPLEMENTED BUT NOT ACTIVATED | Question 15 |
| F6 | Final 6 | Who can read a removed comment | The administrator, for moderation, and its writer through the download | 90 days, longer while a case is open | Migration 30 | IMPLEMENTED BUT NOT ACTIVATED | — |
| F7 | Final 7 | Pictures of readers and of help requests | In no backup, on purpose; a letter instead of a lost picture; the numbers of open requests to ask again | — | Migration 31 | IMPLEMENTED BUT NOT ACTIVATED | A picture that was the only evidence can be lost |
| F8 | Final 8 | Leaving while an appeal is open | The deletion page says first what goes, what stays and what is possible afterwards; leaving is never prevented | Record without a name: 90 days | Migration 24 | IMPLEMENTED BUT NOT ACTIVATED | Question 24 |

## Decisions that replaced earlier ones

| Earlier | Now | Decided |
|---|---|---|
| Comments wait for approval | Public at once, checked afterwards | 10 December |
| Every kind of reaction once | One reaction per reader and work | 27 December |
| Reaction lists show names only | With the profile picture | 30 December |
| Thin line under links on hover (OD-06) | Scarlet words and icons, no line | 28 December |
| Returning header on listing pages only | On every reader page | 28 December |
| Every heading at normal weight | Semi-bold on account pages below 1024 px | 30 December |
| Deleting one’s comment removes the replies | Replies of others stay; only the administrator’s removal takes them | 30 December |
| Privacy requests pointed out after 30 days | After 7, 14 and 21 days | 30 December |
| Kept words for as long as the account | 90 days, longer while a case is open | 30 December |
| Providers named in the policy | Groups in the policy, names in the owner’s list | 30 December |
| Backups end after 30 and 90 days | The newest copy that works stays beyond that | 30 December |
| A compact footer everywhere | Only between chapters of manga | 25 and 28 December |
| Unconfirmed registrations stay for ever | They end after 30 days (E1) | 30 December, evening |
| The email about a refused registration names the suspension | Neutral words only | 30 December, evening |
| Emails and decisions made after a backup are lost with it | Put right from the list; unknown choices mean no emails | 30 December, evening |
| Cover proportions open | 4:3 | 30 December, evening |
| Contact hidden from guests | Visible to all; used by signed-in readers | 28 December |

## The migrations and what depends on them

| Migration | For | Needs first |
|---|---|---|
| 17 home favourites | The author’s favourites on the home page | 16 |
| 18 work completion | Finished works | 17 |
| 19 one reaction | One reaction per reader and work | 18 |
| 20 reaction names | Who reacted, with pictures | 19 |
| 21 reader messages | Notifications, emails waiting, the regular job | 20 |
| 22 policies and Terms | Versions, acceptance | 21 |
| 23 countries and devices | Daily totals | 22 |
| 24 moderation | Reports, signs, five levels, appeals | 23 |
| 25 support | Requests, numbers, pictures, limits | 24 |
| 26 retention | Deletion of old records, switched off | 25 |
| 27 age and left threads | Decisions 12, 16, 18 | 26 |
| 28 addresses kept back | Decisions 14, 19; off without its key | 27 |
| 29 recovery | Decisions 5, 13 | 28 |
| 30 periods | Decisions 4, 6, 8, 9, 10, 15 | 29 |
| 31 final corrections | Unconfirmed registrations, the age of every new account, recovery of choices and decisions | 30 |
| 32 review corrections | The ten findings of the independent review (2026-12-30) the five of the second and the six of the third one; no new function for readers. In one go with 29 to 31 | 31 |
| 33 recovery notes | RECOVER-03: a deletion is noted outside before the reader is told. In one go with 29 to 32 | 32 |

Numbers that several places use have one source: `src/config/policy-values.ts`, compared with the database, the
messages and both languages of the policies by `tests/unit/policy-values.test.ts`.
