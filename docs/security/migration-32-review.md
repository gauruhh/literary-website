# Migration 32 security review: corrections after the independent review

**Date:** 2026-12-30 · **Phase:** 7, P7-8 B · **Status:** prepared and reviewed; **not applied** to any hosted project.
This is my own review of my own corrections. The reviewer who found the ten faults has not seen them yet.

`20261230170000_review_corrections.sql`
SHA-256 `f2456d0d53a104df45d0554d3251d94287381bb89236836d0695de4fb96190cd`
Tests: `supabase/tests/320_review_corrections.test.sql` (85), and 130, 220, 230, 290, 310 adapted to the changed rules;
`scripts/db/race-checks.sh` (two connections). Migrations 17 to 31 are unchanged, so their checksums still hold.
**To be applied in one go with 29, 30 and 31.**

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
| Remarks | Opening gives the schema back to exactly those who had it; a report reads the comment only after it holds the lock |

**Existing rows.** Each existing reaction gets its number, worked out from its work, reader, kind and time, so that the
same reaction in an older backup gets the same one. `site_settings` gets its first history, worked out from the first
administrator's random number. Nothing else changes; no list is made up.

## Who may do what

| Who | New |
|---|---|
| Visitors and readers | Nothing. A reader cannot choose `recovery_id` (tested) |
| The administrator in the Studio | Nothing |
| The site's server, with its key | `recovery_copied(number, sha256)` in place of `recovery_copied(sha256)` |
| The database's owner only | `recovery_reapply(list, source_lost)`, `list_fault()`, `list_sum()`, `next_list()` |

## What was looked at

| Check | Verdict |
|---|---|
| New information about readers | One random number for each reaction. It says nothing new about anybody and is not shown or exported. It is on the list only after the reaction was taken back, like the other numbers |
| What the longer list reveals | States and random numbers of works, chapters and collections, and versions of the policies. No title, address or text (tested) |
| Can a list open something? | No. It only closes, hides, deletes or ends; what the backup keeps closed stays closed (tested) |
| Can a restore delete a manuscript? | No. A work deleted since the backup is put in the Trash (tested) |
| A forged list | Whoever can run it is already the database's owner. The sum inside a list finds mistakes, not a forger. The site's copies are sealed; the lists on GitHub are sealed for the owner's key, but not signed |
| A wrong `terms_version` sent directly to the login service | Can only claim the version in force, which is what pressing the form's button says too |
| Two at once | List numbers under a row lock; opening, closing and applying one at a time; checked with two real connections |

## What is left

- **R1. RECOVER-03 stays open:** what was deleted after the newest surviving list is unknown after a complete loss.
- **R2.** If a last list was written, the old database **opened again** and then used further, that list still calls itself the last.
  The database cannot know. The runbook says so; with `--source-lost` reply emails are off in any case.
- **R3.** Two restores of the same backup that both go on are noticed among the newest copies only (the reader stops).
- **R4.** "Closed" is proven for the database's API. The sign-in service and the file storage of a restored project still answer.
- **R5.** A work published again after the backup is public with its older text; the script says how many.
- **R6.** Policy versions published after the backup are missing and have to be published again; the script says how many.
