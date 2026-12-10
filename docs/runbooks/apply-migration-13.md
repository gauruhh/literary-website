# Runbook: apply migration 13, reader engagement (owner only)

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** you have explicitly authorised it. The security review is
> `docs/security/phase-5-migration-13-review.md`.

## What it does

| File | SHA-256 (as reviewed) |
|---|---|
| `20261211120000_reader_engagement.sql` | `32a62560c9077bcba2d8351861b12523f3363f6e016afbc96df0b0c25de08ab0` |

It is one transaction:
- **Comments are post-moderated** (your decision of 2026-12-10, ADR-018 revised):
  - an email-verified reader's comment is public once the database checks pass;
  - readers edit only their own public comments, and an edit can never bring back a hidden or
    spam comment;
  - comments held under the old policy are never published automatically.
- **A database limiter** that deleting and re-posting cannot reset (OI-21). Readers can never
  read or change its records.
- **An audit entry** when you remove a reader's comment.
- **`delete_own_account()`:**
  - it deletes only the calling reader's own account;
  - it is refused for the administrator;
  - it needs a password sign-in within the last five minutes.

It changes two comment policies and three trigger functions, and adds one private table and
six functions. No existing row changes.

**Hosted pre-checks (Claude, read-only, 2026-12-10):**
- last migration `20261210120000`;
- no name collisions;
- both policies it replaces exist;
- counts: works 11, chapters 4, revisions 58, audit 102, media 30, profiles 1, roles 1;
- comments, reactions and reports are all 0;
- last audit entry 2026-12-06 14:29 UTC.

**Effect on the site:** none visible until the C2 to C4 screens ship. Reading stays free and
unchanged.

## Readiness

