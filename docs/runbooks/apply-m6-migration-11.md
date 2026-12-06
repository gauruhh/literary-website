# Runbook: apply the Phase 3 M6 migration 11 (owner only)

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** you have explicitly authorised it. The security review is
> `docs/security/m6-migration-11-review.md`.

## What it does

| File | SHA-256 (as CI-tested, commit 0132bb5 and later) |
|---|---|
| `20261207120000_m6_hardening.sql` | `a2247d17b633e528b1538dcb6276c6b422746ff0343f8fe59c792efe6f986cf4` |

The migration is one transaction:

- **Locks the publishing columns.** Publishing, position, status, trash and revision columns
  are written only by controlled functions (OI-33).
- **Moves parts safely.** A part move is one audited transaction (OI-36).
- **Audits settings.** Cover, PDF, reading-direction and chapter part/cover changes are
  recorded.
- **Adds a reading direction** to every work. Existing works get `ltr`.
- **Makes `media-public` private.** The migration stops with 55000 unless the bucket is empty.

**Effect on the site:** none visible. The application on `develop` already calls the new
functions. Until you apply the migration, the four new admin actions do not work against the
dev project:
- setting a cover or PDF;
- adding or moving a part;
- a chapter's part and cover;
- the reading-direction setting.

Everything else keeps working.

**Hosted pre-checks (Claude, read-only, 2026-12-07):**
- last migration `20261204120100`;
- `media-public` has 0 objects;
- no name collisions in `private`;
- counts before: works 11, chapters 4, parts 1, revisions 58, audit entries 102, media 30.

## Readiness (2026-12-07)

| Check | Result |
|---|---|
| CI on the final code | Database 47667508494 ✅ · CI 47667508463 ✅ · Backup restore test 47666838772 ✅ · Admin auth 47667508571 ✅ (92/92) |
| Migration file | SHA-256 `a2247d17…6cf4`, equal to the reviewed hash; unchanged since commit 0132bb5 |
| Hosted preconditions (read-only, re-checked) | last migration `20261204120100`; `media-public` 0 objects; no `private` name collisions; `reading_direction` absent; counts unchanged (works 11, chapters 4, parts 1, revisions 58, audit 102, media 30); no audit activity since 2026-12-06 14:29 UTC |
| Pre-migration backup | Backup 47668902835 ✅ (started by Claude at the owner's request): database `db-backup-20261206T154604Z` sha256 `3f089c86…8910`; media `media-backup-20261206T154604Z`, 30 files (9 originals, 21 derived) all matching, sha256 `4b5753f5…791e` |

## 0. Before you start (all must hold)

1. You have explicitly authorised the application.
2. A green Backup with original media exists (done: run 47668902835). Nothing may change in
   the database between that backup and the push; if you edit anything first, run Backup again.
3. Your working copy is clean, on `develop` at the reviewed commit or later:
   ```powershell
   git status
   git pull
   Get-FileHash supabase\migrations\20261207120000_m6_hardening.sql
   ```
   The hash must equal the one in the table above.

## 1. Dry run, then apply

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk --dry-run
```

Check the output:
- the `Target:` line names **literary-website-dev (neguwjvndpyeayuxvgtk)**;
- **exactly one** migration is listed: `20261207120000_m6_hardening.sql`.

If anything else is listed, stop and send Claude the output. Otherwise apply:

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk
```

Answer `y` at the prompt. If the password is asked for, type it only at the prompt.

> Never run `supabase test db`, `supabase db reset` or `supabase config push` against a hosted
> project.

## 2. If it fails

Don't retry, don't edit anything, and don't run SQL by hand. The migration is one transaction,
so a failure changes nothing. Send Claude the error output, which contains no password.

## 3. After applying

1. Tell Claude "applied". Claude verifies read-only:
   - the migration is listed;
   - every function body equals the reviewed file;
   - the live column privileges match the review's table;
   - wrappers are invokers and helpers are definers with the aal2 check;
   - the triggers and `reading_direction` exist;
   - `media-public` is not public;
   - the counts above are unchanged;
   - hosted types equal the committed types;
   - advisors show no new finding.
2. Run **Backup** again (post-migration backup).
3. Optional, about 5 minutes, signed in at `localhost:3000/admin`, on a placeholder manga work
   only:
   - set its reading direction;
   - add a part and move it;
   - set a chapter's part and cover.

   Claude checks the audit entries read-only.

## Result (2026-12-07)

The owner applied the migration. Claude's read-only verification passed every item in 3.1:
- 55 of 55 function bodies are identical to the reviewed files;
- privileges, triggers, the reading direction, the buckets and the counts are as expected;
- the migration wrote no audit entries;
- hosted types equal the committed ones;
- advisors show no new finding.

Post-migration Backup 47669924291 ✅:
- database archive sha256 `8a729cc4…3ff2`;
- media: 30 files (9 originals, 21 derived), all matching, sha256 `3b2f77f3…cfa5`;
- no secrets in the log.

Details: `docs/security/phase-3-review.md` section 1. The optional step 3 was not needed for
closure: the same actions are covered by Admin auth E2E and pgTAP 090.

## Release gates (unchanged)

Option B, a hosted database **and** media restoration, is still required before launch. No
valuable original literary files are uploaded before it passes.
