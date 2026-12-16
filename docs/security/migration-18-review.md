# Migration 18 security review: D5 completion status

**Date:** 2026-12-17 · **Phase:** 7, P7-5 Batch A, item 8 · **Status:** prepared and reviewed;
**not applied** to any hosted project.

| | |
|---|---|
| File | `supabase/migrations/20261217120000_work_completion.sql` (182 lines) |
| SHA-256 | `66eaf944356c52c7a75cc74ebd7d60d889d150285e33aafc1c481c5afccd5fa6` |
| Tests | `supabase/tests/180_work_completion.test.sql` (35 assertions; CI Database workflow, local stack only) |
| Proposal | `docs/plans/phase-7-feature-proposals.md` section 4 (D5); owner decisions Q5, Q7 and Q8; P7-5 authorisation 2026-12-17 |
| Depends on | Migration 17 (`20261216120000_home_favourites.sql`, still unapplied): this file redefines the settings audit function that migration 17 extended and keeps its `featured_rank` entry. The owner applies 17 first, then 18. |

## What it changes

1. **Column** `works.completion text`, null by default: null means not set, or `ongoing`, or
   `complete`. Two constraints: `works_completion_value` allows only those two values, and
   `works_completion_kind` allows a value only on stories, manga and illustrated works. No
   existing row changes: every work starts as not set. Nothing ever sets the value
   automatically (Q5).
2. **Write path:** `private.set_work_completion_apply` is SECURITY DEFINER with
   `search_path = ''`; `public.set_work_completion` is the INVOKER wrapper. Both call
   `private.require_admin_aal2()`. The write is refused for:
   - an unknown or null value (`22023`);
   - another kind (`22023`);
   - an unknown work or a work in Trash (`P0002`).

   `'unset'` clears the status. The function returns the work's slug, so the app can expire its
   caches.
3. **Audit:** `audit_work_settings()` adds `completion` to the keys of migration 17, which are
   all kept. The `works_settings_audit` trigger now also fires on updates of `completion`. The
   audit stores identifiers and values only, never titles or text.
4. **Catalogue:** `private.catalogue_works` and `public.catalogue_works` are dropped and
   recreated with `completion` as their last column. Their bodies, `stable`,
   `security definer` (private) or `invoker` (public), `search_path`, revokes, grants and
   comment are the same as in migration 14.

## Checklist

| Check | Verdict |
|---|---|
| RLS | Unchanged. No table or policy is added. `completion` is read through the table-level `select` that RLS already limits to published rows for visitors, and through the catalogue function. |
| Privileges | No grant is widened. Insert and update on `works` stay revoked from `authenticated` (M6-4); the test checks that `completion` is not writable directly. The new functions are executable by `authenticated` and `service_role` only, never `anon`. The `010_schema_guards` allow-list is unchanged. |
| Definer safety | `search_path = ''`, fully qualified names and `for update` on the row. The function never trusts its caller: the aal2 administrator check runs in both the wrapper and the helper. |
| Input validation | Done twice: zod in the server action (`completionChoiceSchema`), then the database function. The constraints also stop the owner role from storing a wrong value or kind (tested). |
| Protected works | The catalogue returns their status, as approved in Q7. They still have no `opening_doc` and no `chapter_count` (tested). |
| Hidden works | Drafts, unreleased works and works in Trash stay out of the catalogue; the function refuses Trash. A draft may be given a status ahead of publication, which the reader side never sees (tested). |
| Data loss | None on applying. The recovery path drops the column, so recorded statuses would be lost; that is stated in the file header. |
| Audit | One row per real change; none when the value is unchanged; the row names the administrator; `featured_rank` is still audited (all tested). |
| Service-role key | None in reader-reachable code. The admin action uses the reader's own server client, and the database decides. |
| App before and after | The catalogue's `completion` is optional: before the migration it is absent and treated as not set, so today's ending placement stays and no label shows. The admin page reads the column and, if that fails, shows "available once migration 18 is applied". The action maps a missing function (`PGRST202`) to the same message. |

**Findings:** none blocking. One note:

- **N1 (ordering):** migration 18 must follow migration 17. If 17 were never applied,
  applying 18 would still succeed, but it would add `featured_rank` to the audit function
  without 17's other parts. Apply them in order.

## Owner steps (when D5 is wanted on the dev project)

1. Review migration 17 and this file.
2. Make a Backup. Backup 49803667549 is usable only if nothing has changed on the dev project
   since it was taken.
3. Apply 17, then 18.
4. Run the read-only verification. Claude can do it through the Supabase MCP:
   - the column and its two constraints;
   - the two functions and their grants;
   - the catalogue's grants.
5. Make the post-migration Backup.
6. Regenerate the types from the project and compare them with the committed
   `database.types.ts`. They are expected to match, because CI's Database workflow diffs them
   against the local stack.
