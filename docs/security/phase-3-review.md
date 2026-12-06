# Phase 3 (authoring): final security review

Reviewed 2026-12-07 by Claude, after migration 11 was applied to the dev project by the owner.
Scope: everything Phase 3 added. That covers:
- admin sign-in and MFA;
- the editor and the document model;
- drafts, autosave and revisions;
- publishing, collections and Trash;
- media, PDF and manga;
- export and backups;
- the M6 hardening.

Earlier reviews this one builds on:
- `phase-2-review.md`;
- `m5-migration-10-review.md`;
- `m6-migration-11-review.md`.

## 1. Hosted state after migration 11 (read-only, 2026-12-07)

| Check | Result |
|---|---|
| Migrations | `…20261204120000`, `20261204120100`, `20261207120000` listed |
| Function bodies | 55 of 55 live bodies (25 public wrappers and new functions, 25 private helpers, audit functions) are byte-identical (md5 of `prosrc`) to the reviewed files. The 19 moved helpers are identical to their migration 9/10 definitions |
| Definer and invoker | All 25 public functions are SECURITY INVOKER with `search_path=""`, executable by `postgres` and `authenticated` only. Every `private.*_apply` helper and `move_part_audited` is SECURITY DEFINER with `search_path=""`. The audit trigger functions are owner-only. The only DEFINER function in `public` is the auth hook (count 1) |
| Column privileges (`authenticated`) | `works`, `work_sections`, `collection_items` and `work_revisions` allow no insert or update. `collections` allows insert on (id, kind, slug, lang, title, description, cover) and update on (slug, title, description, cover). `work_parts` allows update on (slug, title, cover). Delete rights are unchanged |
| Anonymous API | `move_part`, `set_work_reading_direction`, `publish_work` and `keep_unsaved_copy` return 42501 *permission denied*. `private` is not an exposed schema (`Invalid schema: private`). A direct `PATCH works` returns 42501. GraphQL is disabled (`pg_graphql` not enabled) |
| Triggers | `works_settings_audit`, `work_sections_details_audit` and `collections_settings_audit` are present |
| Reading direction | Not null, default `ltr`, check (`ltr`, `rtl`). All 11 works are `ltr` |
| Buckets | `media-private` and `media-public` are both `public = false`. The public URL for `media-public` answers 400 |
| Data | Before and after the migration: works 11, chapters 4, parts 1, revisions 58, media 30, objects 30, audit 102. The last audit entry is unchanged (2026-12-06 14:29 UTC); the migration wrote nothing |
| Types | Hosted types equal the committed `database.types.ts`: 34 functions with identical argument names, and `works` has 25 columns including `reading_direction` |
| Advisors | Security: only OI-23 (leaked-password check, accepted). Performance: only `unused_index` INFO (OI-24, accepted). No new finding |
| Post-migration backup | Backup 47669924291 ✅. Database archive 4 files, sha256 `8a729cc4…3ff2`. Media: "30 recorded (9 originals, 21 derived), all present and matching"; archive 31 files, sha256 `3b2f77f3…cfa5`. The log scan found no project reference, connection string, S3 endpoint or age secret |

## 2. Threats and controls across Phase 3

