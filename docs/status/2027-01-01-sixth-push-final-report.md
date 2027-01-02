# Final artistic approval and the sixth push

1 January 2027, for the owner. One push was made, `fa38313`, to draft PR #23. **Nothing was merged, deployed, applied to the real database,
switched on, bought or sent.** Your works were not touched. Phase 7 is not accepted.

## In short

- **Your artistic decisions are recorded, and the Author Studio is called Gauruh,** with your smile logo and favicon.
- **GitHub found one real fault,** in migrations 32 and 33. Because of it three tests are red in every browser.
- **The fault:** on the real project, the full list of deletions could never have been sent to the storage place outside. Nobody would have been
  harmed yet, because neither migration is applied anywhere.
- **It is corrected, but only on this laptop.** Only another push can prove it. I have not made one.
- **Phase 7 and migrations 32 and 33 are therefore not ready yet.**

## 1. What is done

| You asked for | State |
|---|---|
| About page | Both sentences were already there, word for word as you approved. Nothing changed |
| The two messages after a deletion; Privacy Policy, section 6 | Approved as they are. Nothing changed |
| Author Studio | "Untitled" and the dotted ring are gone. Smile logo, favicon, and "Dashboard · Author studio · Gauruh" in the tab. Same size and place, in light and dark, from 320 to 1440 px |
| Approvals recorded | Master checklist 3.20, design guide, plan and the private checklist. V1 is frozen; new ideas go to V1.1 |
| The seven corrections checked before the push | Yes: in full this morning. Since then only tests changed in that area. See "For the record" |
| One sixth push | Made after every condition was met. Used |
| All GitHub runs read | All eight, below |
| Package for Codex | Made from the pushed version |

**Two small things I found on the way and corrected before the push:**

- The dashboard's own tab never showed the site's name, only "Dashboard".
- The new deletion test expected a word that the sign-in library never passes on. The website was right, the test was wrong.

**For you to know:** a work without a title is still called "Untitled" in the Studio. That is the ordinary word, not the old name. And if your authenticator
app says "Untitled admin", it keeps that name; your codes stay valid, and you can rename it there.

## 2. GitHub, every workflow (`fa38313`)

