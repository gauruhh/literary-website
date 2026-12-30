# Third review, third GitHub test run, and what is left before Version 1

31 December 2026, for the owner. **One push was made, for testing only** (`37b7179`, draft pull request
[#23](https://github.com/gauruhh/literary-website/pull/23), 16 commits). Nothing was merged, deployed, applied to the real database, sent,
bought, switched on or deleted. Phase 7 is not accepted and Phase 8 has not begun.

## In short

- **All six findings of the third review were right. All are corrected and tested.**
- **On GitHub, 6 of 8 runs are green.** For the first time in the three pushes the signed-in tests pass in **all three** browsers.
- **One real failure:** the two policy pages were slow in the newest WebKit (the engine of Safari). Cause found, **corrected on the laptop,
  not on GitHub yet.** The other red check is red on purpose (Firefox, part B).
- **The Firefox crash is explained and proven on GitHub:** it needs our accessibility scanner, which readers do not have.
- **RECOVER-03 still blocks the launch.** The recommendation is ready: one free storage account, about 0 USD a month.

## A. The six findings

| | Finding | Was it right? | Now |
|---|---|---|---|
| R1 | After a second restore, readers and requests could be deleted that had been confirmed in between | Yes | **Corrected.** What was in doubt stays in doubt through every later restore; three in a row tested |
| R2 | A restore could give visitors rights that nobody had, or switch deleting on again | Yes, and it went further: the new project's own default rights got in too | **Corrected.** Exactly the rights of before; if they are unknown, the copy stays closed until a person says so. Deleting is always off |
| R3 | The end of a period for help requests moved by up to a year | Yes | **Corrected.** The same days as in the old database |
| R4 | An incomplete list was accepted as whole | Yes | **Corrected.** Each of 18 missing parts is refused, and so is a receipt that names only the file |
| R5 | An older list could be chosen; an expired copy stopped the recovery | Yes | **Corrected** |
| R6 | A test script could change a database that was not made for testing | Yes | **Corrected.** Without a special mark it refuses before it writes anything |
| P1 | A changed summary or urgent reason of a policy was not noticed | Yes | **Corrected** |
| P2 | Policies had to come back word for word | Yes | **Corrected**, tested with Nepali, line ends and an urgent version |

The corrections are in migration 32 (not applied anywhere) and the recovery scripts. No finding was wrong.
**Nobody but me has looked at this last version.**

## B. Test results

| Check | First push | Second push | **Third push** |
|---|---|---|---|
| Repository guard | Passed | Passed | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52765297690) |
| Types, code rules, format, unit tests | 1,089 | 1,090 | [**1,114 passed**](https://github.com/gauruhh/literary-website/actions/runs/52765297472), production build too |
| Public pages, 3 browsers (904) | 10 failed, 9 at a second try | 1 failed, 2 at a second try | [**1 failed**](https://github.com/gauruhh/literary-website/actions/runs/52765297472), 793 passed at the first try, 110 for other browsers |
| Signed in, Chromium and WebKit | 2 failed | Passed, 422 | [**Passed, 424**](https://github.com/gauruhh/literary-website/actions/runs/52765297522), 10 for other browsers |
| Signed in, Firefox | 4 failed | 3 failed | [**Passed, 18 + 123**](https://github.com/gauruhh/literary-website/actions/runs/52765297522), 5 for other browsers |
| Database rules and permissions | 1,671 | 1,671 | [**1,846 passed**](https://github.com/gauruhh/literary-website/actions/runs/52765297582), and the three refusals of R6 |
| Restore from an encrypted backup | Failed | Passed | [**Passed**](https://github.com/gauruhh/literary-website/actions/runs/52765487654), now also with older backups |
| Recovery rehearsal | Passed | Passed | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52765297486); its hosted part is skipped on purpose |
| Design and accessibility review | 5 failed | Passed, 348 pages | [**Passed**](https://github.com/gauruhh/literary-website/actions/runs/52765282414), 348 pages clean, 308 tests |
| Ordinary Firefox | — | — | [162.0.2 **red on purpose**, 163 beta green](https://github.com/gauruhh/literary-website/actions/runs/52765297985) |

**The one failure: "On this page" in the policies, phone WebKit, 3 tries.** The new test browser that came with the Playwright update
is a newer WebKit. It measured the whole policy text again and again, because four layout grids lie inside each other. A press on a line
of the contents took about a second, and the test ran out of time. Readers with a coming Safari could have noticed a short pause.
Corrected (`16d8dd9`): 40 times faster, and not one of 7,680 measured positions moved, in three browsers. The test keeps every check; it
only waits now until the page is ready, like its neighbours. The tests of these pages passed 24 of 24 here. No other page has the fault; a story of
13,500 words is fine.

**Ordinary Firefox, 250 journeys on GitHub:**

| | Without the scanner (like a reader) | With the scanner |
|---|---|---|
| Firefox 162.0.2, today's version | **0 crashes in 60** | 50 in 60; a tiny page that is not ours: 5 in 5 |
| Firefox 163 beta | 0 in 60 | **0 in 65** |

It is a known fault of Firefox (Mozilla bug 2090055), corrected in version 163, planned for 8 January. Finding 11 (the author's
sign-in), never seen again before, follows the same pattern. After the Playwright update the original crash tests pass unchanged.

**Keyboard focus (OI-S28), corrected:** after signing in, the next Tab landed in the footer, in Firefox **and** Chromium. It starts at the
top now, in all three browsers, with a new test that passed on GitHub.

**Limits, not raised:** work page 163,317 B and chapter 163,345 B of script (limit 164,352), nothing added; largest content after 1.1 to
1.3 s. **Footer:** 2 + 2 + 2 at 320 and 390 px, both languages, normal and wide letters, three browsers (24 of 24). **Storage:** 64 of
300 MB. **Backup:** 30 December, 01:26 UTC, less than a day old at the push; no new original since the last originals Backup.

## C. Remaining genuine defects

| | What | Who notices | State |
|---|---|---|---|
| 1 | **RECOVER-03:** after a complete loss of the database, something deleted in the last minutes or hours can come back | A reader, in the worst case | **Blocks the launch** (part H) |
| 2 | The policy pages' pause (part B) | Readers with the newest Safari | Corrected here; GitHub has not seen it |
| 3 | PDF pages are busy for up to about 0.3 s while loading (PDF-07) | Hardly | Known, Phase 8 |
| 4 | The tab's title can be missing for 0.3 s after a reaction (OI-S19); an old list page can show again shortly after a restart (OI-S21) | Hardly | Known, minor |
| 5 | Tests that failed rarely and did not fail this time: OI-28, OI-S1, OI-S6, OI-S25, OI-S26, OI-S29 | — | Watched, not closed |

## D. What still blocks Phase 7

1. **Your artistic and wording approval**, also for the sentence on the About page and the Nepali words.
2. **A green GitHub run with the one correction** (part H, 1).
3. **Your word on Firefox** (part H, 4).

## E. What is left for Phase 8 and the launch

The full list, in order: `docs/plans/phase-8-activation-checklist.md`. The main steps: a Backup with originals, then migrations 17 to 32;
hosting and domain; the email provider and its records; the regular job; deleting after the periods; statistics; the storage for RECOVER-03 and one
rehearsal with it; the professional's answers (25 questions) and then the policies with a date; real phones, screen readers, Safari
and Firefox 163; your own texts and works in place of the placeholders; your permission to launch.

## F. Are migrations 17 to 32 technically ready?

**Yes, from a technical point of view, with conditions.** All 16 run in order on an empty database and over older ones with invented content;
1,846 rule checks, the function check and the comparison of the types pass on GitHub. Your real database still has 1 to 16 only (looked up,
read only). Conditions:

- you apply them, after a Backup with originals, in order; **29 to 32 on the same day without a stop**;
- the matching website goes online with them;
- applying them switches nothing on;
- the last version of migration 32 has been checked by its author only. I do not ask for another full review; a short look by
  Codex at `6456203` alone would close this.

## G. Does the website do what the policies say?

**Yes, for what is built, with one sentence to correct.** All periods agree with the database and the backup job; a test compares them on every run.
The policy already says honestly that something deleted shortly before a complete loss may come back. Four promises are true only after
Phase 8 switches them on: deleting after the periods, emails, the sealed copies outside, and the hosting place's log period.

**The sentence** (Privacy Policy, section 6, encrypted copies) leaves out two things that the list also holds, as numbers only: which
registrations are not confirmed, and when help requests were resolved or closed. Nothing was changed. My proposal:

> … they also say who switched reply emails off, which Terms were accepted, **which registrations are not yet confirmed, when help requests
> were resolved or closed,** what was decided about accounts, …
>
> … कुन सर्तहरू स्वीकार गरिए, **कुन दर्ता अझै पुष्टि भएका छैनन्, सहायता अनुरोध कहिले समाधान वा बन्द भए,** खाताबारे के निर्णय भयो, …

## H. Decisions that need you

1. **One more push, for one correction?** I recommend yes: two small local commits, the policy pages and these records. Without it one check
   stays red.
2. **RECOVER-03: may I build it for Backblaze B2, region EU?** I recommend yes. Expected cost 0 USD (first 10 GB always free). It is
   the only one of the two candidates with a key that can add files but not read or delete them. You would open the account in Phase 8; the steps
   are in `docs/plans/recovery-gap-solution.md`. Two points only you can settle: the region can never be changed later, and one sentence
   readers would see if the copy is late: *"Deleted. It may take a few minutes until this is also certain in our backups."*
3. **The sentence of part G:** yes, no, or your own words?
4. **Firefox:** do you accept that this is a fault of Firefox and not of the website? I recommend yes for Phase 7. For the launch, I
   put version 163 in place of the beta when it is out, and you look at the site once in an ordinary Firefox.
5. **Your artistic and wording approval** (part D, 1), whenever you are ready.
