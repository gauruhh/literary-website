# Runbook: apply the Phase 3 M5 migration 10 (owner only)

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** you have separately approved it. The readiness report is section 10 of
> `docs/security/m5-migration-10-review.md`.

## What it does

There are two files, each applied in its own transaction:

| File | SHA-256 (as CI-tested, commit 2dd43fe and later) | Effect |
|---|---|---|
| `20261204120000_media_enums.sql` (10a) | `9ac134863d2c17ef61e011064d96b54bb938416d6fc41a44b30f7f1be7c8b1ac` | Adds the enum values `html`, `svg`, `page_tree` and the type `media_role`. Changes no rows |
| `20261204120100_media_manga.sql` (10b) | `bfeb879e7e1360756f062aa03d2811e4014f63db659231b41e836c96243b112b` | Media roles and private storage (A1), parts, manga chapters, import confirmation, Tier 1 column privileges, audited moves (OI-22, OI-30), amendments AM1–AM9. Drops the empty `manga_pages` and the unused `media.public_path`. **Refuses to run (55000) unless the media tables and buckets are empty** |

**Effect on the current site:** none visible.
- No screen uses the new functions yet.
- The application code on `develop` already uses the generated types for this schema.
- Existing works, drafts and revisions are not changed. Their new columns start empty, and the constraints were checked read-only against the current rows.

## 0. Before you start (all must hold)

- The readiness report says every check passed, and you have approved the application.
- **Nothing has changed in the database since the fresh backup.** If you have edited anything since then, run the Backup workflow again first.
- Your working copy is clean and on `develop` at the reviewed commit or later, with no migration change:
  ```powershell
  git status
  git log -1 --oneline
  Get-FileHash supabase\migrations\20261204120000_media_enums.sql, supabase\migrations\20261204120100_media_manga.sql
  ```
  The two hashes must equal those in the table above.
- Optional but recommended: section 5 B of `docs/runbooks/backup-restore.md` on the fresh backup (your key, on your PC).

## 1. Dry run, then apply

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk --dry-run
```

Check the output:
- the `Target:` line names **literary-website-dev (neguwjvndpyeayuxvgtk)**;
- **exactly two** migrations are listed: `20261204120000_media_enums.sql` and `20261204120100_media_manga.sql`.

If anything else is listed, stop and send Claude the output. Otherwise apply:

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk
```

Answer `y` at the prompt. If you are asked for the database password, type it at the prompt and never on the command line.

> Never run `supabase test db`, `supabase db reset` or `supabase config push` against a hosted project.

## 2. If it fails

Don't retry, don't edit anything, and don't run SQL by hand. Send Claude the error output (it contains no password).

| What happened | State | Next step |
|---|---|---|
| 10a failed | Nothing changed (one transaction) | Claude diagnoses; CI again; you approve again |
| 10a succeeded, 10b failed | 10a recorded. Its enum values are harmless and unused. 10b rolled back completely: `manga_pages` and `public_path` are still there, no `work_parts` | Claude checks read-only (migration list ends at `…120000`; old objects present; advisors), fixes 10b (not in the history, so the same file is corrected), reruns the full CI and asks for approval. The next dry run lists only 10b. 10a is never edited or reverted |
| 10b refused with `55000` | Same as the row above; something was found in the media tables or buckets | Claude checks read-only what is there; nothing is deleted without your decision |
| Both succeeded, but something is wrong afterwards | Applied | Fix forward with a new migration. Restoring the backup is the last resort, and **hosted restoration is unproven until option B succeeds** |

## 3. Tell Claude

Claude then verifies read-only:
- the migration history (11 migrations);
- the new tables, columns, functions, triggers and policies;
- the column privileges (`has_column_privilege` checks of the Tier 1 columns);
- the storage policies;
- that the API still exposes only `public` and `graphql_public`;
- the security and performance advisors;
- that types generated from the project equal the committed `database.types.ts`;
- that existing works, drafts and revisions are untouched (counts and metadata only).

## 4. Still required later

- **Option B** (full hosted restoration rehearsal) and **original-media restoration verification** before any valuable original is stored. The fabricated-data drill is not proof of hosted restoration.
- `media-public` becomes private in M6. Until then it stays empty and nobody can write to it.
