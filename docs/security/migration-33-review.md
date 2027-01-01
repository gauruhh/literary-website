# Migration 33 security review: a deletion is known outside before the reader is told

**Date:** 2026-12-31 · **Phase:** 7, P7-8 B · **Status:** prepared; the independent reviewer has seen the version before this one (sixth review, 2 January 2027, `eb4412e7…88ae`: R1 is corrected here); **not applied** to any project. RECOVER-03 stays
open and blocks the launch.

`20261231120000_recovery_notes.sql`
SHA-256 `10a6af2980ee6e4c27815f8a4133909e2e5954ea4be278c7a12e8c2887d4cfa7`
Tests: `supabase/tests/330_recovery_notes.test.sql` (66), `010_schema_guards.test.sql`, `tests/db/copy-chain.test.ts` (a lost database,
through the website's own code). Changed on 2027-01-01: `next_list()` calls `settle_doubts()` as in the corrected migration 32; and
a deletion that is finished in the middle of writing a note or a list stays open until it has a number (below). Migrations 17 to 31 are unchanged. **To be applied in one go with 29 to 32.**

**Corrected after the sixth push (2027-01-01), correction 8; the version GitHub tested was `2f4ac35d…d225`.** `next_list()` changed the
one row of the settings without a `WHERE`. Supabase loads `safeupdate` for everything that comes through its API and refuses
such a change, so **the website could never have sent the whole list on a real project.** Notes about single deletions were not
affected. psql, pgTAP and the local database do not load `safeupdate`; the website kept silent about "failed" until the fifth
review's correction 5 made it a 503, and that is how GitHub found it. Now `where id`. `tests/unit/safe-updates.test.ts` goes through
every function of the migrations: no other one that the website calls has the fault. Proven since, see below.

**Corrected after the sixth independent review (2 January 2027).**

| Finding | What was wrong | Now |
|---|---|---|
| R1, high | `recovery_copied(number, sha256)` did not say which database's list had arrived. Two databases restored from one backup count from the same number, so the receipt of one could mark the other's deletion as known outside | It takes the database's own number first. A receipt for another database, for a list from before this one began, or for a number never given out changes nothing and answers `false`; the website calls a list "sent" only after `true` |

Correction 8 is **proven**: the migrations of the sixth push, asked through the real API program with the real `safeupdate`, answer
`21000 UPDATE requires a WHERE clause`; with the correction the list is written, sent and noted. `e2e-auth/recovery-api.spec.ts` asks that way
on every run, and its first test fails if the protection is not active.

## What it changes

| Part | Change |
|---|---|
| `private.deletion_records` | `number` (without gaps), `first_list`, `noted_at` |
| `private.site_settings` | `numbered` (the last number), `copy_checked_at` |
| `recovery_note()` | A note with every deletion that is not known to have arrived, at most 200, the oldest first. It says where the database began and which list was its last |
| `recovery_noted(database, numbers)` | Says that those of this database have arrived. From another database: nothing happens |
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
| A receipt between the two looks of `recovery_note()` (**fifth review, finding 2**) | It counted twice: 201 were open, the note took 200, an earlier note's receipt arrived, and "is there more?" was answered with no. Whoever had deleted number 201 was told that it is recorded. Now one statement answers both. Tested with 199, 200, 201 and 401, and with many at once on a real PostgreSQL |
| A receipt that was sent before a restore and arrives after it (question 4) | The numbers begin anew in the restored copy, so it could have named others. `recovery_noted()` now wants the database's own number, and so does `recovery_copied()` since the sixth review (R1); before, it looked at the number only. Tested |
| A closed or restored database | `recovery_note()` refuses. After opening, the numbers begin anew under its own code, so they cannot be mixed up |
| Its time limit | At most 200 deletions a note; the reader waits at most 2 seconds and then goes on |
| Together with the fourth version of migration 32 | The lists of 33 pass its stricter check, with `numbered` as a count; a list without it (migration 32 alone) still does. Whole restores of backups made at migrations 28 to 31, a lost database and three restores in a row were run with both |
| Personal information | Nothing new is collected. The place outside is new: private list of providers and question 13 for the professional, before activation |

## Left open

- Somebody other than Claude has not looked at **this** version yet.
- A deletion that the old database still took after a copy was made from it, and before it wrote another list, counts as the common past of both.
  It is taken over. That can only remove what a reader had deleted.
- A permanently suspended reader who deletes the account seconds before a complete loss leaves no address mark behind: notes do not carry one. The
  feature is off until its key exists.
- The real service has never been asked; `docs/plans/recovery-gap-solution.md`, "What Phase 8 has to confirm".
- The time of a deletion is readable for whoever has the key that opens the files. That key is kept apart from the server's files
  and from that place.
