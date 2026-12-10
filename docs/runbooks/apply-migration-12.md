# Runbook: apply migration 12, public covers and PDFs (owner only)

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** you have explicitly authorised it. The security review is
> `docs/security/migration-12-review.md`.

## What it does

| File | SHA-256 (as reviewed) |
|---|---|
| `20261210120000_public_work_media.sql` | `f3baedb43c5186e06b3092b50461df385318ebfaf572461d5b26102dd8b83ec7` |

It adds four functions in one transaction. No tables, grants on tables, policies or data
change.
- **`work_served_media`:** lets a public page find the served copies of a published work's
  cover and PDF.
- **`set_work_pdf_download`:** turns PDF downloads on or off for each work (FR-11).
  Administrator with MFA only, and audited.

**Effect on the site.** Until it is applied, the dev project's work pages show no cover and no
PDF reader, because the page fails closed, and the "Allow PDF downloads" button reports an
error. After it is applied:
- published works with a cover or PDF show them;
- downloads stay off for every work until you turn them on.

**Hosted pre-checks (Claude, read-only, 2026-12-10):**
- last migration `20261207120000`;
- no name collisions;
- counts: works 11, chapters 4, revisions 58, audit entries 102, media 30;
- no work allows downloads;
- last audit entry 2026-12-06 14:29 UTC.

## Readiness

| Check | Result |
|---|---|
| CI on the final file | Database 48460663887 ✅ (commit cd40834): pgTAP 11 files, 647 tests, including `010_schema_guards` and `100_public_work_media`; generated types equal the committed types; the migration 10 empty-media guard job passed. The file is unchanged since 674fe51 (hash above). Admin auth 48478401085 (97/97, commit d4e76ba) exercises covers, PDFs and downloads against the local stack with migration 12 applied |
| Pre-migration backup | ✅ **Backup 48481049260** (2026-12-10 05:38 UTC, started by Claude on the owner's directive, originals included): database `db-backup-20261210T053825Z.tar.gz.age` (4 files, sha256 `0acea5d5…e66e515`); media `media-backup-20261210T053825Z.tar.gz.age` (30 recorded: 9 originals, 21 derived, all present and matching; sha256 `ff98e286…641a8c`); "No plaintext left behind" passed; log scanned: no connection string, key or token. No change on the dev project since (last audit entry 2026-12-06 14:29 UTC) |
| Preconditions reconfirmed | 2026-12-10, read-only: last migration `20261207120000`; no name collisions; counts unchanged (works 11, chapters 4, revisions 58, audit 102, media 30); downloads on 0; file hash equals the table above |

## 0. Before you start (all must hold)

1. You have explicitly authorised the application.
2. **Backup is green**, run after the last change on the dev project (done: 48481049260).
3. Your working copy is clean and on `develop`:
   ```powershell
   git status
   git pull
   Get-FileHash supabase\migrations\20261210120000_public_work_media.sql
   ```
   The hash must equal the one in the table above.

## 1. Dry run, then apply

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk --dry-run
```

Check the output:
- the `Target:` line names **literary-website-dev (neguwjvndpyeayuxvgtk)**;
- **exactly one** migration is listed: `20261210120000_public_work_media.sql`.

If anything else is listed, stop and send Claude the output. Otherwise:

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk
```

Answer `y` at the prompt. If the password is asked for, type it only at the prompt.

> Never run `supabase test db`, `supabase db reset` or `supabase config push` against a hosted
> project.

## 2. If it fails

Don't retry, edit anything or run SQL by hand. The migration is one transaction, so a failure
changes nothing. Send Claude the error output, which contains no password.

## 3. After applying

1. Tell Claude "applied". Claude verifies read-only:
   - the migration is listed;
   - the four function bodies equal the reviewed file;
   - wrappers are invokers and helpers are definers with a pinned `search_path`;
   - execute privileges match the review: anon may call only `work_served_media`;
   - `original_id` is still unreadable;
   - counts are unchanged and no audit entry was written;
   - the hosted types equal the committed types;
   - advisors show no new finding.
2. Run **Backup** again (post-migration backup).
3. Nothing else is needed from you. The behaviour is covered by pgTAP 100 and Admin auth E2E.

## Release gates (unchanged)

- **Option B:** a full hosted database and media restoration rehearsal is mandatory before
  launch and before uploading valuable original literary files. Checksums and the CI restore
  test are not proof of a hosted restoration.

## Hosted completion record

Recorded separately from the implementation and CI verification (complete 2026-12-10).

| Step | Result |
|---|---|
| Pre-migration backup | ✅ 48481049260 |
| Applied by the owner | pending |
| Read-only hosted verification | pending |
| Publication-aware media checks | pending |
| Post-migration backup | pending |
