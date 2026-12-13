# Migration 16: proposed scope, risks and rollback (for owner review)

Status: **written and CI-tested 2026-12-13; not applied.** Review:
`docs/security/migration-16-review.md`; runbook: `docs/runbooks/apply-migration-16.md`.
Additions during implementation:
- `work_figure_media`: readers cannot read `media.original_id`, so the reading page needs it to
  find a figure's copies. It is allow-listed in the schema guard.
- `{}` defaults cast explicitly (db lint). It serves FR-07
(`docs/plans/fr-07-image-with-caption.md`) and FR-19 (`docs/plans/fr-19-translation-links.md`),
combined as recommended in decision F4. If the owner prefers two migrations, the same content
splits along the two halves below, numbered 16 and 17.

## 1. Scope

File: `supabase/migrations/<timestamp>_figures_translations.sql`, forward-only, with pgTAP 140
(figures) and 150 (translations).

| Part | Change | Kind |
|---|---|---|
| FR-07 | `works.published_media_ids uuid[] not null default '{}'` and `work_sections.published_media_ids uuid[] not null default '{}'`, each with a GIN index | New columns (empty for every existing row) |
| FR-07 | Revoke API writes on both new columns (same pattern as migration 11) | Privileges |
| FR-07 | `publish_work`, `publish_section`: same signatures; also validate figures (an image original, alt text present) and record the published media ids | Function bodies replaced |
| FR-07 | `private.is_media_public`: also servable when the original is a figure in a **readable** work's or **public** chapter's published document | Function body replaced |
| FR-19 | `public.link_translation(p_original, p_translation)` and `public.unlink_translation(p_work)`: invoker wrappers over `private` definers; aal2 admin only; row locks; audit; `authenticated` execute only | New functions |
| FR-19 | Clearing the group when a work is purged (in `purge_work` or a trigger) | Function body replaced or new trigger |
| FR-19 | Audit labels `work.translation_linked` and `work.translation_unlinked` (application side, `audit-labels.ts`) | No schema change |

**Not in scope:**
- no new table, no new grant to `anon`;
- no change to `catalogue_works()` or its return type;
- no change to storage buckets or Storage policies (they already call `is_media_public`);
- no change to any existing row's data;
- no extension;
- no database-side document allow-list change: node types are validated in the application
  (`src/lib/content/doc/model.ts`, every Server Action), and the database checks only figures'
  media references at publication.

## 2. Effect on existing data

- **Every existing row** gets empty arrays in the new columns, and `translation_group` stays
  NULL everywhere (0 rows use it today, verified read-only).
- **Existing published documents** contain no figures (the node does not exist yet), so
  servability is unchanged for every existing file.
- **Existing works, revisions and accounts are not read or modified** by the migration. The
  verification queries afterwards are counts and structure only.

## 3. Risks and mitigations

| Risk | Mitigation |
|---|---|
| **A media file served when it shouldn't be** (draft figure, protected work, revoked grant) | `is_media_public` adds conditions only behind `can_read_work` and `is_section_public`; pgTAP 140 tests every state: public, protected with and without a grant, revoked, key changed, draft, unpublished, Trashed, original file. The C7 E2E run repeats this in three browsers |
| **Publishing broken for existing works** by the new validation | The validation applies only to `figure` nodes; existing documents have none. pgTAP republishes a figure-free work. The E2E publishing suite runs unchanged |
| **Slower media checks** (`is_media_public` runs per media request) | GIN index on the arrays; the query plan is checked in review (`explain`); the dashboard and media timings are measured in the Admin auth suite as today |
| **Translation rule bypass or race** (two windows linking at once) | All checks in one definer function under `for update` row locks; the column is not writable through the API; pgTAP tests every rule and both orders |
| **Leaking an unpublished partner** | Reading pages use only `catalogue_works()` (published, non-Trashed, allow-listed fields). pgTAP and E2E check that a draft or Trashed partner never appears |
| **Backup or restore incompatibility** | Plain columns and function bodies; the backup format is unchanged. The restore test and drill run in CI with figures in the fixtures, and `drill-fingerprint.sql` gains the new columns |
| **Schema drift between the repository and the dev project** | Types generated in CI (`database.yml`) and compared with the committed file; read-only verification after the owner applies the migration |

## 4. Process (unchanged, owner-only application)

1. The owner approves the plans and decisions F1–F4 and T1–T4.
2. Claude writes the migration and pgTAP 140 and 150; the `database.yml` CI run passes (pgTAP,
   `db lint`, types).
3. A written security review (`docs/security/migration-16-review.md`) is submitted to the
   owner.
4. **The owner** takes a pre-migration Backup (with originals), applies the migration to the
   dev project, then takes a post-migration Backup.
5. Claude verifies read-only, recorded in `docs/runbooks/apply-migration-16.md`:
   - columns, indexes, privileges and function definitions;
   - `010_schema_guards`;
   - the security advisor;
   - counts unchanged.
6. The application code goes through its own PR with CI. Then the repeated Phase 3 and Phase 4
   acceptance checks, and the owner's live check on new placeholder works.

## 5. Rollback strategy

Migrations are forward-only (DATABASE.md), so a rollback is a deliberate forward step, chosen by
the severity of the problem.

**1. Application rollback (first resort; no database change).**
- Revert the application PR. The new columns and functions are harmless when unused:
  - no figure can exist without the editor;
  - no link can be made without the admin box.
- Existing pages are unaffected.

**2. Corrective migration 16a (if a database defect is found after applying).**
- It is written and reviewed like any migration, then applied by the owner after a Backup.
- It restores the migration 15 bodies of `publish_work`, `publish_section` and
  `is_media_public`. Their definitions are in the repository, so this is mechanical.
- It drops the two translation functions.
- The new columns can be kept (empty, unused) or dropped.
- If figures were already published, their files simply stop being served; the documents
  stay intact in drafts and revisions.

**3. Restore from the pre-migration Backup (last resort, data damage only).**
- The restoration procedure proven by Option B (2026-12-13), into the dev project or a scratch
  project, as `docs/runbooks/backup-restore.md` describes.
- Any writing done after the Backup would have to be re-entered. It is recoverable from the
  post-migration Backup and from revision history, so prefer options 1 and 2.

**Never:** editing the migration file after it is applied, deleting rows to "undo" a change, or
applying anything to the hosted project without the owner.
