# Runbook: apply the Phase 3 milestone 4 migration (owner only)

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** you have approved it and the CI **Database** workflow is green on the
> commit you apply from.

One new migration: `supabase/migrations/20261203130000_publishing_workflow.sql` (ADR-027).
It changes no existing rows and deletes no data.

| Change | Effect |
|---|---|
| `work_sections.deleted_at` (new, empty column) | Chapters can go to Trash; a chapter in Trash is never public |
| `publish_work(uuid)` → `publish_work(uuid, integer)` | Publishing names the previewed draft version; a newer draft is refused. Same for `publish_section`. The old one-argument versions are removed (the app never called them) |
| Delete policies on `works`, `work_sections`, `collections` | Permanent deletion only for works and chapters already in Trash, and for unpublished collections, even through the admin's own API access |
| New functions (all SECURITY INVOKER, aal2 admin only, no `anon`) | `create_work`; chapters: `create_section`, `save_section_draft`, `restore_section_revision`, `unpublish_section`, `move_section`, `trash_section`, `restore_section`, `purge_section`; works: `trash_work`, `restore_work`, `purge_work`; collections: `publish_collection`, `unpublish_collection`, `add_collection_item`, `remove_collection_item`, `move_collection_item` |
| Audit triggers | Chapters, collections and collection entries are recorded in the audit log |

**Effect on the current site:** none visible. Today's editor doesn't use any of the removed or
new functions. The new screens (preview, publish, Trash, chapters, collections, export) arrive
in the following M4 steps and need this migration; on a project without it they show an error
and change nothing.

## 0. Before you start
- CI is green on the commit you apply from: **Database** (pgTAP, lint, types), **CI** and
  **Admin auth**. ROADMAP.md (Phase 3 status, M4) lists the run numbers.
- You have read the migration file (summary above; ADR-027 in ARCHITECTURE.md).
- Working copy clean and on that commit (`git status`, `git log -1`).

## 1. Dry run, then apply
```powershell
npx supabase@3.5.0 login                                   # if not still signed in
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk --dry-run
```
Check: the `Target:` line names **literary-website-dev** (`neguwjvndpyeayuxvgtk`), and exactly
**one** migration is listed: `20261203130000_publishing_workflow`. If anything else is listed,
stop and send Claude the output. Then:
```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk
```
Answer `y` at the prompt; type the database password at the prompt if asked (never on the
command line). If it fails, stop and send Claude the error. Don't retry or edit anything: the
migration runs in one transaction, so a failure leaves the database as it was.

> Never run `supabase test db`, `supabase db reset` or `supabase config push` against a hosted
> project.

## 2. Tell Claude
Claude then checks, read-only:
- migration history (nine migrations);
- the old one-argument `publish_work`/`publish_section` are gone;
- every new function is SECURITY INVOKER with a pinned `search_path` and no `anon` execute;
- the three delete policies and the chapter select policy;
- the audit triggers;
- that your placeholder work is unchanged;
- the security and performance advisors;
- that the generated types match the committed file.

## 3. Live check
Comes with the M4 report, once the publishing screens exist (placeholder text only).
