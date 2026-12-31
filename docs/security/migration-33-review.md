# Migration 33 security review: a deletion is known outside before the reader is told

**Date:** 2026-12-31 · **Phase:** 7, P7-8 B · **Status:** prepared and reviewed by me only; **not applied** to any project. RECOVER-03 stays
open and blocks the launch.

`20261231120000_recovery_notes.sql`
SHA-256 `6b596afcf6e3a3dbe6ac1c5b57af3514aff535f1638b162b90d6e75cbc697230`
Tests: `supabase/tests/330_recovery_notes.test.sql` (44), `010_schema_guards.test.sql`, `tests/db/copy-chain.test.ts` (a lost database,
through the website's own code). Changed on 2027-01-01: `next_list()` calls `settle_doubts()` as in the corrected migration 32; and
a deletion that is finished in the middle of writing a note or a list stays open until it has a number (below). Migrations 17 to 31 are unchanged. **To be applied in one go with 29 to 32.**

## What it changes

| Part | Change |
|---|---|
| `private.deletion_records` | `number` (without gaps), `first_list`, `noted_at` |
| `private.site_settings` | `numbered` (the last number), `copy_checked_at` |
| `recovery_note()` | A note with every deletion that is not known to have arrived, at most 200, the oldest first |
| `recovery_noted(numbers)` | Says that those have arrived |
| `next_list()`, `recovery_copied()`, `backup_state()` | As before, with the numbers and two times for the Studio |

Existing rows are not changed or deleted by the migration.

## Looked at

| Question | Answer |
|---|---|
| Who can call the new functions? | Only a request with the site server's key (`private.require_server()`), like `recovery_copy()`. Readers, visitors and the administrator's browser are refused; tested |
| What does a note say? | Kind, random number, time of the deletion; the numbers of the databases. No name, address, title or text |
| Can somebody stop a deletion with it? | No. It is asked for after the deletion is committed; its failure changes only the sentence |
| Can a call mark something as arrived that has not? | Only with the server's key. With it one could mark open numbers; they would still be on the next list |
| Two calls at once | Both wait for the one row of the settings; no number is given twice. The same deletion may be on two notes, which does no harm |
| A deletion that is finished between two steps of `next_list()` or `recovery_note()` | **Found and corrected on 2027-01-01, by me:** it had no number yet, but counted as known from that list on. After a loss the reader script would have missed a number and stopped, although nothing was lost; a note with it was not whole, so readers were told "late". Tested by putting a deletion exactly there |
| A closed or restored database | `recovery_note()` refuses. After opening, the numbers begin anew under its own code, so they cannot be mixed up |
| Its time limit | At most 200 deletions a note; the reader waits at most 2 seconds and then goes on |
| Together with the fourth version of migration 32 | The lists of 33 pass its stricter check, with `numbered` as a count; a list without it (migration 32 alone) still does. Whole restores of backups made at migrations 28 to 31, a lost database and three restores in a row were run with both |
| Personal information | Nothing new is collected. The place outside is new: private list of providers and question 13 for the professional, before activation |

## Left open

- Somebody other than Claude has not looked at it yet.
- The real service has never been asked; `docs/plans/recovery-gap-solution.md`, "What Phase 8 has to confirm".
- The time of a deletion is readable for whoever has the key that opens the files. That key is kept apart from the server's files
  and from that place.
