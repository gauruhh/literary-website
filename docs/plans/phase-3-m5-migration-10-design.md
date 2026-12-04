# Phase 3 M5: migration 10 design review (for approval)

Status: **design for review, 2026-12-04.** Nothing is written as SQL yet, nothing is applied.
Implements the approved M5 plan (`phase-3-m5-media-and-manga.md`, D1–D6 and the ten additional
requirements) plus the owner-approved OI-30 fix. Migration 10 is applied only by the owner,
after separate approval.

Facts checked read-only on the dev project (2026-12-04): `media` 0 rows, `manga_pages` 0 rows,
`storage.objects` 0 objects, no work uses `cover_media_id`, works in use are poem, story and
essay only. So every change below touches empty tables and needs no data migration.

## 1. Files

Postgres cannot use a new enum value in the transaction that adds it, so migration 10 is two
files, applied in order, both by the owner:

| File | Content |
|---|---|
| `20261204120000_media_enums.sql` (10a) | `media_kind` gains `html`, `svg`, `page_tree`; new enum `media_role` |
| `20261204120100_media_manga.sql` (10b) | everything else below |

Tests: new `supabase/tests/080_media_manga.test.sql`, additions to `070_publishing_workflow`
(move auditing), and `010_schema_guards` covers the new tables automatically.

## 2. Tables and columns

### 2.1 `media` (changed)

