# Runbook: apply migration 15, visitor analytics (owner only)

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** you have explicitly authorised it. The security review is
> `docs/security/phase-6-review.md`; the design is `docs/plans/phase-6-plan.md` with your
> decisions D1–D7 and amendments A1–A8 (section 13).

## What it does

| File | SHA-256 (as reviewed) |
|---|---|
| `20261213120000_analytics.sql` | `4ca13646a8d33b579b88b49dbceccb9bed1c17b9304f1bf5d4fc027b64aa6723` |

It runs as one transaction. **It only adds objects; no existing table, policy, function or row
changes.**
- **Six private tables:**
  - daily aggregates (views, visitor-days, estimated reads per page kind, interface language,
    work or collection), site totals and referring hosts, kept 25 months;
  - daily salts and the day's visitor identifiers, kept at most 2 days and never backed up.

  All have RLS on, no policies and no privileges for the API roles.
- **One function visitors can run,** `public.record_visit`. It validates everything and ignores
  anything malformed, unlisted or not allowed. Protected texts count only for a reader with a
  current grant.
- **Six reading functions for the dashboard.** They refuse everyone except you with MFA.
- **Expiry without an extension.** The nightly Backup job, a new day and opening the dashboard
  each delete expired salts and identifiers.

**Effect on the site:**
- None until the Phase 6 application (PR #10) is merged, and that happens only after this
  migration.
- After the merge, nothing is counted until the two server settings exist
  (`ANALYTICS_HASH_KEY`, `ANALYTICS_CLIENT_IP_HEADER`; A8). They are set with the hosting
  decision in Phase 8.
- The nightly Backup job already calls the purge if the function exists, and already leaves
  the short-lived tables out of every dump.

**Hosted pre-checks (Claude, read-only, 2026-12-13):**
- last migration `20261212120000` (15 entries);
- pgcrypto in `extensions`;
- no analytics table or function exists (no collisions);
- the helpers it uses exist (`can_read_work`, `is_work_public`, `is_collection_public`,
  `is_admin_aal2`);
- counts: works 11, collections 3, audit 102 (last entry 2026-12-06 14:29 UTC);
- logging: `log_statement=ddl`, no duration logging, no parameters on error, so
  `record_visit`'s arguments are not logged (review F3 condition, extended).

## Readiness

| Check | Result |
|---|---|
| CI on the final file | Database 49065499884 ✅ (14 pgTAP files, generated types equal); Backup restore test 49053093428 ✅; CI 49067010522 ✅; Admin auth 49067010545: Chromium and WebKit 154 passed, 0 failed (the analytics journey, the dashboard and the exact accuracy run; log review ✅); Firefox 26 passed, the only failure the known C2 crash (finding 7) |
| Pre-migration Backup | ✅ **Backup 49070690774** (manual, with originals, owner-authorised 2026-12-13; 05:15 UTC, after the last data change on 2026-12-06):<br>• `db-backup-20261213T051530Z.tar.gz.age`: 4 files, 154,575 bytes, sha256 `4f4c5772696d8b38167d46768ea2b88bb7e0383308838942b976f27185f9b6d1`, artifact kept until 2027-01-12; 4 storage policies saved<br>• `media-backup-20261213T051530Z.tar.gz.age`: 31 files, 266,898 bytes, sha256 `ba70e03c11b13ad0e50a3b13701d3269ce00a243b79c7323ed64d08b363f2d23`, artifact kept until 2026-12-28<br>• Media check: 30 recorded files (9 originals, 21 derived), all present and matching their recorded SHA-256<br>• Sealing: each output checked as age ciphertext (`age-encryption.org/v1` header, not a readable archive); "No plaintext left behind" passed<br>• Log scan: no connection string, password, age secret key, Supabase secret key, JWT, S3 key, project reference or C7 test key; secrets appear only as `***`<br>• Artifact storage: 224 of 400 MB |
| Preconditions reconfirmed | ✅ 2026-12-13 after the Backup (read-only):<br>• last migration `20261212120000` (15 entries); pgcrypto in `extensions`<br>• no analytics table or function; the four helpers present<br>• counts unchanged: works 11, chapters 4, collections 3, media 30, Storage objects 30, profiles 1, comments and reactions 0, audit 102<br>• last changes unchanged: works 2026-12-06 14:18, Storage 13:57, audit 14:29 UTC; auth users 1, MFA factors 1<br>• logging: `log_statement=ddl`, `log_min_duration_statement=-1`, `log_parameter_max_length_on_error=0` |

## 0. Before you start (all must hold)

1. You have explicitly authorised the application.
2. **Backup is green** (manual, with originals), run after the last change on the dev project.
3. Your working copy is clean, on the branch `phase-6-analytics`, and the hash matches. In
   PowerShell, from the project folder:
   ```powershell
   git switch phase-6-analytics
   git pull
   git status
   (Get-FileHash -Algorithm SHA256 supabase\migrations\20261213120000_analytics.sql).Hash.ToLower() -eq '4ca13646a8d33b579b88b49dbceccb9bed1c17b9304f1bf5d4fc027b64aa6723'
   ```
   `git status` must say `nothing to commit, working tree clean`, and the last line must print
   `True`. If it prints `False`, stop and tell Claude.

## 1. Dry run, then apply

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk --dry-run
```

Check the output:
- the `Target:` line names **literary-website-dev (neguwjvndpyeayuxvgtk)**;
- **exactly one** migration is listed: `20261213120000_analytics.sql`.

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
   - the function bodies equal the reviewed file;
   - the six tables have RLS and no grants to API roles, and are empty;
   - `anon` can execute only `catalogue_works`, `work_served_media` and `record_visit` in
     `public`;
   - the reading functions refuse a visitor;
   - counts are unchanged and no audit entry was written;
   - the types match;
   - the advisors show nothing unexpected;
   - the logging settings still hold.
2. Run **Backup** again (post-migration). Its log shows the purge ran before the dump, and the
   dump check confirms no salt or identifier is in the backup.
3. Claude then merges PR #10 into `develop` after its CI passes.
