# Fourth independent review and fifth push

1 January 2027, for the owner. **One push was made, for testing only** (`93bdf59`, draft pull request
[#23](https://github.com/gauruhh/literary-website/pull/23)). Nothing was merged, deployed, applied to the real database, switched on, bought or
deleted. Your works were not touched. Phase 7 is not accepted.

## In short

- **All four findings of Codex are true, and all four are corrected and tested.** None of them ever touched real data.
- **Everything on GitHub passed,** also the database run that had failed before. Only the ordinary Firefox 162 is red, on purpose.
- **While preparing the review of migration 33 I found a fault of my own there** and corrected it. That was after the push, so **GitHub has not
  tested the two last corrections yet.** They pass on this laptop.
- **The package for Codex about migration 33 is ready.**

## 1. What Codex found

| Finding | True? | What I saw | Corrected |
|---|---|---|---|
| 1. A test database could get the mark "throwaway" although nobody could look into it | Yes | The mark was set, and it reported success | Looking and marking are one step inside the database: both happen or neither. Failed, partial, empty and non-empty databases: no mark. The test that writes asks for the mark itself |
| 2. A list could say two different things about one help request, or name an impossible day | Yes, **worse than described** | The copy accepted the list and **opened**, with one of the two states | Every field has a rule and each thing is there once, in the database and in the website. Refused before anything is changed, sent or noted |
| 3. In a copy of an older backup the switch for deleting by period could stay on at first | Yes | It was on until a later step, for backups of migrations 29 to 31. Nobody could get in, and nothing was deleted | Off from the restore itself on. The check fails if it is on. The old database keeps its own setting |
| 4. Whoever confirmed after a restore stayed on the list of "kept back" | Yes | The instructions said that the line goes by itself; it did not | It goes with the next list. An open case stays. An older backup protects the person again |

**Remarks also dealt with:** the runbook and the Phase 8 checklist now say to start a Backup right after publishing a policy, so its exact words are never missing;
and what the storage could leave out without anybody noticing is written down.

## 2. Together with migration 33

- Migration 33 works with the corrected 32: whole restores of backups made at migrations 28 to 31, a lost database, and three restores in a row.
- **Found by me:** if a deletion ended in the very moment in which a list was being written, it counted as known but had no number. After a complete loss the recovery could have
  stopped and reported a missing deletion although nothing was missing. **No deletion would have come back.** Corrected (`4c7c4e3`).
- **Also found:** I let the database and the website judge 20,000 altered lists. They differed on two harmless points; now they agree (`e2b4277`). Only the names of
  states of works and comments are checked by the database alone, as intended.

## 3. GitHub, every workflow (`93bdf59`)

| Workflow | Result |
|---|---|
| Database | [**Passed**](https://github.com/gauruhh/literary-website/actions/runs/52996681481): 1,975 rule tests; two connections at once; functions, types and the whole way of a list, for the first time with migration 33 |
| Types, format, unit tests, build | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52996681425): 1,142 unit tests |
| Public pages, three browsers | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52996681425): 794; 110 belong to other browsers |
| Signed in, three browsers | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52996681557): 577; 15 belong to other browsers |
| Design and accessibility | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52996675951): 312 tests, 348 page states, all clean |
| Restore from an encrypted backup | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52996704365), with the new check for older backups |
| Recovery rehearsal | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52996681413); its hosted part is skipped on purpose |
| Repository guard | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52996681477) |
| Ordinary Firefox | [162.0.2 **red on purpose**](https://github.com/gauruhh/literary-website/actions/runs/52996681434): 55 crashes in 125, all with the scanner. 163 beta: 0 in 125 |

No test needed a repeat. Reading pages download as much script as before (163,318 of 164,352 bytes).

**On this laptop, after the two last corrections:** 1,982 database rule tests; the whole way of a list on a real PostgreSQL; 66 of 66 checks of the new restore scenarios. After the first of
the two also 73 of 73 older scenarios.

**Conditions of the push:** Backup 15 hours old, storage at most 87 of 300 MB, no new original since the last originals Backup.

## 4. What blocks the launch

1. **RECOVER-03:** Backblaze's price, rights, region and privacy confirmed, the storage set up, and one real rehearsal with a lost database (Phase 8).
2. **Codex's answer about migration 33** and about the last version of migration 32.
3. **One more push,** so that GitHub tests the two last corrections.
4. **Your artistic and wording approval** on the review page. It also ends Phase 7.
5. **Phase 8:** Backup, migrations 17 to 33 (29 to 33 in one go), hosting, email, the regular job, deleting by period, statistics.
6. **The professional review** of the policies, then their date.
7. **Firefox 163, stable** (planned for 8 January), real phones, screen readers.
8. **Your own texts and works** in place of the placeholders, and your permission to launch.

## 5. Smaller things, which block nothing

Unchanged since the last report: dates show the day in UTC (OI-S31); a PDF page is busy for up to about 0.3 s while loading (PDF-07); a tab's title can be missing
for 0.3 s after a reaction (OI-S19); an old list page shortly after a restart (OI-S21); slow WebKit on this laptop only (OI-S25).

## 6. What I need from you

1. **Your answers from the review page** (`review.html`, "P7-8 B last look 2026-12-31").
2. **Give Codex the new package:** `Gauruh Codex review 2027-01-01 migration 33.zip`, beside the project.
3. **A sixth push, for testing only.** I recommend making it **after** 1 and 2, so that one push tests everything.
