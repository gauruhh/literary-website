# Phase 3 M5: migration 10 design and safeguards

Status: **SQL written and tested in CI, not applied (2026-12-04).** The design was approved by
the owner on 2026-12-04 (differences 1 and 3–7, OI-30), with ten more safeguards (section 9).
Migration 10 is applied only by the owner, after separate approval. The hosted database is
unchanged.

Implements the approved M5 plan (`phase-3-m5-media-and-manga.md`, D1–D6 and the ten additional
requirements) plus the OI-30 fix.

Facts checked read-only on the dev project (2026-12-04):
- `media` has 0 rows, `manga_pages` 0 rows, and `storage.objects` 0 objects.
- No work uses `cover_media_id`.
- The works in use are poems, stories and essays only.

So every change touches empty tables and needs no data migration.

> **Amended 2026-12-04 (AM1–AM9, owner-approved), see `docs/security/m5-migration-10-review.md` section 9.** Where this document and the review differ, the review and the migration win. In particular: `public_path` and public copies are gone (A1: all files in `media-private`, derived files as `derived/<media id>.<ext>`, readable only while servable); `media.published`/`unpublished` audit events are gone; confirmation, published edition and identity columns are protected by column privileges; manga revisions keep pages only (`doc` null).

## 1. Files

| File | Content |
|---|---|
| `supabase/migrations/20261204120000_media_enums.sql` (10a) | `media_kind` gains `html`, `svg`, `page_tree`; new enum `media_role` |
| `supabase/migrations/20261204120100_media_manga.sql` (10b) | everything else below |
| `supabase/tests/080_media_manga.test.sql` | new: every rule below, positive and negative |
| `supabase/tests/030`, `050`, `070` | fixtures updated to the new media rules (section 8) |

## 2. Tables and columns

### 2.1 `media` (changed)

| Column | Change | Rule (database-enforced) |
|---|---|---|
| `kind` | new values `html`, `svg`, `page_tree` | kind ↔ MIME: images `jpeg/png/webp/avif`; `pdf`; `text/html`; `image/svg+xml`; `application/json` |
| `role` | new, `original` / `variant` / `page_tree`, default `original` | originals: image, pdf, html, svg. Variants: image or pdf. Page trees: kind `page_tree` |
| `original_id` | new, → `media(id)`, **no action** | null exactly for originals; never the row itself |
| `work_id` | new, → `works(id)` on delete cascade | the owning work; null = a **shared image** (role `original`, kind `image` only) |
| `filename` | new, clean text ≤ 255 | admin-only (may contain a title) |
| `private_path` | rule by role | `originals/<own id>.<ext>`, `variants/<original id>/<width>.<webp|jpg|png>` or `variants/<original id>/copy.pdf`, `pages/<sha256>.json` |
| `public_path` | rule | **never** for originals (so never for HTML or SVG). Only content-hashed copies: `images/<sha256>.<ext>`, `pdf/<sha256>.pdf`, `pages/<sha256>.json` |

A trigger (`private.media_check_original`) checks four things for every derived file:
- it points to an original;
- it has the same `work_id` as that original;
- page trees come from HTML originals;
- image variants come from image or SVG originals, and PDF copies from PDF originals.

### 2.2 `work_parts` (new; FR-26 parts → chapters → pages)

**Columns.**
- `id`.
- `work_id` → works (cascade).
- `position`: unique per work, deferrable.
- `slug`: unique per work.
- `title`.
- `cover_media_id`.
- Timestamps.
- `unique (id, work_id)` as the target of the chapters' composite key.

**Status.** Parts have no status of their own. A part is visible only while it holds at least one public chapter, which also requires the work to be public.

**Policies.** RLS gives one permissive policy per role and command. Admin writes require aal2.

### 2.3 Chapters for manga and illustrated works

- **Parts stay optional.** `work_sections.part_id` (nullable) has a composite key `(part_id, work_id)` → `work_parts(id, work_id)`, on delete set null (part_id only). A chapter can join only a part of its own work.
- Chapters also gain `cover_media_id`.
- `create_section` accepts `manga` and `illustrated`; poems are still refused. A new manga chapter starts with an empty page list.
- **Separate draft and published fields.**
  - The draft is `work_section_drafts.manga_doc`; the published edition is `work_sections.published_manga_doc`; revisions use `work_revisions.manga_doc`.
  - All three are checked by `private.is_manga_doc`. The check is structural: `type = 'manga'`, `pages` an array of at most 500 objects with unique ids matching `[A-Za-z0-9_-]{1,64}`, `media` an array of UUIDs (at most 5,000), and the whole document at most 2 MB.
  - The text column `doc` and its validator are untouched.
