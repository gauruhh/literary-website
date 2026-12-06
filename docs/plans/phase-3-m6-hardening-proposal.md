# Phase 3 M6: hardening and review. Consolidated migration 11 proposal

**Status:** proposal, 2026-12-07, awaiting owner approval. Nothing is written or applied yet.
M5 closed 2026-12-07 (`docs/runbooks/m5-owner-acceptance.md`).

## 1. Scope

One forward migration (11) and the application changes it needs:

| | Item | Source |
|---|---|---|
| A | Tier 2 permissions: protected columns written only through controlled functions | OI-33; review `docs/security/m5-migration-10-review.md` section 4, F9 |
| B | Transactional, audited `move_part` | OI-36 |
| C | Audit of cover, PDF and chapter-structure changes | M5 checkpoint 2 proposal, item 15 |
| D | Per-work reading direction | M5 deferral |
| E | `media-public` bucket made private | OI-34 N4 |

**Not in scope:**
- OI-26 (real 404s): Phase 4, before deployment.
- The other OI-34 items (N1, N2, N5, R2, R3 route test, R4 re-check): application tests in M6, no migration.
- Option B: a separate approval (second hosted project).
- Draft `version` columns: drafts are never public, and a direct write only affects conflict detection.
- Visual redesign: deferred until core features are done.

## 2. Current state (read-only, hosted, 2026-12-07)

RLS admits writes only from the aal2 administrator, so **no visitor or reader can write any of
this**. The gap is that the administrator's own session can write protected columns directly through
the Data API, which skips version checks and move audit. Live column privileges of `authenticated`:

| Table | Directly updatable today | Written by controlled functions |
|---|---|---|
| `works` | every column (status, snapshot, `published_*`, `deleted_at`, `scheduled_for`, cover, PDF, …) | `create_work`, `publish_work`, `unpublish_work`, `trash_work`, `restore_work`, `purge_work` |
| `work_sections` | `position, slug, status, title, published_doc, reading_minutes, published_at, deleted_at, part_id, cover_media_id` | `create_section`, `move_section`, `publish_section`, `unpublish_section`, `trash_section`, `restore_section`, `purge_section` |
| `collection_items` | `collection_id, work_id, position` | `add_`, `move_`, `remove_collection_item` |
| `collections` | every column, including `status, published_at` | `publish_collection`, `unpublish_collection` |
| `work_revisions` | insert and update of every column (including `reason`) | the save, publish and restore functions |
| `work_parts` | `position, slug, title, cover_media_id` (Tier 1) | none: the app writes directly (OI-36) |

The application writes directly only in:
- `attachMedia` (`works.cover_media_id`/`pdf_media_id`);
- `setChapterDetails` (`work_sections.part_id`/`cover_media_id`);
- `createPart`, `updatePart`, `movePart`, `deletePart` (`work_parts`);
- `keepUnsavedCopy` (`work_revisions` insert);
- collection create, update and delete (`collections` title, description, slug).

## 3. Design

**Pattern (already approved and in use for moves, ADR-020/021):**
1. Revoke the column privileges from `authenticated`, then grant back only the safe ones.
2. Each controlled public function stays `security invoker` and calls `private.require_admin_aal2()`.
3. The write moves into a `private` SECURITY DEFINER helper that re-checks aal2. The schema guards
   are unchanged.
4. `postgres` and `service_role` keep full privileges for emergency recovery. Neither is reachable
   from reader routes.

### A. Permissions after migration 11 (`authenticated`, under the unchanged RLS)

| Table | Direct insert | Direct update | Through functions |
|---|---|---|---|
| `works` | none | none | the existing six, plus `set_work_media(work, slot, media)` and `set_work_reading_direction(work, dir)` |
| `work_sections` | none | none | the existing seven, plus `set_chapter_details(section, part, cover)` |
| `collection_items` | none | none | the existing three |
| `collections` | `slug, kind, lang, title, description, cover_media_id` | `title, description, slug, cover_media_id` | `publish_`/`unpublish_collection` keep `status, published_at` |
| `work_revisions` | none | none (revisions become immutable) | the existing functions, plus `keep_unsaved_copy(work, section, title, doc)` with a fixed `reason` |
| `work_parts` | none | `slug, title, cover_media_id` | `create_part(work, slug, title, cover)` (next free position) and `move_part` (B) |

`works` columns with no interface yet (`comments_enabled`, `featured_rank`,
`pdf_download_allowed`, `scheduled_for`, `translation_group`) also stop being directly writable.
Each will get its own function when its feature is built (decision M6-4).

### B. `move_part(p_part_id, p_direction)`

This is the `move_section_audited` technique:
- the direction must be −1 or 1;
- the parts of the work are locked `for update`;
- the swap happens in one transaction;
- the audit entry `part.moved` records `{from, to, swapped_with, work_id}`.

