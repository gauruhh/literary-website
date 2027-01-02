# Phase 7 completion: P7-6 C to P7-8 A, and P7-8 B prepared

**For the owner's artistic review. Artistic acceptance (P7-8 B) is not granted: it is the owner's decision.**
Authority: the owner's authorisation of 2026-12-26 (`docs/plans/phase-7-plan.md`, section 9b).

## 1. Summary

- Everything authorised for Phase 7 is built: the reader's system screens, sign-in and registration, the reader's
  account, the whole Author Studio, and the complete review.
- Nothing was merged, deployed or bought, and no migration was applied. Only test files on GitHub that you allowed me
  to remove were deleted (`docs/status/2026-12-27-ci-storage-report.md`). No dependency was added. No existing work was read or modified; all test content is fabricated.
- The review found one serious old fault and corrected it: after the browser's Back button, the editor could open an
  **older version of a text** (section 6).
- Test results: section 5. What stays open: section 9. What needs your decision: section 10.

## 2. Status

| Batch | State |
|---|---|
| P7-6 C System screens | Built |
| P7-7 A Sign-in, registration, password recovery | Built |
| P7-7 B Reader's account, pictures beside comments | Built |
| P7-7 C Dashboard · P7-7 D Works and new work | Built |
| P7-7 E Editor, focus mode, cover upload | Built |
| P7-7 F Collections, media, manga, comments, analytics, Trash, admin sign-in | Built |
| P7-8 A Complete review | Done |
| P7-8 B Artistic acceptance | **Prepared; waits for you** |

## 3. What was built

**For readers**
- *System screens:* the missing page with an open book and the brand mark, errors with "Try again", quiet loading,
  one style of confirmation question, messages when the connection is lost, a manga or PDF page that can be tried again.
- *Accounts:* a short literary introduction on wide screens and one compact column on phones; show and hide password;
  the email stays after a refused sign-in; a way to ask for the confirmation email again; "Continue as guest"; the work
  you came from is kept through every step, and when the language is switched. The forms work without JavaScript.
- *Reader's account:* five pages (Profile, Preferences, Protected works, Security, Privacy) with one navigation;
  on phones and tablets rebuilt after your approved picture (section 3a).
- *Comments:* the reader's picture or first letter. No public profiles, no email address, and no
  account number in any page.

**For you, in the Author Studio**
- *Dashboard:* welcome, quick create, counts, continue writing, recently published, favourites, readership, activity.
- *Works:* search, filters, order, a table on wide screens and cards on phones, all actions in one menu.
- *New work:* five clear choices, a suggested web address, a private draft.
- *Editor:* the text first; everything else in tabs; an icon toolbar; focus mode; the cover is chosen, previewed and
  uploaded in the work itself.
- *Media:* pictures in a grid, a page for each file with where it is used; only a file that nothing uses can be deleted.
- *Collections, manga, comments, analytics, Trash, preview, sign-in:* the same design.

**Your four visual remarks and the covers**
- VIS-01: long "Continue reading" labels take two lines. VIS-02: the phone footer shows three and two links.
- VIS-03: less empty space at the opening of a work. VIS-04: a larger chapter list beside the text.
- HOME-10: cover tiles are now 4:3 instead of 16:10, compared with fabricated artwork. This is my judgement: you may
  prefer the other.

## 3a. The phone account, after your approved picture

| Page | Now |
|---|---|
| Account | One round picture with the camera on it, name, "Reader account", Edit profile, four full-width rows with separators, Sign out alone in red. No form, no email address, nothing twice |
| Edit profile | Picture with Change picture and Remove, the name with its label, Save changes, Cancel. A chosen picture is only *shown* until you save |
| Preferences | Language and theme ("System default", Light, Dark) as rows, the chosen one marked at the right; Save changes |
| Protected works | Only what the reader can open now: whole cover, title, form, language, chapters, Continue or Start reading |
| Security | Email address, and the password form behind "Change password" |
| Privacy | Profile visibility, Your data, Delete account; the deletion is red, heading included, and still asks for the password |

