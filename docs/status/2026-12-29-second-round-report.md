# Second round after the four batches: report (2026-12-29)

Phase 7, P7-8 B. Built and tested on this computer only. **Not pushed, merged, deployed or accepted. Migrations 17 to 26 are not
applied. No email was sent. Nothing real was read, changed or deleted.** Retention stays switched off.

## 1. What was done

| Decision (owner, 2026-12-29) | Result |
|---|---|
| Consolidated review | `docs/status/2026-12-29-consolidated-review.md` |
| +1.2 KB of script on reading pages, as a specific exception | Recorded (PERF-06): section 2 |
| Headings in the normal weight for every reader page | Section 3 |
| Open help requests without news | Section 4 |

## 2. Scripts

Compressed scripts of a work page; the same tool, data and computer for all three versions:

| Reader | Before the four batches | After them | Now | Limit |
|---|---|---|---|---|
| Visitor | 161,763 B | 162,984 B | **162,983 B** | 164,352 B: **1,369 B left** |
| Signed-in reader (comments ready to use) | 169,980 B | 171,724 B | **171,376 B** | The limit is measured for visitors, as before |

Home 158,464 B or 159,613 B (depending on what it prefetches), lists 159,613 B, search 159,902 B. Style sheets 27,174 B (before 27,198 B).
The limit test in the signed-in run passes; its strictest page had about 1 KB left on 28 December.

**A correction.** The last report named the report form as one reason for the extra 1.2 KB. That was wrong for visitors: comparing the
files shows that nearly all of it is the returning header, which is now on reading pages too, as you decided. The report form
only ever loaded for signed-in readers. It is now fetched when a reader presses Report, which saves them 348 B. Making the header smaller would mean giving up behaviour you approved, so I left it. No limit was
changed and no unrelated script was added.

## 3. Headings

Every heading on the reader pages, account pages, notices, policies, help and dialogs is Gelasio with Noto Serif Devanagari in the
normal weight. Measured before and after in both languages, both themes and on phone, tablet and computer; twelve
places changed. Two tests now check the headings, on public and on account pages. The reading typography did not change.

**One difference from an approved picture:** the page headings of the phone account (such as "Edit profile") were semi-bold there.
The reader's name on the account stays semi-bold.

## 4. Open help requests

- After **30 days** without a new message the Studio's Support page shows a reminder, after **60 days** "please review it", after
  **90 days** "decide whether to close it" in red, on top of the reminders. The number beside Support in the menu is marked as urgent then.
- Only the administrator closes. The sender is told and has 14 days to write back. "Keep it open" is quiet for 30 days.
- Privacy, safety, copyright and appeal requests carry a note to look at each one individually.
- **Nothing closes, reminds by email or deletes by itself.** The page works it out when it is opened.
- The 12 months count from the final closure. After a reopening they count from the next one. Before, the site had counted
  from the day of the answer, 14 days too early.
- Found and corrected on the way: saving the form of a request that had already closed by itself told the sender again.
- Both policies and the account's help page say this in English and Nepali. Migrations 25 and 26 were changed before their
  first use (new checksums in `docs/security/migrations-21-26-review.md`).

## 5. Tests

| Tests | Result |
|---|---|
| Unit | 1,045 passed; types, lint, format and coverage pass |
| Database | 1,460 passed on a fresh database with migrations 1 to 26 |
| Signed-in, Chromium, all files | 291 passed, 0 failed |
| Public, Chromium, computer and phone | 414 passed, 0 failed (38 not meant for these devices) |
| Public, Firefox | Passed, except 2 crashes of the test browser during accessibility scans (known) |
| Public, WebKit | The header tests pass, **also the Safari header fault corrected last time**. See below |

- **WebKit on Windows** failed more often than on 28 December (41 tests, 17 of them the same as then). Repeated with
  a longer time limit, all but four of the new ones passed. Those four fail just as often on the version before this
  round (9 of 12 tries, now 10 of 12). The cause is the known late start of scripts in this browser on this laptop (OI-S25), not a change
  of this round. **Open, not passed:** it needs a real iPhone.
- **Firefox:** the crashes are findings 7, 11, 12 and 13, open as before.
- Three help tests failed at first because my test database was running, which they must not have. Without it they pass in all four
  browsers.
- The signed-in tests were not repeated in Firefox and WebKit in this round.

Pictures: `P7-8 B consolidated review 2026-12-29 (fabricated data)` in the evidence folder outside the repository: 168 pages, 18 Studio pages,
4 overview sheets, and the consolidated review as a page for the browser (`review.html`).

## 6. Still open

The wording, the policy questions and the design differences are in the consolidated review, with proposals. The known Firefox
findings and the Tab key in WebKit on Windows stay open, not passed. Phase 8 has not begun.
