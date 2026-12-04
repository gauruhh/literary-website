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

## 5. Application record (2026-12-04)

**Owner (reported):**
- Ran section 5 B on backup run 47310634239: the SHA-256 comparison was `True`, and `Open-Backup.ps1` reported "Verified: 4 files, every checksum matches". The plaintext folder was removed (`Test-Path` `False`).
- The dry run listed exactly the two files.
- `db push` output: "Applying migration 20261204120000_media_enums.sql... Applying migration 20261204120100_media_manga.sql... Finished supabase db push."

**Claude's read-only verification (Supabase MCP, plain API requests with the publishable key, CLI type generation):**

| Check | Result |
|---|---|
| Migration history | 11 migrations, the last `20261204120000_media_enums` and `20261204120100_media_manga` |
| Types, tables, columns, constraints | `media_kind` = image, pdf, html, svg, page_tree; `media_role` present. `work_parts` (RLS on, 4 policies) present. `manga_pages` and `media.public_path` gone. New media, draft and chapter columns present. `work_revisions.doc` nullable plus `work_revisions_content`. All new media constraints present; the old generated MIME check replaced |
| Functions | All **38** function bodies defined by 10b are **byte-identical** to the reviewed file (MD5 of `prosrc`). Every definer function pins `search_path`. The only public definer is the auth hook. `anon` can execute no public function |
| Triggers | All 15 new or recreated triggers present |
| Policies and buckets | Media, `work_parts` and `storage.objects` policies as reviewed (one per role and command). The storage read and upload expressions match 10b. `media-private` accepts the new types; `media-public` unchanged, unused and unwritable |
| AM1–AM9, Tier 1 | All Tier 1 columns refuse insert/update for `authenticated`. The M4 write columns are still granted. Audit log closed. `private.audit` and the guard not executable by API roles. OI-22 private columns hidden from `anon`/`authenticated`; public metadata readable |
| API (anon, plain requests) | Only `public`, `graphql_public` exposed (`private` → PGRST106); GraphQL disabled. 7 works and 3 chapters visible, as before. `work_parts` and `media` rows 0. `private_path`, `filename`, drafts and audit log → 42501. All new admin functions → 42501. Listing either media bucket → `[]` |
| Existing data | 9 works (7 published, 2 drafts, 1 of them in Trash), 3 chapters (published), 9 work drafts, 3 chapter drafts, 49 revisions, 60 audit entries. Latest content change 2026-12-03 15:15 UTC and last audit entry 01:32:42 UTC, both before the application. New columns empty on every existing row. No literary text was read |
| Media | `media` 0 rows, both media buckets 0 objects, no storage objects at all |
| Types | `gen types --project-id` (hosted) equals the committed `database.types.ts` for the `public` schema. The only differences are generator formatting and the absent `graphql_public` section (GraphQL disabled on hosted) |
| Advisors | Security: only the long-standing "leaked password protection disabled" warning. Performance: only "unused index" notices (indexes required by the schema guard; tables mostly empty). No new finding |
| Post-migration backup | Run **47314540767**: `db-backup-20261204T101745Z.tar.gz.age`, 132,416 bytes, SHA-256 `05c17461e0b4af148445e4030a1b39b2e317284de4072d73f47bbf830b745565` (re-hashed after download, header `age-encryption.org/v1`, local copy deleted, never decrypted), kept until 2027-01-03; log has no reference, host, credential or SQL |

**Not verified here:**
- The anon upload refusal for `media-public` over the Storage API. My probe sent the wrong content type and was rejected by the bucket's MIME check before RLS. It was not repeated, to avoid any write attempt on hosted.
- Authenticated admin flows (aal2), which need your session.

Both are covered by pgTAP (050, 080) and will be covered by the next checkpoint's integration tests.

**Remaining limitations:**
- OI-33 (Tier 2, M6).
- OI-34: N1, N2, N4, N5, R1, R2 and the route caching requirements.
- **Option B and original-media restoration verification stay mandatory before valuable originals are stored.**
