# Runbook: apply migration 14, protected works (owner only)

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** you have explicitly authorised it. The security review is
> `docs/security/phase-5-migration-14-review.md`; the design is ADR-029 and
> `docs/plans/phase-5-c7-protected-works.md`.

## What it does

| File | SHA-256 (as reviewed) |
|---|---|
| `20261212120000_protected_works.sql` | `b8f9b846165c9731fa7f8882fd679df6d154ab2582efefedab2468c7a4971149` |

It runs as one transaction:
- **An access level for every work** (`public` or `protected`). Every existing work becomes
  `public`, and nothing about public works changes.
- **Row-level protection** (option R, your decision of 2026-12-12). A protected work's row,
  chapters, files (except its catalogue cover), comments, reactions and totals are readable
  only by:
  - email-verified readers with a valid grant;
  - you, with MFA.
- **The catalogue function** `catalogue_works()`, which shows every listed work's approved
  fields only.
- **Keys:**
  - bcrypt hashes in private tables;
  - per-account limits, 5 a minute and 20 a day;
  - the guessing alert;
  - your pause switch;
  - grants, with revocation;
  - audit entries that never contain the key.

It replaces 8 policies and 4 helper functions, adds 3 private tables and 26 functions, and
widens one check constraint. No existing row is rewritten.

**Hosted pre-checks (Claude, read-only, 2026-12-12):**
- last migration `20261211120000`;
- pgcrypto is in `extensions`;
- no name collisions (type, column, tables, functions);
- all 8 policies it replaces exist;
- counts: works 11, chapters 4, revisions 58, audit 102 (last entry 2026-12-06 14:29 UTC),
  media 30, profiles 1, roles 1, comments 0, reactions 0, reports 0, rate events 0;
- last data changes: works 2026-12-06 14:18, drafts 13:54, Storage 13:57 UTC;
- hosted logging settings checked (review F3).

**Effect on the site:**
- None until the C7 application is merged, and that happens only after this migration.
- The existing application is verified against it (Admin auth 48874834471).
- No work becomes protected until you protect one in the admin panel.

## Readiness

| Check | Result |
|---|---|
| CI on the final file | Commit `bfbf48c`: Database 48880398645 ✅ (13 pgTAP files, 798 tests, generated types equal); CI 48880398656 ✅ (typecheck, lint, format, unit, build, E2E, accessibility); Admin auth 48880398683: **121/121** (Chromium 110, every authenticated suite including both C7 journeys; WebKit 11, the reader journeys only); Firefox only the known C2 page crash (finding 7, a pre-launch gate) |
| Pre-migration backup | ✅ **Backup 48977882821** (manual, with originals, owner-authorised; 2026-12-12 13:07 UTC, after the last data change on 2026-12-06): `db-backup-20261212T130734Z.tar.gz.age` (4 files, 148,221 bytes, sha256 `c623bb470610b195cd8eb1f5fd4975d5f3659079c39fc8ffb9cdea942063f604`, kept until 2027-01-11) and `media-backup-20261212T130734Z.tar.gz.age` (31 files, 266,896 bytes, sha256 `c8d1c09b5c1a212ce448e9171f4560b4fe9dc2b6b4c959c60324e07620c998d5`, kept until 2026-12-27). Media check: 30 recorded files (9 originals, 21 derived), all present and matching their recorded SHA-256. Every file checksummed into `SHA256SUMS` before sealing; output verified as age ciphertext; plaintext shredded; the "No plaintext left behind" step passed. Log scan: no connection string, password, age key, Supabase secret, JWT, S3 key or C7 test key; secrets appear only as `***`. Artifact storage 372 of 400 MB |
| Preconditions reconfirmed | ✅ 2026-12-12 after the Backup (read-only): last migration `20261211120000`; pgcrypto in `extensions`; no collisions (type, column, 3 tables, 26 functions); all 8 replaced policies and 4 replaced functions present; counts unchanged (works 11, chapters 4, revisions 58, audit 102, media 30, Storage objects 30, profiles 1, comments, reactions, reports and rate events 0); last changes unchanged (works 14:18, revisions 14:26, Storage 13:57, audit 14:29 UTC on 2026-12-06); logging settings as in review F3. The file is unchanged since commit `2337e76`, before the reviewed commit `bfbf48c` |

## 0. Before you start (all must hold)

1. You have explicitly authorised the application.
2. **Backup is green**, run after the last change on the dev project (done: run 48977882821).
3. Your working copy is clean, on the branch `feat/c7-protected-works`, and the hash matches.
   In PowerShell, from the project folder:
   ```powershell
   git switch feat/c7-protected-works
   git pull
   git status
   (Get-FileHash -Algorithm SHA256 supabase\migrations\20261212120000_protected_works.sql).Hash.ToLower() -eq 'b8f9b846165c9731fa7f8882fd679df6d154ab2582efefedab2468c7a4971149'
   ```
   `git status` must say `nothing to commit, working tree clean`, and the last line must print
   `True`. If it prints `False`, stop and tell Claude.