- `public.save_manga_draft(section, expected_version, title, manga_doc)` is version-checked like autosave. Each change keeps a revision with reason `manual`.
- `publish_section` keeps text chapters exactly as before. A manga chapter publishes `manga_doc` into `published_manga_doc` and writes a revision with reason `publish`.

### 2.4 Import confirmation (requirements 3 and 4, safeguard 4)

**Columns.** `work_section_drafts` gains three: `import_confirmed_version`, `import_confirmed_sha256` and `import_warnings_acknowledged`.

**Confirming.** `public.confirm_manga_import(section, expected_version, acknowledge_warnings)`:
- refuses a stale version (`PT409`);
- refuses unacknowledged warnings (`manga_doc.import.warnings`, code `22023`);
- records the version and a SHA-256 of the exact `manga_doc`, which the database computes itself.

**Publishing.** Publishing a manga chapter is refused (`22023`) unless all three hold:
- the confirmed version equals the draft version;
- the stored fingerprint equals the fingerprint of the current `manga_doc`;
- any warnings are acknowledged.

**Withdrawal.** A trigger clears the confirmation whenever `manga_doc` changes, by any path. That includes saves, page moves and direct updates.

**Limitation.** The administrator could write the confirmation columns directly. This rule stops stale or mismatched approval, not a deliberate act by the administrator. A hand-made confirmation with a wrong fingerprint is still refused at publish time (tested).

### 2.5 `manga_pages` (dropped; safeguard 8)

Checked before dropping:
- **Data:** 0 rows on dev (read-only, 2026-12-04).
- **Functions:** no function body mentions it; a test asserts this after the migration.
- **Views:** there are no views in `public`; a test asserts this too.
- **Policies, trigger, index:** only its own, which are dropped with the table.
- **Application code:** no references; the only uses were test 030 and the generated types, both updated.

### 2.6 Page reordering

`public.move_manga_page(section, page_id, direction, expected_version)`:
- refuses a stale version;
- swaps the page with its neighbour in the **draft** document;
- bumps the draft version, which withdraws the import confirmation;
- writes one audit entry (section 3).

The published edition is never touched (safeguard 5, tested).

### 2.7 Admin-only reads and storage usage

- `public.admin_media_details(ids)` returns `private_path`, `filename`, `sha256`, `original_id` and `work_id` to the aal2 admin only.
- `public.media_storage_usage()` returns objects and bytes per bucket to the aal2 admin only.
- Both are invoker wrappers around private definer helpers that check aal2 again.

## 3. Move auditing (OI-30) and audit integrity (safeguard 1)

| Move | Public function (invoker) | Private helper (definer) | Action | Entity |
|---|---|---|---|---|
| Chapter | `move_section` | `private.move_section_audited` | `section.moved` | `work_sections` / section |
| Collection item | `move_collection_item` | `private.move_collection_item_audited` | `collection.item_moved` | `collections` / collection |
| Manga page | `move_manga_page` | `private.move_manga_page_audited` | `manga.page_moved` | `work_sections` / section |

**Changed from the first design.** The first design used `private.audit_move`, callable by the admin. That would have let the admin write a move entry without a move, so it was replaced.

**How entries are written now.** The swap and its entry happen inside one private definer helper. The audit writer `private.audit` stays closed to every API role, so no caller, including the aal2 administrator, can create a move entry except by making a real move.

The schema guard still holds: the only definer function in `public` is the token hook. The private helpers are reachable only through the public wrappers, because the Data API exposes only `public`. Their execute grant is for those wrappers; each helper re-checks aal2, so calling one directly needs the same rights as the wrapper.

**Entry contents.** Identifiers and positions only, plus the actor and time:
- for a chapter: `{work_id, from, to, swapped_with}`;
- for a collection item: `{work_id, from, to, swapped_with}`;
- for a manga page: `{work_id, page_id, from, to, swapped_with}`.

No titles, no text and no file names.

**When nothing is written.**
- A move at either end returns `false` before any write, so it leaves no entry.
- Every failure raises, and the swap and its entry roll back together. The failures are: not admin, aal1, unknown item, item in Trash, stale version, invalid direction.

**Tests.**
- One entry per move, with exact content.
- No entry for no-ops or refusals.
- A move followed by a failure in the same transaction leaves neither.
- Readers, aal1 and anon are refused, including on the private helper.
- The aal2 admin is refused on `private.audit` and on inserting into `audit_log`.

