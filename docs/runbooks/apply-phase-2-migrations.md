# Runbook: apply the Phase 2 migrations (owner only)

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** the owner has reviewed the SQL and the CI `Database` workflow (`database.yml`) is green.

## 0. Before you start
- CI on the branch is green, including **Database · migrations · pgTAP** (all migrations applied
  from scratch to a throwaway stack, every pgTAP test passing).
- You have read the seven files in `supabase/migrations/` (summary in DATABASE.md §3–§6).
- The dev project is still empty (it was on 2026-12-02), so nothing existing is altered.

## 1. Link the CLI to the **development** project (once)
```powershell
npx supabase@3.5.0 login            # opens the browser; token stays on your machine
npx supabase@3.5.0 link --project-ref <dev-project-ref>
```

## 2. Dry run, then apply
```powershell
npx supabase@3.5.0 db push --dry-run   # lists the 7 migrations it would apply
npx supabase@3.5.0 db push
```
`db push` applies each file in a transaction and records it in
`supabase_migrations.schema_migrations`. If one fails, it stops; nothing after it runs.

> Never run `supabase test db --linked` or `supabase db reset --linked`: the first installs test
> helpers into the hosted database and the second **erases it**.

## 3. Dashboard settings (hosted equivalents of `supabase/config.jsonc`)
| Where | Setting |
|---|---|
| Authentication → Hooks | **Customize Access Token (JWT) Claims** → Postgres function `public.custom_access_token_hook` → enable |
| Authentication → Sign In / Providers → Email | Confirm email **on**; Secure password change **on** |
| Authentication → Sign In / Providers → Email | Minimum password length **12**; require lower, upper case letters and digits |
| Authentication → Multi-Factor | TOTP (authenticator app) **enabled** (free on all plans) |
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
- run the **security and performance advisors** (Phase 2 AC: 0 lints);
- list tables, policies, buckets and migrations, and compare them with DATABASE.md;
- generate `src/lib/supabase/database.types.ts` from the applied schema and commit it
  (CI then checks it stays in sync with the migrations).

## 6. Local environment
Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and the
**publishable** key (Project Settings → API Keys). Secret keys are rejected by the env check.

## Rolling back
Migrations are forward-only. To undo, write a new migration that reverses the change, run it
through CI, and push it the same way. While the project holds no real data, an alternative is
to delete and recreate the dev project, then `db push` again.
