# Sixth independent review: five findings and correction 8

2 January 2027, for the owner. **Nothing was pushed, merged, deployed, applied to the real database, switched on, bought or sent.** Your works
were not touched. Phase 7 is not accepted.

## In short

- **Codex was right in all five points.** I repeated each one with made-up data before I changed anything. All five are corrected.
- **Correction 8 is now proven,** not only read in the code: I asked the database the way the real website does, with Supabase's own protection
  active. The pushed version is refused, the corrected one works.
- **The three tests that were red on GitHub, and the 11 behind them, pass here in Chromium and Firefox.** In WebKit 7 of the 20 tests of these files
  passed; for the other 13 this laptop has too little memory. GitHub has to show those.
- **I made a mistake earlier with your local review database** and have put it right (section 4).
- **Everything for a seventh testing push is ready. It needs your permission.**

## 1. The five findings

| | What was wrong | How I repeated it | Now |
|---|---|---|---|
| **R1** high | The storage place confirms "list number 2 has arrived". It did not say **whose** list. After a restore two databases can have the same number, so the confirmation of one could close an open deletion of the other | Two restored databases on a real PostgreSQL: the other one's confirmation set "1 open" to "0 open" | A confirmation names its database. A foreign one is answered with "no" and changes nothing |
| **R2** high | After a loss, a small note that says "list 9 was written" was taken as if list 9 were there. An older list was then given out as number 9 | Codex's example, in the script's own tests | It counts only what is really there. If a list is missing, it stops and says which |
| **R3** high | If you choose the restored database, a **later** list of the old one hid an **earlier** deletion that only the old one had noted. It could have come back | The same way | Each deletion from before the separation is taken over; the script says what it took and what it left out |
| **R4** medium | When an account is deleted, one rare answer of the database means "I do not know whether it happened". We told the reader "not deleted" | Six new tests with such answers, all red | Only answers that surely mean "no" count as no. Everything else says "we could not confirm it", and the check continues |
| **R5** low | The database accepted a list with version `"3"` as a text, the website did not | On a real PostgreSQL | Only the number 3, on both sides |

**One decision for Codex to look at (R3):** some deletions were noted between the backup and the old database's next list. Nobody can know whether they came
before or after the restore. I take them over, because a reader wanted them gone, and the script says so. It happens only after you have
chosen a database by hand.

## 2. Correction 8, through the real way

| Version | The website asks for the full list |
|---|---|
| Pushed (`fa38313`) | **Refused:** `21000 UPDATE requires a WHERE clause` |
| Corrected | Written, sent and confirmed |

A new test, `recovery-api.spec.ts`, does this on every run: first it makes sure that the protection is active, then a changed list, an unchanged one,
the storage place away (the job reports an error, 503), the next try, and a foreign confirmation. With the old version put back it is red, with the
same message as above. Logs contain only the step and a code.

The website's server now also writes such a code when something fails. Before, it was silent.

## 3. What was checked

One check after another, with made-up data, on test databases of my own.

| Check | Result |
|---|---|
| New tests before the corrections | 13 unit tests and 3 database files red, as they should be |
| All unit tests | 1,198 passed |
| All database tests | 2,013 passed |
| Each correction taken out again, one at a time, R1 to R5 and 8 and the earlier ones | Every one is noticed |
| Whole restores, a lost database, databases restored from restored ones | 232 of 232 |
| Two connections at once; the list there and back | Passed |
| From today's state of the real project (migration 16) to 33, then an old backup put back | Passed, no row lost |
| 19,233 altered lists | The database accepts none that the website refuses |
| Types, code rules, format, build of the website | Passed |
| Chromium: sign-in, account deletion, comments and notices, help, recovery | 29 of 29 |
| Firefox: account deletion, comments and notices, help, recovery | 20 of 20 |
| **WebKit: the same 20** | **7 passed, 13 not shown.** First all failed at sign-in. The cause was the laptop: 150 to 200 MB of free memory, and the browser needed 41 seconds before it began with a page. With more time 7 passed; then I stopped |

- **A test was too quick:** it pressed "Like" before the page knew that the reader is signed in. It now waits for that. This makes it stricter, not weaker.
- **Codex's remark about an interrupted upgrade:** the check now proves first that the upgrade was really in the middle. Passed.
- **Known and harmless:** in 430 altered lists with invented words for a state, the website says yes and the database no. The database decides, and it never
  writes such words.
- **Not run here:** design review, public pages in three browsers, speed. The seventh push runs them.

## 4. My mistake with your review database

On 31 December a small tool of mine stopped your local review database (port 54322). The pages still opened, so I wrongly reported that the review site was fine.

- After you allowed it, I confirmed that it was the right database, made a safety copy and started it again, unchanged.
- It has the same 5 made-up accounts, 7 works, 5 comments and 4 reactions, and answers now.
- Three old tools could stop it; they now refuse to run. Every database command of my kit passes a guard that knows the names of my
  test databases only. I tried it with your review database and a Supabase address: refused.

## 5. What remains before the seventh testing push

| | |
|---|---|
| **Your permission** | **The only thing missing** |
| Backup less than 24 hours old | Yes, until 2 January, 01:29 UTC (12:29 in Sydney). After that the next nightly Backup, or one by hand, has to succeed first |
| Storage on GitHub | 103 of 300 MB; at most 127 after the push |
| Originals | None may have been uploaded since the last Backup with originals. **Please tell me if you uploaded any** |
| Content of the push | Four local commits: correction 8, its report, these corrections, this report. No design, wording or function changes |

**What the push has to show:** the three red tests and the 11 behind them in all three browsers, WebKit above all; the new test; the design review; the database run.
The ordinary Firefox 162 stays red on purpose.

## 6. What stays open after that

- **Migrations 17 to 33: still on hold.** 17 to 31 are unchanged. 32 and 33 are new versions that Codex has not seen. They belong together, in one go.
- **Before they are applied for real:** a fresh Backup with originals, a quiet time without readers, and deletion by period switched off.
- **RECOVER-03** (a real storage place) is open and blocks the launch, as before. So do the checks on the real project, email, hosting, the professional review of the
  policies, Firefox 163 stable, real phones and screen readers, and your own texts.

## 7. What I need from you

1. **May I make one seventh push, for testing only?** I recommend it.
2. **After it, should I prepare a package for Codex** with the new versions of 32 and 33? I recommend that too.

## For the record

- Commits, only on this laptop: `46f47a0`, `6865cb8`, `83eeca8`, and the one with this report.
- SHA-256 of 32: `83170c8d4e0bf9263de20e0c086b3d4582999f0685e47598393d862ceb2ad3f0` (Codex saw `df240ef2…dd70`).
- SHA-256 of 33: `10a6af2980ee6e4c27815f8a4133909e2e5954ea4be278c7a12e8c2887d4cfa7` (Codex saw `eb4412e7…88ae`).
- Changed on the website's side: `profile-actions.ts`, `copy.ts`, `notes.ts`. For operations: `open-list-copy.mjs`, runbook section 5 E. Decision: ADR-052.
- In WebKit only my copy of the tests had longer time limits; the repository's are unchanged.