**Limitation.** A direct `update ... set position` by the administrator through the table API is not audited. Only the move functions are.

Other audit additions:
- `part.created`, `part.updated` and `part.deleted`;
- `media.created` and `media.deleted` (with kind, role, bytes and sha256, but never the filename);
- `media.published` and `media.unpublished` (when `public_path` changes).

## 4. Media privacy and OI-22 (safeguards 2 and 3)

**Rows.** The select policy `"media: public copies in use, or admin"` shows a row to anon and readers only when both hold:
- it has a `public_path`;
- `private.is_media_public(id)` is true: a public work, collection, part or chapter uses it, directly or through its original. A chapter can also use it through `published_manga_doc.media`.

Originals are never public (a check constraint), so their rows are never visible.

**Columns.** `anon` and `authenticated` can select only these: `id`, `kind`, `role`, `public_path`, `mime`, `bytes`, `width`, `height`, `pages`, `variants`, the alt texts and the timestamps.

`private_path`, `filename`, `sha256`, `original_id` and `work_id` give `permission denied`. This holds for `select *` and for named columns, through the REST and GraphQL APIs alike, which use the same roles. There are no public views. No other public function returns private paths; a test checks the function bodies.

The administrator reads these columns through `admin_media_details`, because column privileges are per role and the admin is also `authenticated`.

**Objects.**
- The private bucket is readable only by the aal2 admin (unchanged, tested in 050). A known object path or a guessed URL does not work for anyone else.
- Public copies are named by content hash, so they cannot be guessed from titles or ids.

**What changes the public access.**

| Event | Metadata (database) | Public file (storage) |
|---|---|---|
| Publication | becomes visible at once, when something public uses it | the server copies the processed file to `media-public` (later importer/upload code) |
| Unpublication, Trash, schedule removed | hidden **at once** by the policy (tested: chapter unpublish, work Trash; restore keeps it hidden) | still in the public bucket until the server removes it. Anyone who already knows the hashed URL can fetch it until then. **The server action must delete public copies on unpublish/Trash.** This is a requirement for the upload/publishing code, and will be tested there |
| Permanent deletion | the work's own media rows are deleted with the work; shared images stay | the server deletes the objects; the database cannot delete storage files |

## 5. References and deletion (safeguard 6)

- **Covers.** Covers of works, parts and chapters must be **image originals** of the same work, or shared images. Collection covers must be shared images. A work's PDF must be a PDF original of the same work. Copies (variants) are never referenced directly.
- **Manga documents.** Every id in `manga_doc.media` and `published_manga_doc.media` must exist and belong to the chapter's work. This applies on every insert and update.
- **Deletion guard.** A BEFORE DELETE trigger refuses to delete media that is still used (`23503`): as a cover or PDF, or in a draft, published edition or revision page list.
  - An original that still has derived files cannot be deleted on its own, because `original_id` is a NO ACTION key.
  - Permanently deleting a work deletes its own media with it, even media its pages used; shared images stay (tested).
- **Cross-work protection.** Composite keys and ownership triggers stop one work from using another work's media, parts or pages.

## 6. Storage buckets and policies

| Bucket | Allowed MIME after 10b | Object names (policy, aal2 admin) |
|---|---|---|
| `media-private` | images, PDF, `text/html`, `image/svg+xml`, `application/json` | `originals/<uuid>.<jpg|png|webp|avif|pdf|html|svg>`, `variants/<uuid>/<width>.<webp|jpg|png>` or `variants/<uuid>/copy.pdf`, `pages/<sha256>.json` |
| `media-public` | images, PDF, `application/json`; **never HTML or SVG** | `images/<sha256>.<webp|jpg|png|avif>`, `pdf/<sha256>.pdf`, `pages/<sha256>.json` |
| `avatars` | unchanged | unchanged |

The read and delete policies are unchanged. Insert and update now also require the name rules above; the avatar clauses are copied exactly.

## 7. File validation: what the database does and does not check (safeguard 10)

| The database enforces (migration 10) | The later upload and importer code must enforce (not yet written) |
|---|---|
| MIME type matches kind; role/kind combinations; path shapes per role and bucket; HTML/SVG never public; ownership and references; sizes recorded as numbers | The real file type from **magic bytes** (a `.png` name proves nothing) |
| Bucket MIME allow-lists (Storage checks the declared `Content-Type`) | Size limits per format (HTML ≤ 5 MB, pixel counts, SVG nodes and depth, PDF pages) |
| `sha256` is 64 hex characters; page trees are named by their hash | Recomputing SHA-256 from the stored bytes and comparing |
| Manga document structure (`is_manga_doc`) | Full zod validation of pages and overlays; HTML parsing and allow-listing; SVG sanitising; never rendering imported HTML |