| Area | Control | Evidence |
|---|---|---|
| Admin access | aal2 and the database role are both required for every page and action (`checkAdminSession`), and again in every write (`require_admin_aal2`). Revocation applies on the next request | Admin auth E2E (`admin-auth.spec.ts`), pgTAP 020/030/090; OI-25 met by the M1 E2E and the owner's live check |
| Direct API writes | Revoked in M6; publishing, position, status, trash and revision columns change only through audited functions | pgTAP 090; hosted privileges (section 1) |
| Content injection | Allow-listed ProseMirror JSON, no `dangerouslySetInnerHTML`, only NFC changes text | ST-12 unit tests, golden verse tests |
| Drafts not public | Admin-only draft tables. Public pages read only the published snapshot | pgTAP 030/070, export draft-leak test |
| Media access | All media is private. The `/media/<id>` route re-checks publication on every request, every `304` and every `Range` request, with `private, no-cache`, `nosniff` and an `ETag`. Unpublish and Trash take effect on the next request | `media.spec.ts` |
| Hostile uploads | Magic bytes, decoding and active PDF content are checked on the server. EXIF is stripped from variants. Uploads go straight to Storage with `cacheControl: no-cache` | ST-09/ST-10, `media.spec.ts`, `detect.test.ts` |
| Manga HTML/SVG | The importer allow-lists pages and stylesheets and re-checks them on the server. Originals are served only as an `attachment` (`private, no-store`, sandbox CSP) or in the sandboxed viewer | `manga.spec.ts` (CSP-blocked requests, R1 media list), `media.spec.ts` |
| Bundles | No service-role key in reader code. `sharp` and the editor never reach a public page, and pdf.js loads only on demand | CI secret scan (ST-15), `check-media-trace.mjs` (editor check added 2026-12-07) |
| Backups | Encrypted with age (post-quantum). Originals and derived files are verified against the database. Logs are masked (OI-35) | Backup runs, restore test, drill |

## 3. OI-34 (migration 10 re-review items): final status

| Item | Status | Evidence |
|---|---|---|
| N1 `no-cache` on uploads; Storage headers | ✅ Closed | `media.spec.ts`: stored `cacheControl = no-cache` (image, PDF, import), direct Storage download `cache-control: no-cache` |
| N2 magic bytes; `nosniff` | ✅ Closed | Misleading, damaged and active files are refused; the route sends `nosniff`; `detect.test.ts` |
| N4 `media-public` | ✅ Closed by migration 11 | Hosted: `public = false`, 0 objects |
| N5 per-object policy cost | ✅ Measured | `media.spec.ts` records route timings and the anonymous listing of a derived folder. Acceptable at this scale; to be re-measured with real volumes before launch (Phase 7) |
| R1 importer `media` list built on the server | ✅ Closed | The import request schema has no `media` field. The list is built from the page and style rows the server created (`manga.spec.ts` assertion, 2026-12-07). The database refuses lists naming other works' media (pgTAP 080, F7) |
| R2 HTML/SVG originals | ✅ Closed | `attachment`, `private, no-store`, `default-src 'none'; sandbox`; visitors get 404 |
| R3 route test | ✅ Closed | 404 for originals, draft-only files, unpublished and trashed works, and after unpublishing |
| R4 exposed schemas | ✅ Re-checked 2026-12-07 | `private` refused by the API; GraphQL disabled. Re-check on the production project before deployment (Phase 7) |

## 4. Findings of this review

No High or Medium finding. Two gaps in proof were found and fixed with tests (no code defect):
1. OI-34 R1 had no test. Added the media-list assertion to `manga.spec.ts`.
2. The Phase 3 acceptance criterion "editor bundle absent from reader routes" had been checked
   by hand in M2 and had no automated guard. `check-media-trace.mjs`, which runs in CI after
   every build, now follows every chunk reachable from each route. It fails if any public route
   reaches TipTap/ProseMirror, or if no admin page does (positive control). Local build: the
   editor is reachable only from the 2 admin editor pages.

## 5. Residual risks (accepted, tracked)

- **OI-26:** unknown public addresses answer 200 with the not-found page. Must be fixed in
  Phase 4, before any deployment.
- **OI-23:** leaked-password protection needs a paid plan. Mitigated by the password rule.
  Phase 7.
- **OI-06:** public pages allow `'unsafe-inline'` scripts. Phase 7.
- **OI-28:** an intermittent autosave crash test. Re-run once and report; never ignored.
- **Unchanged from the M6 review:** direct `delete` rights for the aal2 admin, and directly
  writable draft `version` columns.
- The owner's recovery accounts (`postgres`, `service_role`) keep full rights.

## 6. Release gates (unchanged, not satisfied by this review)

- **Option B:** a full restoration rehearsal of the hosted database **and** media into a
  separate project is mandatory before launch and before any valuable original is uploaded.
  Checksum verification, typed media restore tests and the fabricated-data CI drill are **not**
  proof of hosted restoration.
- **OI-26:** fixed before any public deployment.