**Your review of 2026-12-27:** the visual direction, the picture of about 164 px, the spacing, the rows and the edit
page are approved. Your wording and colour changes are made in both languages. "Saved." is now read out reliably by
design, also after a change of language, when a new page opens and its notice takes the focus (listening with a real
screen reader is still a person's check). **Protected works:** visually reviewed and
approved by you on 2026-12-27.

**How it behaves**
- Name and picture are saved together, with one request however often the button is pressed. A refused, failed or
  offline save keeps both as entered. Removing the picture asks first.
- Leaving with unsaved changes asks. The browser's own Back button cannot be stopped; pressing Forward brings the
  entries back.
- A new picture shows at once in the header, the account and the edit page, and beside comments within a minute.
- Computers keep the accepted layout. Three small things came along: Save changes and Cancel, the password form behind
  its button, and the new icons.
- No access rule, storage rule or database file was changed. The server still makes its own small picture without
  location or camera details.

**What still differs from your picture**
- The header is the accepted one: the placeholder ring (the original smiley file is not in the project), three-line
  menu icon and preview line.
- Red and dark brown are the site's approved colours, slightly brighter and darker than in the picture. The camera
  circle is the site's sand colour. The padlock is the site's own, with a keyhole.
- The side margins are 17 px, in line with the header; the picture has about 24 px.
- Pictures are stored at 256 px, so a very sharp phone shows the 164 px picture slightly soft.
- The letters depend on the phone's system font.

## 3b. Reactions and comments, after your approved pictures (2026-12-27)

**What a reader sees now**
- *Totals:* up to three overlapping emojis and the number on the left, "3 comments" on the right. Nothing for zero.
- *Toolbar:* heart, Like and an arrow; a bubble and Comment. Two equal halves.
- *Choosing:* a press gives Love. Resting the mouse, holding a finger down, or the arrow opens the five emojis. Another
  one replaces the first; the active one again removes it.
- *Once chosen:* only the emoji, a little larger, and the arrow. The toolbar keeps its size. Removing it brings the
  heart and Like back. The name is still read out by screen readers.
- *Who reacted:* a press on the totals opens the list: a sheet from the bottom on phones (pull it down to close), a box
  in the middle on wider screens. Filters with real numbers, pictures or first letters, names, 20 at a time. No visible
  heading, no profile links.
- *Writing:* one line with the reader's picture. It opens into a writing area with a counter, Post, Cancel and the
  guidelines behind a small arrow. Words stay after any failure, and also when the session has ended and the reader
  signs in again.
- *Visitors* read everything and see the totals. Every way of taking part, and the totals, open the existing sign-in
  question, which leads back to the same work.

**"Please fill out this field"**
- Cause: the empty field was marked as required. Chromium then shows this hint when the mouse only *rests* on the field.
  Nothing was being sent.
- Corrected in the comment, reply, edit and report forms. The Post button waits for words, the server still checks
  everything, and every message stands beside the form.

**One reaction per reader: what is certain today**
- The website ends with one, also with quick presses and with two windows (tested).
- The database today still allows several, if somebody bypasses the website. **Migration 19** closes this.
- One existing reader has several reactions on one work, from before this rule. I did not touch them. They change only
  when that reader reacts there again.

**Who can see names**
- Only signed-in readers who may read the work; checked by the database at every request. This needs **migration 20**.
- Until you apply it, the list opens with the filters and numbers and says "The names cannot be shown yet."
- Before reacting, every signed-in reader sees: "Signed-in readers can see your name and reaction."
- Reactions given before migration 20 are never named; the list says that they are only counted.

**What differs from your pictures**
- The note about names is one short line under the toolbar; your pictures do not have it, your text asks
  for it.
- Dates stay in the accepted form ("26 Dec 2026") instead of "2h", and "Show all comments" keeps its accepted wording.
- On computers the close button stands in the row of the filters, because there is no heading above them.
- A visitor's Like opens the sign-in question at once, without the five emojis: visitors download no script for this.
- Emojis are drawn by each device, so they look different on Windows, Apple and Android.

## 4. Pictures

Saved on your laptop, outside the project, in `Phase 7 design evidence\P7-8 final review 2026-12-26 (fabricated data)`:
- `sheet …`: every page of a group in one picture (public, reading, forms, account, studio), for computer and phone,
  light and dark, Nepali and English;
- `before and after …`: the same pages before (ff425df) and now;
- one folder for each group with every page at full size (208 pictures).

Reactions and comments are in `Phase 7 design evidence\P7-8 reactions and comments 2026-12-27 (fabricated data)`:
- `reference and built …`: your pictures beside the built ones;
- `sheet …`: every state on phones and computers, light and dark, English and Nepali; before and after.

The phone account is in `Phase 7 design evidence\P7-8 account redesign 2026-12-26 (fabricated data)`:
- `reference and built.png`: your picture beside the built pages at 390 px;
- `sheet …`: the six pages on a phone, light and dark, English and Nepali; before and after; computer before and after;
- `before` (35 pictures) and `after` (42 pictures) at full size.

## 5. Tests

The final build (81ab050), in CI. Every test has a result:

| Check | Passed | Failed | Skipped |
|---|---|---|---|
| Types, lint, format | clean | | |
| Unit tests | 887 | 0 | 0 |
| Database tests | 1,047 | 0 | 0 |
| Public site, three browsers | 544 | 0 | 88 |
| Signed-in journeys, Chromium and WebKit | 355 | 0 | 8 |
| Signed-in journeys, Firefox | 109 (18 and 91) | 3 (known, open) | 3 |
| Design review | 268 | 0 | 0 |

The design review scanned 240 page states and 92 specimens: no accessibility finding, no overflow.

**The three Firefox failures** are findings 7, 12 and 13. They are not hidden and not counted as passed.

**The build before it (f4b03a8)** had 12 failures in the signed-in journeys: the three known ones and nine new ones with
five causes, all corrected in 81ab050:
- a box compared before and after the page scrolled (test);
- two older tests expected an empty comment list, which is not drawn any more (test);
- the contrast scan ran during the 180 ms opening of the list (test);
- a long press that Firefox read once in a movement: most likely a slow test (corrected; it now also checks that the
  choice stays closed after a tap);
- the page a visitor receives named an unused mark, `data-own`, without any value (site, corrected; no personal data).

The skipped tests belong to one browser or one environment only, as before. No check was removed.

## 6. Faults found and corrected in the review

| Fault | Effect | Corrected |
|---|---|---|
| Back to the editor showed the draft as first opened | Old text, then a false "changed in another window"; the newer words could be given up by mistake. Possibly what happened in OI-43; not provable | 08dbda1 |
| A page refresh while saving failed | The editor was locked behind a question | 08dbda1 |
| A wrong address under the account or the Studio | A blank page | c9abf03 |
| A refused or unsent Studio form | Typed answers lost, or the whole page replaced | 963f81d |
| Manga pages in the media library | Shown as "not used" (they could not be deleted all the same) | 9c80516 |
| A PDF uploaded from a chapter's page | Would have failed on the deployed site | 9c80516 |
| Unlocking a protected chapter | Opened the work instead of the chapter | 2d30b4e |
| Replacing the account picture | The header kept the old one until a reload | with the phone account |
| Escape in focus mode; lost messages; very long words; stray dots | Small | 09669aa, c186e30, ba8111a, f8ce940 |

## 7. Performance, accessibility and security

- **Scripts** (compressed, limit 164,352 B): measured on the laptop, before and after the reactions and comments: a work
  158,333 → 158,245 B, a chapter 158,358 → 158,271 B; home, catalogues and search unchanged. Signed-in readers load
  their controls separately, and the list of who reacted only when they open it.
- **Accessibility:** WCAG 2.2 AA rules checked automatically on every page and state, keyboard and focus included.
  Listening with a screen reader is still to be done by a person (release gate).
- **Security:** no access rule of the database was changed; two prepared migrations wait for you. Every new server action
  checks who is asking (for the Studio: the administrator's session and two-step sign-in) and validates its input. No
  secret or service key is in reader code. An independent review of the code found no security or privacy fault; it was
  made before the phone account and the reactions, which I reviewed myself.

## 8. Branches, Backup and storage

- Everything is on `design/p7-author-studio` (draft PR #23). It contains #20, #21 and #22. Nothing is merged.
- Backup: the last successful one before the pushes is of 26 December 2026, 00:23 UTC. No new original was uploaded since
  the last Backup with originals (25 December).
- Storage on GitHub: about 85 MB of 300 MB after the last push, 29 MB of it Backups.

## 9. Open faults and limits

- **Firefox findings 7, 11, 12 and 13 stay open.** Playwright's Firefox crashes when axe's ARIA rules run under its
  test runner; without the scan the same steps pass. Why the browser crashes is not known. A manual check in the normal
  Firefox stays a release gate.
- Without JavaScript, a refused form is refused correctly but the sentence that explains it is not shown (Next.js).
- A wrong address under the account or the Studio shows the right page with status 200 instead of 404.
- One word longer than a phone's line inside a poem widens the page: your line is never broken for you.
- PDF blocking time (PDF-07) and the intermittent tests OI-28, OI-S1, OI-S6 are watched.
- Built and waiting for a migration you have not applied: home favourites (17), completion status (18), one reaction
  kept by the database (19) and the names of who reacted (20).
- A reader's name in the reaction list cannot be hidden by you one by one, as a comment can (migration review, N2).

## 10. Decisions for you

1. **P7-8 B:** accept the design, or name what should change. Of the phone account, only Protected works is left to
   review.
2. **Migrations 17 to 20:** when to apply them (each with a Backup before and after). 19 (one reaction) and 20 (names of
   who reacted) are independent of 17 and 18; 19 goes before 20.
3. **A small new migration** so that the database itself refuses to delete a picture inside a text. Recommended, not
   prepared. Until then the application checks before every deletion.
4. **Cover tiles:** 4:3 (now) or 16:10.
5. **Artwork and words only you can give:** the original smiley file, the site's name, the About text, privacy and terms,
   and the Nepali wording (419 lines in `docs/i18n/ne-ui-review.md`).
6. **Changing the email address of an account** is not built: it needs new email templates and hosted settings.
7. **Integration:** the draft PRs build on each other (#20, #21, #22, #23); #23 contains them all. Recommended after
   your acceptance: one squash merge of #23 into `develop`, the others closed, every branch kept.

## 11. Phase 8 readiness

Phase 8 can start after your acceptance and the merge. Its first work: the manual checks (Firefox, screen readers, real
phones), the hosted journeys (registration, protected reading, media), then email, hosting, monitoring and caching
(checklist, section 10). The site is **not** ready for launch: every release gate is still open.