A failure leaves both positions unchanged. `movePart` becomes one RPC call, and its
"put it back" recovery code is removed.

### C. Audit (ids only, never content)

| Change | Audit action | Meta |
|---|---|---|
| `works.cover_media_id`, `pdf_media_id`, `pdf_download_allowed`, `reading_direction` | `work.settings_changed` | changed field names, old and new ids or values |
| `work_sections.part_id`, `cover_media_id` | `section.details_changed` | old and new part and cover ids |
| `collections.cover_media_id` | `collection.settings_changed` | old and new id |

These are AFTER UPDATE triggers that fire only when a value really changes, using the existing
`private.audit` writer. Part changes are already audited.

### D. Per-work reading direction

1. Add `works.reading_direction text not null default 'ltr' check (reading_direction in ('ltr','rtl'))`.
   Existing rows get `ltr`; no other data changes.
2. Grant `select` on the column to `anon`. RLS still shows only published works.
3. The public chapter page passes it to the reader as the default.
4. A reader who has chosen a direction keeps their saved choice (decision M6-2).
5. The work's settings form gets a "Reading direction" select (manga and illustrated only), with
   `en` and `ne` strings.

The setting applies immediately, like a cover; it is not part of the published snapshot
(decision M6-2).

### E. `media-public`

The migration first fails unless the bucket is empty; it has been empty and unwritable since
migration 10. It then sets `public = false`. No policies are added.

## 4. Application changes

- `src/features/media/actions.ts`: the attach action calls `set_work_media`.
- `src/features/structure/actions.ts`:
  - `createPart` calls `create_part`;
  - `movePart` calls `move_part`;
  - `setChapterDetails` calls `set_chapter_details`;
  - `updatePart` and `deletePart` are unchanged.
- `src/features/works/actions.ts`: `keepUnsavedCopy` calls `keep_unsaved_copy`.
- Work settings form, public chapter page and reader: the reading-direction default (D).
- Regenerate `database.types.ts` from the Database workflow artifact.

## 5. Tests

**New pgTAP `090_m6_hardening.test.sql`:**
- Every column in table 3A refuses a direct write by the aal2 administrator (42501), and still
  changes through its function.
- Version checks and existing audits are unchanged.
- `move_part`: positions swap, the move is audited, and invalid input or a move at the end leaves
  positions unchanged.
- The C triggers write exactly one entry per real change, and none for a no-op.
- `reading_direction`: anon reads it only for published works, and invalid values are refused.
- `media-public` is not public.

**Existing suites stay green unchanged:** `010_schema_guards`, `030`, `070`, `080`.

**E2E (Admin auth):**
- The existing publishing, structure, manga and export specs act as regression.
- Add: part reorder through `move_part`, the reading-direction default in the public reader
  (`rtl` work), and the reader's own choice overriding it.

**CI before the owner applies anything:** Database, CI, Admin auth and Backup restore test all
green, with the restored schema identical.

## 6. Process and safeguards

1. Owner approves this proposal and decisions M6-1 to M6-4.
2. Claude writes the migration, the tests and the application changes on `develop`. Nothing is
   applied.
3. Claude writes a security self-review (`docs/security/m6-migration-11-review.md`) covering the
   grants, every definer helper's checks, and `search_path`.
4. CI green. Then the owner runs Backup, applies migration 11, and runs Backup again.
5. Claude verifies read-only:
   - function bodies match the reviewed file;
   - the live column privileges match table 3A;
   - existing works, chapters, revisions and audit entries are unchanged in number;
   - advisors show no new findings.

Existing literary works are never read or modified; the only data change is the
`reading_direction` default.

**Recovery:** migrations are forward-only. If an admin action breaks after applying, a small
follow-up migration re-grants the specific column. The owner's `postgres` role can always repair
data in the meantime.

## 7. Owner decisions

| # | Decision | Recommendation |
|---|---|---|
| M6-1 | Items A–E as one migration (11) | Yes |
| M6-2 | Reading direction: the work sets the default; a reader's saved choice still wins; applies immediately, not snapshotted | Yes |
| M6-3 | `collections`: title, description, slug and cover stay directly writable (cover changes audited); only status and publication date are locked | Yes |
| M6-4 | `works` columns with no interface yet are locked now and get functions with their features | Yes |

## 8. After migration 11

1. OI-34 integration tests (N1, N2, N5, R2, R3, R4 re-check).
2. The Phase 3 review.
3. Phase 3 completion report.

**Release gates unchanged:**
- **Option B** (hosted database and media restoration) is mandatory before launch.
- **No valuable originals are uploaded** before option B passes.
- **OI-26** is fixed before deployment.
