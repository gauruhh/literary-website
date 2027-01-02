# The seventh push: final report

2 January 2027, for the owner. One push was made, `81cfd35`, to draft PR #23. **Nothing was merged, deployed, applied to the real database, switched
on, bought or sent.** Your works were not touched. Version 1 is frozen and nothing in it was redesigned. Phase 7 is not accepted; that is your decision.

## In short

- **Every required check on GitHub is green,** in Chromium, WebKit and Firefox.
- **The three tests that were red, and the 11 behind them, pass in all three browsers.** So do the 13 WebKit tests that this laptop could not show.
- **Correction 8 works through the real Supabase API.** The full list of deletions leaves the database, arrives, and is caught up after an outage.
- **The package for Codex is ready,** made from exactly the pushed version.

## 1. Before the push

| Condition | Result |
|---|---|
| Backup less than 24 hours old | Yes: 1 January, 01:29 UTC, 19 hours old. No new one was needed |
| Storage on GitHub | 103 of 300 MB; 104 after everything |
| Originals uploaded since the last Backup with originals? | **No, and this is certain.** I looked at the dates only: the newest original was stored on 25 December, the last Backup with originals is of 28 December |
| Private material in the commits | None found |

## 2. GitHub, every workflow

| Workflow | Result |
|---|---|
| [Types, rules, unit tests, build, public pages in three browsers](https://github.com/gauruhh/literary-website/actions/runs/53196819103) | **Passed.** 1,198 unit tests, 798 browser tests |
| [Database](https://github.com/gauruhh/literary-website/actions/runs/53196819087) | **Passed at the second try.** 2,013 tests |
| [Signed in, three browsers](https://github.com/gauruhh/literary-website/actions/runs/53196819088) | **Passed.** Chromium and WebKit: 435 passed, 0 failed. Firefox, at the second try: 127 passed, 0 failed. The 15 skipped ones belong to one browser only or to the design review |
| [Design review](https://github.com/gauruhh/literary-website/actions/runs/53196812180) | **Passed.** 348 page states, no findings |
| [Backup and restore](https://github.com/gauruhh/literary-website/actions/runs/53197478328), [recovery rehearsal](https://github.com/gauruhh/literary-website/actions/runs/53196819067), [repository guard](https://github.com/gauruhh/literary-website/actions/runs/53196819142) | **Passed** |
| [Ordinary Firefox](https://github.com/gauruhh/literary-website/actions/runs/53196819102) | Firefox 163 (test version): 125 tries, 0 crashes. **Firefox 162: red, as expected.** It crashes only together with the accessibility scanner, never the way a reader uses the site. Corrected by Mozilla in 163 |

**About the two second tries:** both jobs stopped before any test, because a port was already taken on GitHub's machine. I started only these two again, on the
same version. That is no push. No test was repeated until it was green, and none was weakened or left out.

## 3. Correction 8

| | |
|---|---|
| The protection of Supabase is active in the test | Yes, checked first |
| A changed list | Written, sent, confirmed |
| An unchanged one | Nothing is sent |
| The storage place is away | The job reports an error, the next try catches up |
| A confirmation meant for another database | Refused, nothing changes |

The storage place in these tests is a stand-in. The real one does not exist yet.

## 4. The package for Codex

`Gauruh-V1-Final-Review-After-Seventh-Push.zip`, outside the public repository (the exact place is in my message). In it: R1 to R5 and correction 8 with their places, tests and
doubts; ADR-052; all migrations with checksums; the recovery scripts; the tests; GitHub's results; what is still open; an answer sheet.

**One question I put to Codex:** after a loss, when you have chosen a database by hand, some deletions cannot be placed before or after the restore. I take
them over, because a reader wanted them gone, and the script says how many.

## 5. Clean-up on your laptop

- Removed: my old test databases and test copies of this week. About 1.5 GB is free again. The 400 MB build tool was already gone.
- Kept: your review database, which runs, its safety copy, all evidence and logs, backups and original works.
- While the package was being checked, memory ran out once and Claude Code stopped my local checks. Most had finished. The package says which results are from
  before, and that they belong to the same files.

## 6. What remains

1. **Codex's review** of the package.
2. **Your decision about Phase 7.** From the tests, nothing required is missing. I recommend to wait for Codex.
3. **Migrations 17 to 33 stay on hold** until Codex has answered and you agree. Then, by you: a Backup with originals, a quiet time, 29 to 33 in one go, a Backup afterwards.
4. **Before the launch (Phase 8):** RECOVER-03 (a real storage place), the checks on the real project, mail and hosting, the professional review of the policies,
   Firefox 163 stable, real phones and screen readers, your own texts.

## For the record

- Pushed: `fa38313` to `81cfd35`, four commits. Only on this laptop: the commit with this report. An eighth push needs your permission.
- SHA-256 of 32: `83170c8d4e0bf9263de20e0c086b3d4582999f0685e47598393d862ceb2ad3f0`; of 33: `10a6af2980ee6e4c27815f8a4133909e2e5954ea4be278c7a12e8c2887d4cfa7`. 17 to 31 unchanged.
- GitHub's logs name failed tests only. That the named ones passed follows from the numbers: as many ran as the files hold, and those files skip nothing.
