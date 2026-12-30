# Migration 33 security review: a deletion is known outside before the reader is told

**Date:** 2026-12-31 · **Phase:** 7, P7-8 B · **Status:** prepared and reviewed by me only; **not applied** to any project. RECOVER-03 stays
open and blocks the launch.

`20261231120000_recovery_notes.sql`
SHA-256 `776b1911a3a57e2a26f04b69f1e8543c3ca632a98949406820a1b4fe72de8108`
Tests: `supabase/tests/330_recovery_notes.test.sql` (39), `010_schema_guards.test.sql`, `tests/db/copy-chain.test.ts` (a lost database,
through the website's own code). Migrations 17 to 32 are unchanged. **To be applied in one go with 29 to 32.**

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
| A closed or restored database | `recovery_note()` refuses. After opening, the numbers begin anew under its own code, so they cannot be mixed up |
| Its time limit | At most 200 deletions a note; the reader waits at most 2 seconds and then goes on |
| Personal information | Nothing new is collected. The place outside is new: private list of providers and question 13 for the professional, before activation |

## Left open

- Somebody other than Claude has not looked at it yet.
- The real service has never been asked; `docs/plans/recovery-gap-solution.md`, "What Phase 8 has to confirm".
- The time of a deletion is readable for whoever has the key that opens the files. That key is kept apart from the server's files
  and from that place.
