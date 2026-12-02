# Runbook: apply the Phase 2 migrations (owner only)

> **Done for the dev project on 2026-12-03.** The owner applied all seven migrations, set the
> Auth settings, enabled the hook and bootstrapped the admin role; Claude's read-only check
> passed (ROADMAP.md, Phase 2 status). Reuse this runbook for the production project in Phase 7.

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** the owner has reviewed the SQL and the CI `Database` workflow (`database.yml`) is green.

## 0. Before you start
- CI is green on the commit you apply from: the **Database** workflow (`database.yml`) applied
  all seven migrations from scratch, all 169 pgTAP assertions passed, `db lint` was clean and
  the committed types matched (last verified: run 46875889386, commit 431cd87, after the security review).
- You have read the seven files in `supabase/migrations/` (summary in DATABASE.md §3–§6).
- The dev project is still empty. Checked read-only on 2026-12-02: no migration history, no
  tables in `public`, no users, no buckets; Postgres 17.12.
- Your working copy is clean and on the reviewed commit: `git status` shows nothing and
  `git log -1` is the commit CI tested (or a later docs-only commit).

## 1. Sign in to the CLI (once)
```powershell
npx supabase@3.5.0 login     # opens the browser; the access token stays on your machine
```
You need the **development** project's ref (Dashboard → Project Settings → General, or the
subdomain of its API URL). Below it is written `<dev-ref>`. Never use the production ref here.

## 2. Dry run, then apply
> **CLI v3 pushes to the *local* database unless you pass `--remote`.** Always name the project
> explicitly with `--remote=<dev-ref>` so the target can't be mistaken.

```powershell
npx supabase@3.5.0 db push --remote=<dev-ref> --dry-run
```
Check the output:
- the `Target:` line names `<dev-ref>`;
- exactly these seven migrations are listed, in this order: `20261202120000_foundation`,
  `…120100_identity`, `…120200_content`, `…120300_community`, `…120400_audit`,
  `…120500_publishing`, `…120600_storage`;
- no seed or roles are included.

If all three hold, apply:
```powershell
npx supabase@3.5.0 db push --remote=<dev-ref>
```
It lists the changes again and asks for confirmation (default **No**). Answer `y`. If it asks
for the database password, use the one from the dashboard (Project Settings → Database). Don't
put it in a file or in the command line history; type it at the prompt.

Each migration runs in its own transaction and is recorded in
`supabase_migrations.schema_migrations`. If one fails, the CLI stops and nothing after it runs:
**don't retry or improvise**. Copy the error and send it to Claude.

> Never run `supabase test db` or `supabase db reset` against a hosted project: the first
> installs test helpers into it and the second **erases it**. Don't run `supabase config push`
> either; the auth settings in step 3 are set by hand on purpose (OI-16).

## 3. Dashboard settings (hosted equivalents of `supabase/config.jsonc`)
| Where | Setting |
|---|---|
| Authentication → Hooks | **Customize Access Token (JWT) Claims** → Postgres function `public.custom_access_token_hook` → enable |
| Authentication → Sign In / Providers → Email | Confirm email **on**; Secure password change **on** |
| Authentication → Sign In / Providers → Email | Minimum password length **12**; require lower, upper case letters and digits |
| Authentication → Multi-Factor | TOTP (authenticator app) **enabled** (free on all plans) |
| Authentication → Sign In / Providers | **Anonymous sign-ins off** (the default). The policies assume every signed-in user registered with a confirmed email |
| Authentication → URL Configuration | Site URL `http://localhost:3000` for dev; add `http://localhost:3000/**` to redirect URLs |

## 4. Make yourself the administrator
1. Authentication → Users → **Add user** → your email + a strong password → *Auto confirm*.
2. SQL Editor (runs as `postgres`, which is allowed to write `user_roles`):
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = '<your email>'
   on conflict (user_id) do update set role = excluded.role;
   ```
   The grant is recorded in `public.audit_log` (`role.insert`).
3. MFA enrolment happens in the admin area (Phase 3). Until you have an **aal2** session, the
   database grants you **no** admin rights. That is intended (ST-04).

## 5. Ask Claude to verify (read-only)
Claude then uses the read-only MCP to:
- confirm the migration history lists the seven migrations and nothing else;
- run the **security and performance advisors** (Phase 2 AC 6: 0 lints);
- compare tables, RLS, policies, functions, grants and buckets with DATABASE.md and with what
  CI tested (for example: RLS on all 17 public tables, 3 buckets, the hook executable only by
  `supabase_auth_admin`);
- check the hook is enabled and the admin row exists (no personal data is copied out);
- generate types from the dev schema and confirm they are identical to the committed
  `src/lib/supabase/database.types.ts`.

Only after that report does Phase 2 count as complete.

## 6. Local environment
Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and the
**publishable** key (Project Settings → API Keys). Secret keys are rejected by the env check.

## Rolling back
Migrations are forward-only. To undo, write a new migration that reverses the change, run it
through CI, and push it the same way. While the project holds no real data, an alternative is
to delete and recreate the dev project, then `db push` again.