Nothing in the database reads file contents. A row can describe a file that does not exist or
differs from its metadata until the server code verifies it.

## 8. Changes to existing tests (no assertion removed or weakened)

- **030:** the fixtures now use originals (private) and variants (public, hashed names) owned by their works.
  - The `manga_pages` assertion moved to 080 as page-document tests.
  - "anon sees only promoted media" became "anon sees only public copies used by public works": the original and a draft work's copy are both hidden, which is stricter.
  - The "reader cannot register media" test uses a valid path, so it fails on RLS and not on the path rule.
- **050:** the aal2 admin's upload uses a valid `originals/<uuid>.png` name. Owner-inserted fixtures are unchanged.
- **070:** the shared cover is now a shared image original (no work, no public path). "Shared media is never deleted" is unchanged.

## 9. The owner's ten safeguards and where they are met

| # | Safeguard | Where | Tested in 080 |
|---|---|---|---|
| 1 | Audit integrity | §3 | yes (§10 of the test) |
| 2 | Media privacy, publication/unpublication/deletion | §4 | yes (§3, §6, §8) |
| 3 | OI-22 via anon and reader, functions, views; public metadata kept | §4 | yes (§3) |
| 4 | Approval bound to version and content | §2.4 | yes (§7) |
| 5 | Snapshot isolation | §2.3, §2.6 | yes (§7, §9) |
| 6 | Ownership, roles, original_id, deletion | §2.1, §5 | yes (§2, §5, §11) |
| 7 | Optional parts, no cross-work, no visibility leak | §2.2, §2.3 | yes (§4, §6, §8) |
| 8 | `manga_pages` removal checked | §2.5 | yes (§1) |
| 9 | Migration safety | §10 | n/a (procedure) |
| 10 | File validation split | §7 | n/a (boundary) |

## 10. Migration ordering, partial application and recovery (safeguard 9)

1. **Order.** Apply 10a, then 10b. 10b fails at once if 10a is missing, because `media_role` does not exist. Both are forward-only.
2. **Atomicity.** Each file runs in its own transaction (the Supabase CLI wraps each migration). If 10b fails, none of it remains, and the migration history does not record it.
3. **10a without 10b** is harmless:
   - nothing uses the new values;
   - the application is unaffected;
   - enum values cannot be dropped, so 10a stays. Re-running it is safe (`if not exists`), except for `create type`, which the history prevents from running twice.
4. **Before applying:**
   - confirm that the backups are current;
   - re-check read-only that `media`, `manga_pages` and `storage.objects` are still empty. 10b drops `manga_pages`, and its new media rules would reject old-style rows.
5. **After applying:** verify read-only that:
   - `list_migrations` shows both files;
   - `manga_pages` is gone;
   - `media` has the new columns;
   - the advisors report nothing new;
   - the generated types match the committed `database.types.ts`.
6. **Rollback.**
   - There is no down migration.
   - To undo 10b on an empty database, a new forward migration would recreate `manga_pages`, restore the old functions and policies, and drop the new columns and tables.
   - Data written after 10b (parts, manga documents, media rows) would have to be exported first.
   - Restoring from backup is the fallback, and option B (the hosted restore rehearsal) is still required before launch.
7. **Application compatibility.**
   - The current app does not read `media` or `manga_pages`, so it keeps working after 10b.
   - `move_section` and `move_collection_item` keep their signatures and return values.

## 11. Open decisions for the owner

1. **Manga revisions and save function** (`save_manga_draft`, `work_revisions.manga_doc`). These were needed for safeguards 4 and 5, but the plan did not name them. Restoring a manga revision is **not** implemented: the existing restore function handles text only.
2. **`media.work_id` ownership.** Shared images have no work. Everything else belongs to one work and is deleted with it.
3. **Private definer move helpers** (§3) instead of the planned `private.audit_move`.
4. **Storage clean-up on unpublish.** Public copies must be removed by the server action (§4). Until that code exists, nothing is uploaded, so nothing is exposed.

Not in migration 10:
- dependencies (`sharp`, `pdfjs-dist`), which need separate approval;
- the reader, the importer and the sandbox route;
- fonts;
- the originals-backup restore proof, required before any valuable upload.