| Check | Result |
|---|---|
| CI on the final file | Database 48500540724: pgTAP all 12 files passed, including `010_schema_guards`, `040_community` (rewritten for post-moderation) and `110_reader_engagement`; the only failure was the types diff, fixed by committing the generated types. Confirmed on the types commit: Database 48500915569 ✅ (12 files, 685 tests, generated types equal the committed types), CI 48500915555 ✅, Admin auth 48500915595 ✅ (103/103) |
| Pre-migration backup | ✅ **Backup 48504453484** (2026-12-10 08:25 UTC, started by Claude on the owner's authorisation, originals included): database `db-backup-20261210T082531Z.tar.gz.age` (4 files, sha256 `91eaa737…a07865`); media `media-backup-20261210T082531Z.tar.gz.age` (30 recorded: 9 originals, 21 derived, all present and matching; sha256 `2b50b555…75efc0`); "No plaintext left behind" passed; log scanned: no connection string, key or token |
| Preconditions reconfirmed | 2026-12-10 after the backup, read-only: last migration `20261210120000`; no name collisions; both replaced policies present; counts unchanged (works 11, chapters 4, revisions 58, audit 102, media 30, profiles 1, roles 1, comments 0, reactions 0, reports 0); last audit entry 2026-12-06 14:29 UTC; file hash equals the table above (committed in 0e587a6, unchanged since) |
| Reconfirmed again (2026-12-10, before handing over the commands) | Hosted read-only: last migration `20261210120000`; the same counts; last change to works 2026-12-06 14:18 UTC and to storage 2026-12-06 13:57 UTC, both before Backup 48504453484 (08:25 UTC 2026-12-10), so that backup is still the valid pre-migration backup; its artifacts are still available (media until 2026-12-25). Local: the file hash is unchanged, and it is the only migration newer than the hosted project's. The application code shipped since (C2a) is verified against it in CI (Admin auth 48542325909) |
| Security reconfirmation | Re-authentication cannot be renewed by refresh, by other session renewal or by client values; rate limits and moderation hold for direct requests (hosted API exposes only `public` and `graphql_public`): review section 6 |

## 0. Before you start (all must hold)

1. You have explicitly authorised the application.
2. **Backup is green**, run after the last change on the dev project (done: 48504453484).
3. Your working copy is clean and on `develop`:
   ```powershell
   git status
   git pull
   Get-FileHash supabase\migrations\20261211120000_reader_engagement.sql
   ```
   The hash must equal the one in the table above.

## 1. Dry run, then apply

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk --dry-run
```

Check the output:
- the `Target:` line names **literary-website-dev (neguwjvndpyeayuxvgtk)**;
- **exactly one** migration is listed: `20261211120000_reader_engagement.sql`.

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
   - `private.rate_events` has RLS and no grants to anon or authenticated;
   - anon cannot execute `delete_own_account`;
   - counts are unchanged and no audit entry was written;
   - the types match;
   - the advisors show nothing new.
2. Run **Backup** again (post-migration backup).

## Hosted completion record

Recorded separately from the implementation and CI verification. **Hosted completion:
2026-12-10.** Applied by the owner; every check below by Claude, read-only, except the backup
(an existing workflow, started on the owner's authorisation).

| Step | Result |
|---|---|
| Applied | Migration `20261211120000_reader_engagement` is listed on the hosted project (now the newest) |
| No other change in between | Counts equal the pre-migration record: works 11, chapters 4, revisions 58, audit 102 (last entry 2026-12-06 14:29 UTC, so the migration wrote no audit entry), media 30, profiles 1, roles 1, comments 0, reactions 0, reports 0; `private.rate_events` empty |
| Function bodies equal the reviewed file | MD5 of each body on the hosted project equals the body in the file (SHA-256 `32A62560…08AB0`) for all nine: `private.take_rate`, `is_email_confirmed`, `check_comment_body`, `comments_before_insert`, `comments_before_update`, `audit_comment_removal`, `reactions_before_insert`, `delete_own_account`, and `public.delete_own_account` |
| Function properties | Definer functions (`take_rate`, `is_email_confirmed`, `audit_comment_removal`, `private.delete_own_account`) have `search_path=""`; `public.delete_own_account` is an invoker; **anon can execute none of the nine**; `audit_comment_removal` is not executable by readers either |
| Policies | Comments: "approved on public works, own, or admin" (select), "readers add public comments to open works" (insert), "edit own public, or admin moderates" (update), "delete own, or admin" (delete); the two replaced policies are gone |
| Triggers | Comments: before insert, before update, count, moderation audit, **removal audit** (new); reactions: before insert, count |
| Limiter table | `private.rate_events`: RLS on, **no grants** to anon, authenticated or public; not reachable through the API (the hosted API exposes only `public` and `graphql_public`) |
| Types | The hosted public schema generates the same tables and the same 37 functions as the committed `database.types.ts`; `delete_own_account` has the same signature |
| Advisors | Security: new INFO `rls_enabled_no_policy` on `private.rate_events` (**by design**: no direct access; only the definer `take_rate` writes it); the existing WARN `auth_leaked_password_protection` (OI-23, accepted). Performance: new INFO `no_primary_key` on `private.rate_events` (**by design**: append-only event log, read through its index) and `unused_index` on `rate_events_user_action_idx` (empty table; expected, as OI-24). Nothing else new |
| Post-migration backup | ✅ **Backup 48551719879** (2026-12-10 13:01 UTC, originals included): database `db-backup-20261210T130134Z.tar.gz.age` (4 files, sha256 `e60aceda…3f149`, kept until 2027-01-09); media `media-backup-20261210T130134Z.tar.gz.age` (30 recorded: 9 originals, 21 derived, all present and matching; 31 files; sha256 `f2911dd2…81ef`, kept until 2026-12-25); 4 storage policies saved; temporary files shredded; log scanned: secrets appear only masked (`***`), no connection string, key or token |

Application code using the migration (C2a to C4) is verified in CI against the same file; its
hosted use waits for a deployment, which needs separate approval.

## Release gates (unchanged)

- **Option B:** a full hosted database and media restoration rehearsal, before launch and
  before valuable original files are uploaded.
- **Turnstile:** only after its review and your activation.
- **Production email provider:** chosen before launch.