| Column | Change | Constraint |
|---|---|---|
| `kind` | new values `html`, `svg`, `page_tree` | kind ↔ mime consistent (image/*, `application/pdf`, `text/html`, `image/svg+xml`, `application/json`) |
| `role` | new, `media_role` (`original`, `variant`, `page_tree`), not null | `html` and `svg` only as `original` |
| `original_id` | new, → `media(id)` `on delete cascade` | null for originals; required for variants and page trees |
| `filename` | new, clean text ≤ 255 | original file name, admin-only (may contain a title) |
| `mime` | allow-list extended | as above |
| `private_path` | unchanged column | must match the role: `originals/<id>`, `variants/<original id>/<width>.<webp|jpg|png>`, `pages/<sha256>.json` |
| `public_path` | unchanged column | **never** set for `html`, `svg` or originals of manga imports; only processed copies are public |

**OI-22 fix, different from the plan's wording.** The plan said "name originals by content
hash, never by title". Paths are already ids, never titles; the remaining exposure is that the
anonymous role can read the `private_path` column of published media. Proposed: column
privileges. `anon` and `authenticated` get `select` only on the public columns (id, kind, role,
public_path, mime, bytes, width, height, pages, variants, alt texts, timestamps); `private_path`,
`filename`, `sha256` and `original_id` are readable only through RLS-checked admin queries (a
security-definer admin view or the aal2 policy path). RLS is unchanged and still decides rows.

### 2.2 `work_parts` (new; FR-26 parts → chapters → pages)

`id`, `work_id` → works (cascade), `position` (unique per work, deferrable), `slug` (unique per
work), `title`, `cover_media_id` → media (set null), `created_at`, `updated_at`. Parts have no
status of their own: a part is visible when its work is public and it holds a public chapter
(clarification; the plan did not say). RLS: select for `anon`/`authenticated` when
`private.is_work_public(work_id)`, all commands for the aal2 admin; one permissive policy per
role and command (ADR-020/021).

### 2.3 Chapters for manga and illustrated works

- `work_sections.part_id` → `work_parts(id)` `on delete set null`; `cover_media_id` → media.
- `create_section` accepts `manga` and `illustrated` (today `story`, `essay` only).
- **Manga document in its own columns** (difference: the plan said "a separate validated manga
  document schema" without saying where): `work_section_drafts.manga_doc` and
  `work_sections.published_manga_doc`, both `jsonb`, checked by `private.is_manga_doc`
  (structural: object, `type = 'manga'`, `pages` array ≤ 500, size cap). The text column
  `doc` and its validator stay untouched. The full allow-list validation (pages, overlays,
  vector trees by reference, limits) is the server's zod schema, as for text.
- Page trees live in storage as content-addressed JSON (`pages/<sha256>.json`, a `media` row
  with role `page_tree`); the manga document references them by media id and hash, so drafts
  and revisions stay small (plan section 4).
- **Import confirmation (requirements 3 and 4) enforced by the database:**
  `work_section_drafts.import_confirmed_version` and `import_warnings_acknowledged`. Publishing
  a manga chapter is refused unless the author confirmed the imported appearance **for the
  current draft version** and acknowledged any warnings. A later draft edit invalidates the
  confirmation automatically (the versions differ).
- Publishing, unpublishing, Trash, restore, permanent deletion and revisions reuse the M4
  functions (version-checked). `publish_section` copies `manga_doc` as it copies `doc`.

### 2.4 `manga_pages` (dropped)

The plan replaces it with the pages list inside the chapter document (limitation L-2 in
DATABASE.md). It is empty on the dev project; 10b drops it and DATABASE.md is updated.

### 2.5 Page reordering

`public.move_manga_page(p_section_id uuid, p_page_id text, p_direction integer,
p_expected_version integer) returns boolean`: aal2 admin, security invoker, locks the draft row,
refuses a stale version (like autosave), swaps the page with its nearest neighbour in the draft
`manga_doc`, bumps the version, audits. Bulk upload order (requirement 6) is set by the server
when pages are added; this function handles keyboard reordering.

### 2.6 Storage usage (requirement 7)

`public.media_storage_usage()`: security definer, refuses anyone but the aal2 admin, returns
bytes and object counts per bucket and in total (from `storage.objects`), for the dashboard.
Per-file sizes come from `media.bytes`.

## 3. Storage buckets and policies

| Bucket | Allowed MIME after 10b | Size limit | Rules |
|---|---|---|---|
| `media-private` | images, PDF, **`text/html`, `image/svg+xml`, `application/json`** | 50 MB (free plan) | aal2 admin only (unchanged). New: `text/html` and `image/svg+xml` objects only under `originals/`; JSON only under `pages/` |
| `media-public` | images, PDF, **`application/json`** | 50 MB | public read by URL; write aal2 admin only (unchanged). **Never** HTML or SVG: not in the bucket's MIME list, and the policy rejects those extensions |
| `avatars` | unchanged | 1 MB | unchanged |

Per-format limits that a bucket cannot express (HTML ≤ 5 MB, pixel counts, SVG node/depth,
PDF pages) are enforced by the server, as in the plan (requirement 8). Uploads use short-lived
signed upload URLs issued to the aal2 admin; the server re-reads the object and verifies size
and SHA-256 before recording it.

## 4. Move auditing (OI-30, owner-approved)

| Move | Function | Audit action | `entity` / `entity_id` |
|---|---|---|---|
| Chapter | `move_section` (recreated) | `section.moved` | `work_sections` / section id |
| Collection item | `move_collection_item` (recreated) | `collection.item_moved` | `collections` / collection id |
| Manga page | `move_manga_page` (new) | `manga.page_moved` | `work_sections` / section id |

- **Meta, identifiers and positions only:** `{work_id or collection_id, item id (section,
  work or page id), from, to, swapped_with}`. No titles, no text, no file names. Actor
  (`auth.uid()`) and time come from `audit_log` as for every entry.
- **Written by a new `private.audit_move(action, entity, entity_id, meta)`**, security
  definer, which raises `42501` unless `private.is_admin_aal2()`; execute granted to
  `authenticated` only. The move functions stay security invoker under RLS. (Alternative
  considered: triggers on position changes. Rejected: a swap updates two rows and would log two
  half-events, and manga pages are not rows.)
- **No misleading events:** the audit call comes after the swap succeeds. A move at an end
  returns `false` before any write or audit. Every failure (not admin, not aal2, unknown item,
  item in Trash, stale version, invalid direction) raises, and the whole transaction, audit row
  included, rolls back.

## 5. Other audit additions

`work_parts` changes (`part.created`, `part.updated`, `part.deleted`) and `media` rows
(`media.created`, `media.deleted`, meta: kind, role, bytes, sha256; **not** filename), by
security-definer triggers like the existing ones.

## 6. Security boundaries (unchanged principles)

- RLS on every new table; admin writes need `is_admin()` **and** `aal2`; anon never reaches
  private objects or private columns.
- Originals (HTML, SVG, images, PDFs) stay in the private bucket, never public, byte-for-byte
  (SHA-256 recorded and re-verified).
- Imported HTML is never stored as HTML in a public place and never rendered: only
  server-validated JSON page trees are rendered, through React elements (CLAUDE.md rule 5).
- The sandboxed original view (D4) is an admin route, not a database object; it is tested in
  the E2E stage, not here.
- No service-role key in reader-reachable code; no new grants to `anon` beyond the public
  columns above.

## 7. Planned pgTAP tests (positive and negative for every policy and function)

1. **media:** `anon` and a reader see published rows but get `permission denied` on
   `private_path`, `filename`, `sha256`; aal1 admin sees nothing; aal2 admin sees all. Rejected:
   HTML or SVG with a `public_path`, HTML as a variant, a variant without `original_id`, a path
   that does not match its role, bad SHA-256, mime/kind mismatch.
2. **storage:** reader and anon cannot list, read or write `media-private`; aal2 admin can
   write `originals/x.html` but not `pages/x.html` or `variants/x.html`; `media-public` refuses
   HTML and SVG; avatars unchanged.
3. **work_parts:** public only through a public work; admin CRUD; aal1 admin and reader
   refused; unique slug and deferrable positions.
4. **chapters:** `create_section` works for manga and illustrated, refused for poem;
   `is_manga_doc` rejects wrong shapes and oversize documents; publishing a manga chapter is
   refused without confirmation, with a confirmation for an older version, and with
   unacknowledged warnings; accepted otherwise, copying `manga_doc` exactly.
5. **moves (all three):** a successful move writes exactly one audit row with the expected
   action, entity, actor and meta keys (and no text keys); a move at an end returns `false`
   and writes nothing; a reader and an aal1 admin are refused with nothing written; an unknown
   or trashed item, an invalid direction and a stale version raise and leave positions and
   audit unchanged (rollback); `private.audit_move` called directly by a reader or aal1 admin
   is refused.
6. **storage usage:** admin gets totals; reader and anon refused.
7. **manga_pages** no longer exists; schema guards pass for every new table.

## 8. Differences from the approved plan (for the owner's decision)

| # | Difference | Why |
|---|---|---|
| 1 | Two migration files (10a enums, 10b the rest) | Postgres enum rule; both applied by the owner |
| 2 | Move auditing for chapters, collection items and manga pages | OI-30, approved 2026-12-04 |
| 3 | OI-22 fixed with column privileges, not renamed files | Paths are already ids; the leak is the readable column |
| 4 | Manga document in separate `manga_doc` columns | Keeps the text validator and verse guarantees untouched |
| 5 | Import confirmation enforced in the database, tied to the draft version | Requirements 3 and 4 cannot be bypassed by a client |
| 6 | Parts have no status of their own | Not specified in the plan; simplest consistent rule |
| 7 | `media_storage_usage()` function | Requirement 7 needs bucket totals the client cannot read |

Not in migration 10: dependencies (`sharp`, `pdfjs-dist`, separate approval), the reader, the
importer, the sandbox route, fonts, and the originals-backup restore proof (required before any
valuable upload; plan D2 and requirement 10).
