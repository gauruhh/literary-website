# Security review: migration 12, public covers and PDFs (Phase 4 R4)

File: `supabase/migrations/20261210120000_public_work_media.sql`. Tests:
`supabase/tests/100_public_work_media.test.sql`, the guard in `010_schema_guards`, and
`e2e-auth/media.spec.ts`. Owner decision 2026-12-10: preparation and verification approved;
applying it to the hosted project needs the owner's explicit authorisation.

## 1. What it adds

| Object | Kind | Who may execute | Purpose |
|---|---|---|---|
| `private.work_served_media(uuid)` | SECURITY DEFINER, `search_path = ''` | anon, authenticated, service_role | Finds the derived copies of a **public** work's cover and PDF |
| `public.work_served_media(uuid)` | SECURITY INVOKER wrapper | anon, authenticated, service_role | The only entry point; calls the helper |
| `private.set_work_pdf_download_apply(uuid, boolean)` | SECURITY DEFINER, `search_path = ''`, `require_admin_aal2()` | authenticated, service_role | FR-11: turns PDF downloads on or off |
| `public.set_work_pdf_download(uuid, boolean)` | SECURITY INVOKER wrapper, `require_admin_aal2()` | authenticated, service_role | The admin entry point |

No table, column, policy, grant on a table, bucket or trigger changes. No data changes.

## 2. Why a lookup is needed

`works.cover_media_id` and `works.pdf_media_id` point to originals. Visitors may read neither
originals nor `media.original_id` (OI-22). A public page therefore cannot find the derived
copies it is allowed to show. Widening the `original_id` column grant would expose the link
between every derived file and its original. The lookup returns only the copies of a single
work that is public now.

## 3. The guard exception

`010_schema_guards` forbids two things: any SECURITY DEFINER function in `public`, and any
`public` function that anon may execute. `public.work_served_media` is the single, named
exception to the second rule:
- The guard excludes it by name only.
- A new check asserts that it is SECURITY INVOKER.
- The definer remains in `private`, as in ADR-020/021.

The download setter keeps both rules: anon cannot execute it.

## 4. What a visitor can learn

For a work that is public (published, not in Trash, publication time reached:
`private.is_work_public`), one row per served copy:
- `slot`: cover or pdf;
- the copy's `id`;
- `kind`, `mime`, `bytes`, `width`, `height`, `pages`;
- the author's alternative text (`alt_text_ne`, `alt_text_en`);
- `download`: true only for the PDF of a work that allows downloads.

All of this is already readable for these copies under the media policy, except the
`download` flag, which is a reader-facing setting.

**Not exposed:**
- original IDs, `original_id`, storage paths and SHA-256 checksums;
- upload file names;
- `work_id` (beyond the work asked about);
- any administrative metadata;
- anything about draft, scheduled, trashed or unknown works: each returns zero rows, so it
  cannot be told apart from a work without media.

## 5. Requirement by requirement

| Owner requirement (2026-12-10) | How it holds | Evidence |
|---|---|---|
| Minimum metadata only | The columns in section 4; nothing else | pgTAP 100: the exact result for a public work |
| Unpublished, drafts and originals inaccessible | `is_work_public` in the helper. Originals are never returned. The media route never serves originals. | pgTAP 100: scheduled, draft, unknown, Trash and unpublished each return nothing. E2E: the page never names an original. |
| No original IDs, paths, private names or admin metadata | Not in the return type | pgTAP 100: `original_id` is still unreadable for anon and authenticated; the result columns are listed |
| PDF downloads enforced at the application and delivery boundaries | The page shows the link only when `download` is true. The media route sends `attachment` only for `?download=<work>` when that public work's served PDF is this file and downloads are on; otherwise 404. | E2E "PDF downloads (FR-11)": off → 404; on → attachment, byte for byte; another file, a cover, a malformed or an unknown work → 404; unpublished → 404; off again → 404 |
| Revocation still effective | The media route still checks RLS and Storage on every request. The lookup re-checks publication on each call; its cache is tagged `work(id)` and invalidated on unpublish and Trash. | E2E: unpublishing makes the download 404 at once; the existing media and range tests are unchanged |
| No broad relaxation | No table or column grant is changed. One guard exception, by name, with an invoker check. The setter is admin aal2 only and audited. | pgTAP 100 privileges; 010 guard; `pdf_download_allowed` is still not directly updatable |

**Limitation (inherent to FR-11).** "Downloads off" stops the site offering or sending the PDF
as a download. It cannot stop a reader keeping a copy of what the browser displays: the
in-browser viewer has to receive the PDF's bytes. This is the same as for every image on the
site.

## 6. Download setting

`set_work_pdf_download(work, allowed)`:
- requires the aal2 administrator; aal1 administrators, readers and visitors are refused
  with 42501;
- refuses null (22023) and unknown works (P0002);
- is recorded by the existing `audit_work_settings` trigger as
  `{"pdf_download_allowed": {"from": …, "to": …}}`.

The column stays unwritable except through this function.

## 7. Backup and recovery

- **Before applying:** a green Backup (database and original media) taken after the last
  change on the hosted project. Applying it changes no data, but the gate is the same as for
  every migration.
- **Recovery:** `drop function` on the four functions. No data to restore. Forward-only in the
  repository: a fix is a new migration.
- **Option B remains a release gate.** It is the full hosted database and media restoration
  rehearsal, mandatory before launch and before any valuable original is uploaded. This
  migration does not change it.

## 8. Verdict

Approved for application, subject to the owner's authorisation, once CI is green on the
final file. Hash and readiness: `docs/runbooks/apply-migration-12.md`.
