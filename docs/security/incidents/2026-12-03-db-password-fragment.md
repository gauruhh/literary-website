# Incident 2026-12-03: fragment of the dev database password in a public workflow log

Status: **contained** (2026-12-03). The first backup with the rotated password succeeded
and its log shows no credential; two items remain open (section 7).
Severity: medium (development project, placeholder content only; partial credential).
This record deliberately contains no credential, fragment, host name or project reference.

## 1. Summary
The first real run of the Backup workflow failed while connecting to the **dev** database.
The connection string's password contained URL special characters; `psql` rejected the
string and its error message quoted part of it: a fragment of the password plus the pooler
host. The repository is public, so the run log was publicly readable until the owner
deleted it. No backup was made and no data left the database in that run.

## 2. Timeline (UTC)
| Time | Event |
|---|---|
| 05:50 | Owner adds `SUPABASE_DB_URL` (Session pooler string, password with symbols) |
| 05:56 | Backup run starts; `psql` refuses the URL and prints a fragment in the log (run failed) |
| ~06:00 | Claude reports the exposure; Claude's attempt to delete the log is blocked by its permission system; the owner is asked to delete it |
| 06:03 | Postgres logs one **failed** password authentication for user `postgres` (see 4) |
| before 06:10 | Owner deletes the run's logs and rotates the database password (40 letters and digits) |
| 06:10 | Owner updates `SUPABASE_DB_URL` |
| 06:2x | Fix `7c20860`: strict URL check before any tool sees it; whole password masked |
| later | Check moved to `scripts/backup/check-db-url.sh` with CI tests using fake credentials (malformed URLs, `psql` and `supabase db dump` authentication failures) |

## 3. Cause
- The workflow passed the secret straight to tools. GitHub masks a secret's **whole** value
  in logs but not fragments, and `psql` echoes the part of a malformed URL it cannot parse.
- The masking added earlier the same day split the URL at the first `@`; the password
  itself contained `@`, so the remainder was not masked.
- The setup guide said a generated password would contain only letters and digits; the
  password used contained symbols. The guide now generates one locally.

## 4. Investigation (read-only, Supabase MCP and GitHub API)
**Verified**
- The run's log returns 404 from GitHub (run and job endpoints); the local `gh` cache copy
  on the development machine was deleted. Claude's local copy was deleted.
- No backup artifact was produced by the failed run (upload step skipped).
- Postgres logs for 05:00–07:05: one failed password authentication for `postgres` at
  06:03:31, arriving from the Supabase pooler's own network (the client behind the pooler is
  not recorded in the available logs). No other authentication errors.
- Current sessions: only Supabase's own services (PostgREST, storage, pooler, exporter).
- No audit-log entries, no changes to works, drafts, collections, storage objects, auth
  users or app roles after 05:40. Login roles are Supabase's standard set. RLS is enabled on
  every table in `public` and `private`.
- Schema: the 9 applied migrations match the repository; every hosted table (18) and
  function (23) in `public` matches the committed generated types; enums unchanged; no
  subscriptions, foreign servers or cron; standard event triggers and publication.

**Cannot be confirmed with the available logs**
- **Successful** logins are not logged on this plan's configuration, so a successful
  connection with the old password during the window cannot be ruled out by logs alone.
  Mitigating evidence: only a fragment was exposed; the single recorded attempt failed; no
  data, role, policy or schema change is visible.
- The source of the 06:03:31 failed attempt (the owner was asked whether it was theirs).
- That the old password no longer works: not tested, because that would require the old
  password. The owner confirms the rotation; the next backup proves the new one works.
- Whether anyone downloaded the log before deletion (GitHub shows no access logs for this).
- Function bodies and policy definitions were not byte-compared with the migrations (names,
  counts, privileges and RLS were); the next `database.yml` run can add that comparison.

## 5. Fixes
- `scripts/backup/check-db-url.sh`: the URL must be the Session pooler form with a password of
  16+ letters and digits; otherwise the run stops with a generic message before any tool sees
  it. The whole password and the user are masked, even if the password contains `@`.
- Tested in `backup-restore-test.yml` with fake credentials: malformed URLs refused without
  echo; `psql` and `supabase db dump` authentication failures do not print the password.
- Setup guide: generate the password locally (letters and digits) instead of relying on the
  dashboard generator.

## 6. Verification after the fix (2026-12-03)
- CI on `bc0657b`: the credential tests passed (malformed URLs refused without echo;
  `psql` and `supabase db dump` authentication failures do not print the password).
- Backup run 47049870031 (06:25 UTC) succeeded with the rotated password. Its log was checked:
  no connection string, password, user or project reference; the password and user appear
  only as `***`; no SQL content. The Supabase CLI prints the shared regional pooler host name
  (not a credential).

## 6a. Follow-up review (2026-12-03, read-only, Supabase MCP)
**Verified**
- **Sessions after the rotation.** Changing a Postgres password does not close connections
  that are already open, so a session opened with the old password could in principle have
  survived. At 10:15 UTC no session of the `postgres` user was open at all. The only
  sessions older than the rotation belong to Supabase's own services, each with its own
  credentials: PostgREST (`authenticator`, since 2026-12-02) and platform monitoring
  (`supabase_admin`). The pooler's session (`pgbouncer`) started after the rotation.
- **Roles.** Login roles are Supabase's standard set plus `cli_login_postgres`, the Supabase
  CLI's temporary role for linked commands (e.g. applying migrations). Its password expired on
  2026-12-02 at 16:46 UTC, before the incident; it has no session. No unexpected superuser or
  BYPASSRLS role.
- **Persistence.** No subscriptions or foreign servers; event triggers, extensions and the
  publication are Supabase's standard set plus our migrations' extensions; the only trigger on
  `auth` tables is ours (`on_auth_user_created`).
- **Function bodies.** All 52 functions in `public` and `private` match the bodies in
  `supabase/migrations/` byte for byte (MD5 of the stored source vs. the migration text).
  This closes the comparison left open in section 4.
- **Policies.** 51 policies (public, private, storage), the same number a migrations-built
  database has in the restore drill.
- **Host masking.** `check-db-url.sh` now also masks the database host (commit `823730a`,
  tested with fake values in CI). The CLI line "Target: custom Postgres (…)" will show `***`.

**Still cannot be established**
- Whether anyone connected **successfully** with the old password between about 05:56 and the
  rotation: successful logins are not logged on this plan, and a session that has since closed
  leaves no trace in `pg_stat_activity`. Nothing visible changed (data, roles, functions,
  policies), but a read-only connection would leave no mark.
- Who made the failed attempt at 06:03:31 (open item 1).
- Whether the deleted log was read or downloaded before deletion.

**Further measures considered (none taken without the owner's approval)**
- Not needed now: the password is rotated, no `postgres` session survives, and nothing
  persistent was found. Admin web sessions and MFA are unrelated to the database password
  (they are Supabase Auth sessions) and were not changed.
- Optional: restrict database connections to known networks (Supabase network restrictions).
  Not practical while GitHub-hosted runners, whose addresses change, run the backup.
- Before launch: the production project gets its own, never-exposed password (Phase 7).

## 7. Open items
1. **Unresolved by owner decision (2026-12-03):** the origin of the failed authentication at 06:03:31 UTC stays unknown; it is not attributed to the owner or anyone else unless evidence establishes it. (Original note: ask the owner whether it was theirs.) If not, it was
   an attempt with a wrong password (it failed; the password has since been rotated).
2. ~~Optional hardening: also mask the pooler host name in the Backup log.~~ Done (`823730a`).