| Workflow | Result |
|---|---|
| [Types, code rules, unit tests, production build, public pages in three browsers, accessibility](https://github.com/gauruhh/literary-website/actions/runs/53065706245) | **Passed.** 798 browser tests; 110 belong to other browsers |
| [Database](https://github.com/gauruhh/literary-website/actions/runs/53065706204) | **Passed.** 1,997 rules, two connections at once, and the list of deletions there and back |
| [Backup and restore](https://github.com/gauruhh/literary-website/actions/runs/53065749944) | **Passed** |
| [Recovery rehearsal](https://github.com/gauruhh/literary-website/actions/runs/53065706414) | **Passed.** Its hosted part is skipped on purpose |
| [Repository guard](https://github.com/gauruhh/literary-website/actions/runs/53065706221) | **Passed** |
| [Signed in, three browsers](https://github.com/gauruhh/literary-website/actions/runs/53065706240) | **Failed.** Chromium and WebKit: 404 passed, 6 failed, 22 not run. Firefox: 113 passed, 3 failed, 11 not run |
| [Design review](https://github.com/gauruhh/literary-website/actions/runs/53065699652) | **Failed, by the same three tests.** The design itself: 348 page states, 0 accessibility findings, 0 too wide |
| [Ordinary Firefox](https://github.com/gauruhh/literary-website/actions/runs/53065706241) | Firefox 163 (test version): 125 tries, **0 crashes**. Firefox 162: red, as always; its fault is corrected in 163 |

- **The new account deletion check passed** in all three browsers: the real sign-in service gives exactly the answer we rely on.
- **Speed:** the largest reading page has 163,345 bytes of script; the limit is 164,352. No limit was changed.
- **Not run:** in each browser the 11 tests that come after the three failures: notices, replies by email, help requests and two deletion messages. They passed in the
  fifth push, but nobody has seen them pass on this version.
- No test was weakened, skipped or repeated until it was green.

## 3. Remaining faults

**One real fault, corrected here, not yet proven on GitHub:**

| | |
|---|---|
| **What** | The function that writes the full list of deletions changes a row without naming it. Supabase refuses that for every request of the website |
| **What it would have meant** | The full list would never have arrived outside. The small notes about single deletions do arrive, and the daily list on GitHub is written another way. But what only the full list knows, such as who switched reply emails off, would have been up to a day old after a complete loss |
| **Why nobody saw it** | The protection is only active for requests of the website, not in our database tests. And until this week the website did not say when the list failed. **Correction 5, from Codex's review, made it speak** |
| **How sure am I?** | I read it in the code, and checked (only by looking) that your real project has this protection. I could not repeat it on the laptop, which does not have it |
| **Correction** | Three places in migrations 32 and 33, and a new test that searches all 366 database functions for the same fault. No other one that the website uses has it |

Could something else be hidden behind it? Possible: on GitHub the list has never arrived this way. The next run shows it.

**Known and unchanged, block nothing:** OI-S31, PDF-07, OI-S19, OI-S21, OI-S25.

## 4. Is Phase 7 ready to be accepted?

**Not yet.** Design, wording, public pages, accessibility, speed and build: yes. Still missing:

1. A run on GitHub in which the three red tests and the 11 behind them pass.
2. Codex's independent review.

## 5. Are migrations 17 to 33 ready?

| | |
|---|---|
| 17 to 31 | Unchanged. No fault known. They go together with the next two |
| **32 and 33** | **Hold.** The pushed versions have the fault above. The corrected ones pass the 438 database tests around them, but not yet GitHub and Codex |
| The real project | Still at 16. Nothing was applied |

## 6. What is left for Phase 8

1. Backup, then migrations 17 to 33, applied by you, and checks on the real project.
2. **RECOVER-03** (blocks the launch): a real storage place, and one rehearsal with a lost database.
3. Hosting, domain, email, the regular job. Only then: deleting by period and statistics, each with your yes.
4. The professional review of the policies, and a check that the real periods are those in the text.
5. Firefox 163, stable; real phones; screen readers.
6. Your own texts in place of the placeholders, and your permission to launch.

## 7. The package for Codex

`C:\Users\<you>\Projects\Gauruh Codex review after the sixth push.zip` (the exact place is in my message).

- It is made from the pushed version, with GitHub's results, the checksums and all seven corrections, as you asked.
- The fault and its correction are in a folder of their own, `found after the push`, so that Codex does not have to find it again.

## 8. What I need from you

1. **May I make a seventh push, for testing only?** I recommend it. It brings the correction and its tests, nothing else.
2. **When should Codex begin?** I recommend after that push, with a new package. Otherwise it reviews two migrations that will change.
3. **May I run the long checks again on this laptop?** Claude Code stopped them because memory was short, and I have not started them again. It would help if other
   programs were closed.

## For the record

- Pushed: `4c7c4e3` to `fa38313`. Only on this laptop: `46f47a0` (the correction) and the commit with this report.
- Checksums, **pushed**: 32 `8603a2cd1fb379cbdec2f6b51dbd49a31978631d7ec0af9eff8a40afd68cb4a5`, 33 `2f4ac35db092ad33684cc7d6dd1ffa0cd1d1609715330a015c2b0468f4d4d225`.
- Checksums, **corrected**: 32 `df240ef25ed7d6fe6dea79860bcbc158161637e7aa6728b42df5c569e8b5dd70`, 33 `eb4412e73b6746b3a31078f44ca6b60bc63d4f5c7b4211df0f6bfa0b280c88ae`.
- Checked here before the push: 1,171 unit tests, types, code rules, format, the production build, and the sign-in, Studio, deletion, recovery and branding tests in the
  browser. After the correction: 1,173 unit tests and 438 database tests.
- The long checks (whole restores, a lost database, each correction taken out at a time) ran in full on `168061d`. Since then, in that area, only three test files had
  changed before the push.
- In one of them (`scen2.sh`) a folder was missing, so its check "an upgrade that is broken off leaves nothing behind" had tested nothing. Corrected in the script, not run again yet.
- Storage on GitHub: 70.5 of 300 MB. Last Backup: 1 January, 01:29 UTC.
