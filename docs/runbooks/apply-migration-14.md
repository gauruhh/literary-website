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
| CI on the final file | Commit `bfbf48c`: Database 48880398645 ✅ (13 pgTAP files, 798 tests, generated types equal); CI 48880398656 ✅ (typecheck, lint, format, unit, build, E2E, accessibility); Admin auth 48880398683: Chromium and WebKit **121/121**, both C7 journeys included; Firefox only the known C2 page crash (finding 7, a pre-launch gate) |
| Pre-migration backup | **To do, on your authorisation:** a manual **Backup** run with originals, as for migration 13. The latest backup (scheduled run 48764286326, 2026-12-11 10:30 UTC) is database-only; the latest media backup (48551719879, 2026-12-10) still postdates the last Storage change (2026-12-06), but a fresh full run is the rule |
| Preconditions reconfirmed | Claude repeats the read-only checks above just before you apply |

## 0. Before you start (all must hold)

1. You have explicitly authorised the application.
2. **Backup is green**, run after the last change on the dev project.
3. Your working copy is clean and on the branch or commit Claude names, and the hash matches:
   ```powershell
   git status
   git pull
   Get-FileHash supabase\migrations\20261212120000_protected_works.sql
   ```
   The hash must equal the one in the table above.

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

## Release gates (unchanged)

- **Option B:** a full hosted database and media restoration rehearsal, before launch and
  before valuable original files are uploaded.
- **Released-Firefox manual check** (finding 7), C1 hosted acceptance, Nepali wording review,
  screen-reader listening, hosted media, production email, Turnstile decision.
- **Logging condition (review F3):** re-check before launch.