## 1. Dry run, then apply

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk --dry-run
```

Check the output:
- the `Target:` line names **literary-website-dev (neguwjvndpyeayuxvgtk)**;
- **exactly one** migration is listed: `20261212120000_protected_works.sql`.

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
   - the policies are the new ones;
   - the three private tables have RLS and no grants;
   - anon can execute only `catalogue_works` and `work_served_media`;
   - every work is `public`;
   - counts are unchanged and no audit entry was written;
   - the types match;
   - the advisors show nothing unexpected.
2. Run **Backup** again (post-migration backup).
3. Claude then merges the C7 application into `develop` (PR #8) after its CI passes.

## 4. Hosted completion record (2026-12-12)

Applied by the owner 2026-12-12. Verified by Claude, read-only (Supabase MCP and plain
visitor requests with the publishable key; no write, no sign-in).

| Check | Result |
|---|---|
| Migration history | `20261212120000 protected_works` is the latest of 15 entries |
| Function bodies | All 30 functions created or replaced by the file are **byte-identical** to the reviewed file (MD5 of each hosted body equals the body in the file); every one `search_path=''`; private helpers definer, public wrappers invoker; nothing executable by `PUBLIC`; `note_key_failure` and the search trigger not executable by API roles |
| Policies | The 8 replaced policies carry the new names; no old one remains |
| Private tables | `work_access_keys`, `work_access_grants`, `work_key_failures`: RLS on, no grants to API roles (owner only), all empty |
| Visitor surface | In `public`, `anon` can execute only `catalogue_works` and `work_served_media`. Over the Data API as a visitor: works rows 8 = catalogue rows 8; the catalogue returns exactly the 13 allow-listed fields; no protected entry; all 10 access functions refused (HTTP 401, 42501); the private tables not reachable (406 for the `private` profile, 404 in `public`) |
| Data | Every work `public`; column `not null default 'public'`; counts unchanged (works 11, chapters 4, revisions 58, media 30, Storage objects 30, profiles 1, comments, reactions, reports and rate events 0); audit 102, last entry still 2026-12-06 14:29 UTC (no entry written); last changes unchanged (works, revisions, Storage); auth users 1, MFA factors 1 |
| Rate limiter | `rate_events_action_check` allows `work_key` |
| Types | The C7 functions, their arguments and results, the enum and the `works.access_level` column equal the committed `database.types.ts` |
| Advisors | Security: the accepted OI-23 WARN; INFO "RLS enabled, no policy" for the 4 private tables (by design: reached only through definer functions). Performance: INFO "no primary key" on the two append-only private event tables and 19 unused indexes (OI-24, no traffic). Nothing new needing action |
| Logging (review F3) | Unchanged: `log_statement=ddl`, `log_min_duration_statement=-1`, `log_parameter_max_length_on_error=0`, `pgaudit.log=none`, `auto_explain.log_min_duration=10000`; `authenticated` and `authenticator` 8 s, `anon` 3 s. The condition holds |
| Post-migration Backup | ✅ **48978985440** (with originals): `db-backup-20261212T131930Z.tar.gz.age` (4 files, 154,546 bytes, sha256 `5b5d15602e1e23ae8e6f6e60f39af1720e08203c53448d91f077eb29a28a55bf`, until 2027-01-11); `media-backup-20261212T131930Z.tar.gz.age` (31 files, 266,819 bytes, sha256 `e9607988fa85134fa9f0ec9903bdd7c3964d0c856babd128ba21d6988c53cf53`, until 2026-12-27); 30 media files matching; plaintext shredded; no credential or key in the log |

**Not verifiable on the hosted project without writing:** protecting a work, a reader's unlock,
key changes, revocation and the limits. No work is protected yet, and Claude does not write to
the hosted project or sign in. These behaviours are proven by pgTAP `120_protected_works` and
the two C7 E2E journeys against the same migration (CI), and the hosted function bodies are
identical to the tested ones.

**Integration:** PR #8 merged into `develop` 2026-12-12 13:29 UTC by fast-forward to the tested
commit `34475e1`. Integrated runs on `develop`: CI 48979910584 ✅ (358 unit, 256 E2E passed,
24 skipped by design); Database 48979910561 ✅ (13 files, 798 tests); Backup restore test
48979910621 ✅; Repository guard ✅; Admin auth 48979910657: **121/121** (Chromium 110, every authenticated suite; WebKit 11, reader journeys only);
Firefox reader journeys 10/11, the failure being the known C2 page crash (finding 7, a
mandatory pre-launch gate, not passed).

## Release gates (unchanged)

- **Option B:** a full hosted database and media restoration rehearsal, before launch and
  before valuable original files are uploaded.
- **Released-Firefox manual check** (finding 7), C1 hosted acceptance, Nepali wording review,
  screen-reader listening, hosted media, production email, Turnstile decision.
- **Logging condition (review F3):** re-check before launch.
