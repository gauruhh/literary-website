# Migration 32 security review: corrections after the independent review

**Date:** 2026-12-30 · **Phase:** 7, P7-8 B · **Status:** prepared and reviewed; **not applied** to any hosted project.
This is my own review of my own corrections. The independent reviewer has seen the first version (`8b5805e`, SHA-256 `f2456d0d…90cd`)
and the second (`61f4373`, `c8b07019…56c0`), and found more in both; and the third (`6456203`, `ba66c4da…5abe`), which corrected R1 to R6
and had four smaller points left (1 January 2027). The fourth (`e2b4277`, `4748dc82…be76`) was looked at together with migration 33 in the fifth
review. The fifth and the sixth (`df240ef2…dd70`, with correction 8) were looked at in the sixth review (2 January 2027). This is the seventh version, with
what that one found (R1 and R5, below); **the reviewer has not seen it.** No project ever had any of them.

`20261230170000_review_corrections.sql`
SHA-256 `83170c8d4e0bf9263de20e0c086b3d4582999f0685e47598393d862ceb2ad3f0`
Tests: `supabase/tests/320_review_corrections.test.sql` (272), and 130, 220, 230, 290, 310 adapted to the changed rules;
`scripts/db/race-checks-test.sh` (two connections, and nobody else's rows); `tests/db/copy-chain.test.ts` (from an upgraded
database through the website's own code and back). Migrations 17 to 31 are unchanged, so their checksums still hold.
**To be applied in one go with 29, 30 and 31.**

**Corrected after the sixth push (2027-01-01), correction 8; the version GitHub tested was `8603a2cd…b4a5`.** `next_list()` changed the
one row of the settings without a `WHERE`. Supabase loads `safeupdate` for everything that comes through its API and refuses
such a change, so **the website could never have sent the whole list on a real project.** Notes about single deletions were not
affected. psql, pgTAP and the local database do not load `safeupdate`; the website kept silent about "failed" until the fifth
review's correction 5 made it a 503, and that is how GitHub found it. Now `where id`. `tests/unit/safe-updates.test.ts` goes through
every function of the migrations: no other one that the website calls has the fault. Proven since, see below.

**Corrected after the sixth independent review (2 January 2027).**

| Finding | What was wrong | Now |
|---|---|---|
| R1, high | `recovery_copied(number, sha256)` did not say which database's list had arrived. Two databases restored from one backup count from the same number, so the receipt of one could mark the other's deletion as known outside | It takes the database's own number first. A receipt for another database, for a list from before this one began, or for a number never given out changes nothing and answers `false`; the website calls a list "sent" only after `true` |
| R5, low | The text `"3"` passed as version 3 in the database and not in the website | Only the number 3, in both |

Correction 8 is **proven**: the migrations of the sixth push, asked through the real API program with the real `safeupdate`, answer
`21000 UPDATE requires a WHERE clause`; with the correction the list is written, sent and noted. `e2e-auth/recovery-api.spec.ts` asks that way
on every run, and its first test fails if the protection is not active.

## What it changes

| Finding | Change |
|---|---|
| 2, 3 | Every list has a number that only goes up (`list_seq`) and the chain of databases it descends from (`histories`). The note "a copy has arrived" keeps the highest number. `list_fault()` checks the whole shape of a list, and `list_sum()` that nothing was changed or left out since it was written |
| 4 | The list names the state of works, chapters, collections and published policies. Withdrawn, protected or trashed since the backup: the same again. Deleted for good: into the Trash, without what readers wrote there |
| 5 | Registration notes the Terms only if the version the form named is the one in force |
| 6 | "The old database is lost" is said when the list is applied and decides about reply emails; opening must say the same |
| 7 | `reactions.recovery_id`: a random number for every reaction. `shown_as`, which readers can meet, stays empty for old reactions |
| 8 | A trigger records every deleted help request, whoever or whatever deletes it |
| 9 | `analytics_purge()` no longer deletes daily totals; only `retention_step('analytics')` does, behind the switch |
| 10 | A copy closed by migration 29 or 30 is marked as a restored copy; closing again always writes down what it is |
| Second review, B | A list says at which number each database it goes back to began (`began`) and which copy is known to have arrived (`confirmed`). A backup made after two databases had parted is refused; so is another list with the number of the one applied (`applied_sum`) |
| Second review, C | Policies are compared both ways, with their times, kind and the sum of both texts. Withdrawn or replaced since the backup: gone again, with the notices. Missing: the copy does not open until `policies_put_back()` has the very same words. One that applied in the backup and is different on the list: refused |
| Second review, D | Applying a list ends no period, and the switch is off in every restored copy. `private.recovery_doubts` keeps back what the backup calls unconfirmed or finished and the list does not |
| Second review, questions 3 and 6 | Nobody had access before: nobody gets it; opening twice does nothing. (The second version still guessed for older backups; see the third review, R2.) A work that was to appear by itself is a draft |
| Third review, R1 | The list has `held`: what is kept back since an earlier restore. A copy takes it over; the longer period counts, and one without an end before all others. What is missing on the newer list was settled there |
| Third review, R2 | Who could use the schema: `closed_usage` is what was looked up, also "nobody"; null is "not known", and then the copy does not open until `recovery_usage()` says it. An older backup brings a note that `close-restored.sh` wrote. The switch for periods is off after the migration (closed restored copies only), after the list and after the opening |
| Third review, R3 | The list has `requests`: state, day of resolving, day of closing. A copy takes them over exactly; `cases` names accounts about which something is open |
| Third review, policies | The sum covers texts, summaries and the urgent reason. A version too many keeps the copy closed as well; the table is locked while that is looked at |
| Fourth review, 2 | `list_fault()` has a rule for every field of every entry (`list_value()`), and everything on a list is there once. A list with two states of one request was applied before, with one of the two; an impossible day stopped only at the conversion. The website and the reader script have the same rules (`src/lib/recovery/seal.ts`): on 20,000 altered lists both said the same, but for the states of works and comments, which only the database knows |
| Fourth review, 4 | `settle_doubts()`: whoever has confirmed is no longer kept back, from the next list on. Cases stay |
| Fifth review, 4 | An account whose deletion comes from a **note** is newer than the list, on which its help requests still have a sender. The list's older words opened them again, without anybody they belong to. Now the list is applied first and the account then ends its requests, as in the old database: closed on the day the account went, or earlier if they had been closed or resolved for 14 days. Every request on a list says whether its sender is gone (fifth field), so the next copy takes these days as they are |
| Fifth review, question 5 | `run_jobs()` no longer waits for the settings row at its end (`for update skip locked`). When a period ended for a deletion without a number while a list was being written, each waited for the other, and PostgreSQL broke one off (it was repeated a minute later; nothing was lost) |
| Remarks | Opening gives the schema back to exactly those who had it; a report reads the comment only after it holds the lock |

**Existing rows.** Each existing reaction gets its number, worked out from its work, reader, kind and time, so that the
same reaction in an older backup gets the same one. `site_settings` gets its first history, worked out from the first
administrator's random number. Nothing else changes; no list is made up.

## Who may do what

| Who | New |
|---|---|
| Visitors and readers | Nothing. A reader cannot choose `recovery_id` (tested) |
| The administrator in the Studio | Nothing |
| The site's server, with its key | `recovery_copied(database, number, sha256)` in place of `recovery_copied(sha256)` |
| The database's owner only | `recovery_reapply(list, source_lost)`, `list_fault()`, `list_value()`, `list_sum()`, `settle_doubts()`, `next_list()`, `policies_put_back()`, `recovery_usage()`, `policies_fault()`, `policy_line()`, `policy_sum()`, `in_doubt()`; the table `recovery_doubts` |

## What was looked at

| Check | Verdict |
|---|---|
| New information about readers | One random number for each reaction. It says nothing new about anybody and is not shown or exported. It is on the list only after the reaction was taken back, like the other numbers |
| What the longer list reveals | States and random numbers of works, chapters and collections; versions and sums of the policies, which are public; random numbers of accounts that are unconfirmed, kept back or have something open; of every help request its random number, state, two days and whether its sender's account is gone (then it belongs to nobody any more). No subject, title, address or text (tested) |
| Is a deletion possible that was not before? | One: while a restored copy is closed, its owner can take out a policy version that applies. Needed for one that was withdrawn on the source and whose day has come meanwhile. In an open database it stays forbidden (tested) |
| Does anything confirm somebody? | No. A list keeps an account or request from being deleted; it confirms nothing and gives no access (tested) |
| Can a list open something? | No. It only closes, hides, deletes or ends; what the backup keeps closed stays closed (tested) |
| Can a restore delete a manuscript? | No. A work deleted since the backup is put in the Trash (tested) |
| A forged list | Whoever can run it is already the database's owner. The sum inside a list finds mistakes, not a forger. The site's copies are sealed; the lists on GitHub are sealed for the owner's key, but not signed |
| A wrong `terms_version` sent directly to the login service | Can only claim the version in force, which is what pressing the form's button says too |
| Two at once | List numbers under a row lock; opening, closing and applying one at a time; checked with two real connections |

## What is left

- **R1. RECOVER-03 stays open:** what was deleted after the newest surviving list is unknown after a complete loss.
- **R2.** If a last list was written, the old database **opened again** and then used further, that list still calls itself the last.
  The database cannot know. The runbook says so; with `--source-lost` reply emails are off in any case.
- **R3.** Two databases that both went on are noticed by the names of all copies, and by the backup's own number. Which one was in
  use, a person has to say; what only the other one knew is not on the list.
- **R4.** "Closed" is proven for the database's API. The sign-in service and the file storage of a restored project still answer.
- **R5.** A work published again after the backup is public with its older text; the script says how many.
- **R6.** A place that leaves out a copy sent after the newest GitHub list (up to a day today) is not noticed. Part of RECOVER-03.
- **R7.** After a complete loss, unconfirmed registrations have their 30 days (guests' requests: 2 days) once more, counted from the
  restore. In that rare case they stay longer than the policy says; the other choice would delete people who had confirmed.
- **R8.** Until the author switches periods on again after a restore, things stay whose period is over.
- **R9.** Something that happened in the last minutes before a complete loss, such as a request opened again, is not on the list.
