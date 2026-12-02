# Runbook: apply the Phase 3 milestone 3 migration (owner only)

> **Done 2026-12-03** on the dev project; verified read-only (ROADMAP.md, M3 hosted
> verification). Section 3 remains the live check.

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** you have approved it and the CI **Database** workflow is green on the
> commit you apply from.

One new migration: `supabase/migrations/20261203120000_drafts_autosave.sql`. It changes no
existing data and removes nothing:

| Change | Effect |
|---|---|
| `work_revisions` reason check widened | Adds `before_restore`, `replaced`, `unsaved_copy`; every existing value stays valid |
| `public.save_work_draft(...)` | Autosave and Save with the conflict check (SECURITY INVOKER, aal2 admin only) |
| `public.restore_work_revision(...)` | Restore a version, keeping the current draft first (same rules) |
| `public.editor_recovery_keys` | One random 256-bit key per administrator for encrypted local recovery; RLS: only its own aal2 admin can read, create or delete it |

Until it is applied, the editor on the dev project shows **Save failed** (the save function is
missing) and says local recovery is unavailable. Nothing is lost or damaged by that, but don't
write in the editor until the migration is in.

## 0. Before you start
- CI is green on the commit you apply from: **Database** (pgTAP, lint, types), **CI** and
  **Admin auth**. ROADMAP.md (Phase 3 status, M3) lists the run numbers.
- You have read the migration file (summary above; ADR-026 in ARCHITECTURE.md).
- Working copy clean and on that commit (`git status`, `git log -1`).

## 1. Dry run, then apply
```powershell
npx supabase@3.5.0 login                                   # if not still signed in
npx supabase@3.5.0 db push --remote=<dev-ref> --dry-run
```
Check: the `Target:` line names the **dev** project, and exactly **one** migration is listed:
`20261203120000_drafts_autosave`. Then:
```powershell
npx supabase@3.5.0 db push --remote=<dev-ref>
```
Answer `y` at the prompt; type the database password at the prompt if asked (never on the
command line). If it fails, stop and send Claude the error. Don't retry or edit anything.

> Never run `supabase test db`, `supabase db reset` or `supabase config push` against a hosted
> project.

## 2. Tell Claude
Claude then checks, read-only: the migration history (eight migrations), the two functions
(SECURITY INVOKER, no `anon` execute), the new table's RLS and grants, the security and
performance advisors, and that the generated types match the committed file.

## 3. Live check in the editor (placeholder text only)
1. Sign in at `/admin` and open a placeholder work.
2. Type a line and stop: the status reads **Saving…**, then **Saved at …** within about 3 s.
3. Open the same work in a second tab, type there too: one tab shows **Conflict**; choose either
   option and confirm the other text appears under **History**.
4. Turn the network off (or use the browser's offline mode), type, see **Offline**; turn it
   back on and see **Saved at …**.
5. In **History**, restore an earlier version and check the text, then check that the version
   you replaced is listed as "Before restoring an earlier version".

Real literature still waits for backups to be configured and a backup verified
(`docs/runbooks/backup-restore.md`).
