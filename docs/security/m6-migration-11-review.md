# Migration 11 (M6 hardening): security self-review

File: `supabase/migrations/20261207120000_m6_hardening.sql`.
Plan: `docs/plans/phase-3-m6-hardening-proposal.md`, approved 2026-12-07 (M6-1 to M6-4).
Reviewed 2026-12-07 by Claude, before the owner applies anything.

## 1. What changes

| | Change | Risk addressed |
|---|---|---|
| A | `authenticated` loses insert/update on `works`, `work_sections`, `collection_items`, `work_revisions`; keeps only `collections` (slug, kind, lang, title, description, cover, id on insert) and `work_parts` (slug, title, cover) | OI-33: the aal2 session could bypass version checks and move audit by writing publishing columns directly |
| A | 19 controlled functions move unchanged into `private` as SECURITY DEFINER (`*_apply`), behind `public` invoker wrappers with identical signatures | They must still write the revoked columns |
| B | `move_part` (one transaction, row locks, `part.moved` audit) | OI-36 |
| C | AFTER UPDATE triggers: `work.settings_changed`, `section.details_changed`, `collection.settings_changed` | Cover/PDF/structure changes were unaudited |
| D | `works.reading_direction` (`ltr` default, check constraint) and `set_work_reading_direction` | Per-work direction |
| E | `media-public` set to `public = false`, guarded by an emptiness check | OI-34 N4 |

RLS is unchanged on every table. Delete rights are unchanged.

## 2. Checks

**SECURITY DEFINER helpers (25):** the 19 moved functions, `set_work_media_apply`,
`set_work_reading_direction_apply`, `set_chapter_details_apply`, `keep_unsaved_copy_apply`,
`create_part_apply` and `move_part_audited`.

| # | Check | Result |
|---|---|---|
| 1 | Every helper calls `private.require_admin_aal2()` as its first statement | ✅ Scripted check over all 19 moved bodies, and visible in the 6 new ones. pgTAP 090 checks the body contains the call |
| 2 | No `declare` initializer reads data before that check (an initializer runs before the body, and under SECURITY DEFINER it would read without RLS) | ✅ None of the 19 moved functions has an initializer |
| 3 | `search_path = ''` is pinned, and every reference is schema-qualified | ✅ Moving a function keeps its `proconfig`. The new functions set it. Guarded by `010` and `090` |
| 4 | Helpers are unreachable through the Data API | ✅ They are in `private`, which is not exposed (R4: only `public` and `graphql_public`). Execute is revoked from `public` and `anon`. A reader calling one directly gets 42501 (090) |
| 5 | Wrappers are SECURITY INVOKER, re-check aal2, and are not executable by `anon` | ✅ `010` ("the only SECURITY DEFINER function in public is the auth hook"; "anon cannot execute any function in public") and `090` |
| 6 | Signatures are identical, so the API is unchanged | ✅ The regenerated `database.types.ts` diff contains only additions. Callers are unchanged |
| 7 | Actor attribution is kept (`auth.uid()` reads request claims, not the function owner) | ✅ 090: `work.status` names the admin; `keep_unsaved_copy` sets `created_by` to the admin |
| 8 | Role-dependent code is unaffected by running as the owner | ✅ The only `current_user` checks are the comment and reaction triggers, which none of these functions touch |
| 9 | RLS bypass inside helpers exposes nothing new | ✅ Only the aal2 administrator reaches them, and RLS already shows that role every row |
| 10 | New functions validate their scope | ✅ `set_chapter_details` acts only on a chapter of the named work that is not in Trash; the part's work is enforced by the composite FK (23503); the cover by the trigger (23514). `keep_unsaved_copy` checks the chapter's work (P0002) and fixes the reason. `create_part` locks the work and places the part last. `set_work_media` checks the slot. `set_work_reading_direction` accepts only manga and illustrated works |
| 11 | Audit entries hold ids and values only | ✅ 090 checks no title, text, slug, file name or path appears; entries are written only on real change |
| 12 | `move_part` is atomic | ✅ Row locks plus the deferred unique position. 090: a forced failure after a move leaves positions and audit unchanged; uniqueness holds when checked immediately |
| 13 | E cannot hide a file | ✅ The migration stops (55000) unless `media-public` is empty. Hosted, read-only 2026-12-07: 0 objects |

## 3. Residual items (accepted, not blocking)

- `delete` on `works`, `work_parts` and `collection_items` stays a direct right of the aal2
  administrator under RLS, as before. Purging works still requires Trash and the slug
  confirmation through `purge_work`.
- Draft `version` columns stay directly writable. Drafts are never public, so this only affects
  conflict detection (proposal, section 1).
- `postgres` and `service_role` keep full privileges for recovery. Neither is reachable from
  reader routes.

## 4. Verification evidence

- pgTAP: all suites including the new `090_m6_hardening`. `030`, `050`, `060` and `080` now
  assert the refusals (42501) or use the functions, and their constraint checks run as owner.
- Database workflow: migration-10 guard job, `db lint`, and the type diff.
- CI: unit, build, E2E and accessibility. Admin auth: the full authenticated E2E suite as
  regression, plus the part-move audit and the reading-direction default and visitor override.
- Run ids are recorded in `docs/runbooks/apply-m6-migration-11.md`.
