# Phase 3 M5, checkpoint 2 (proposal, not approved): upload pipeline and media route

Status: **proposal for owner approval (2026-12-04). Nothing here is installed or implemented.**
Builds on migration 10 (applied 2026-12-04). It closes the application-side requirements of OI-34 that belong to uploads and serving.

## 1. Scope

**In scope**

1. **Admin upload (aal2 server action)** of image originals (JPEG, PNG, WebP, AVIF) and PDF originals, for a work or as a shared image.
   - The server checks the real type from magic bytes (own code, no library), the size, a pixel limit and the PDF page count. Declared types are ignored.
   - SHA-256 is computed with Node `crypto`.
   - Rows are inserted through RLS with the admin session. There is no service role (CLAUDE.md rule 3).
2. **Derived files:**
   - image variants as WebP at fixed widths, with **all metadata stripped** (EXIF, GPS, ICC except sRGB);
   - for PDFs, a byte-identical derived copy, so the original is never served.

   Uploaded to `media-private` as `derived/<id>.<ext>`, with `contentType` from the validated type and `cacheControl: 'no-cache'` (N1).
3. **Reader route `/media/<id>`:** publishable key plus the reader's session if any. The publication check is done by Storage RLS on every request. Responses:
   - `Cache-Control: private, no-cache`, `ETag` = SHA-256, `X-Content-Type-Options: nosniff`, `Content-Type` from the row, `Content-Disposition: inline`;
   - `304` only after the check;
   - `Range` support for PDFs (`206`/`416`), re-checked per request;
   - `404` for anything not servable.
4. **Admin original route `/admin/media/<id>/original`:** aal2 only, `private, no-store`, always `Content-Disposition: attachment` (R2).
5. **Minimal admin media panel:**
   - upload;
   - a list using public columns plus `admin_media_details`;
   - alt-text editing (NE/EN);
   - storage use (`media_storage_usage`);
   - setting a work cover or PDF.

   No visual redesign.
6. **Orphan handling:**
   - The order is object first, then row, so a failure leaves at most an unreadable private object.
   - A read-only reconciliation report lists objects without rows. Nothing is deleted automatically.

**Out of scope** (later checkpoints, separate approval)
- HTML/SVG originals and the manga importer (page trees, `confirm_manga_import` UI, R1): checkpoint 3.
- Manga editor (page moves, restore UI): checkpoint 3 or 4.
- Reader views (image galleries, PDF viewer, `react-pdf`): Phase 4.
- `media-public` made private: M6 (N4).
- Tier 2 permissions: M6 (OI-33).

## 2. Dependency review (approval needed; nothing installed)

| Package | Version | Licence | Size | Maintenance | Need | Recommendation |
|---|---|---|---|---|---|---|
| `sharp` | 0.35.6 | Apache-2.0. Bundled libvips binaries (`@img/sharp-libvips-*` 1.3.5) are **LGPL-3.0-or-later**, dynamically linked prebuilt libraries, used unmodified on the server only | 0.97 MB package plus platform binaries (Windows x64 ≈ 20 MB incl. libvips; Linux x64 0.43 MB plus libvips ≈ 18.9 MB) | Active; last release 2026-11-28; 3 runtime dependencies (`semver`, `@img/colour`, `detect-libc`) | Decode, measure, resize, re-encode and strip metadata | **Approve as a direct dependency pinned to 0.35.6.** It is **already in the tree** as Next.js 16.4.6's optional image dependency, so pinning adds no new code. Use `limitInputPixels`, `failOn: 'error'`, no SVG input in this checkpoint |
| `pdfjs-dist` | 6.5.438 | Apache-2.0 | 37.6 MB unpacked, 0 dependencies | Mozilla; last release 2026-11-01; Node ≥ 22.13 (we run 26) | Page count and structural validation of uploaded PDFs on the server; the same package `react-pdf` uses later in the reader | **Approve, pinned.** Legacy Node build, server-only module (`server-only`), `isEvalSupported: false`, no fonts or scripting, parse only. Kept out of client bundles |
| `react-pdf` | 11.1.0 | MIT | 0.34 MB, 9 dependencies | Active (2026-11-14) | Reader PDF viewer | **Not now**: Phase 4 reader |

**No other packages.** Magic bytes, `Range` parsing, `ETag` and header logic are small, unit-tested code of our own.

**Alternatives considered**
- Without `pdfjs-dist`: a hand-written PDF page counter. It is fragile on real files and would still leave the reader needing pdf.js later. Not recommended.
- Without `sharp`: serving originals unresized. That would serve the author's camera metadata and break the "originals never served" rule. Not acceptable.

**Risk notes**
- Both libraries parse files, and only the aal2 admin can upload. The pixel, size and page limits bound resource use.
- Dependabot already watches `package.json`.
- Licences go in the PR and in `docs/` (CLAUDE.md rule 11).

## 3. Tests (automation-first; required future tests from review §9.5)

- **Unit (Vitest):** magic-byte detection (positive and negative cases, including HTML disguised as PNG); size and pixel limits; `Range` parsing (`206`/`416`, several ranges refused); `ETag`/`If-None-Match`; cache-header builder; path naming.
- **Integration (Admin auth workflow, local stack, fabricated files generated during the test):**
  1. Upload creates an original and its variants, with metadata stripped (EXIF GPS removed, checked).
  2. Wrong type or oversize → typed error, no row, no object.
  3. `/media/<id>` serves a published derived file with the agreed headers; `304` after the check.
  4. Unpublish, Trash, a draft-only file and an original → `404`, including right after unpublishing.
  5. PDF `Range` → `206`, re-checked; invalid range → `416`.
  6. The admin original route: `attachment`, `no-store`, aal1 and readers refused.
  7. Direct Storage API with the publishable key matches the route's decisions.
  8. **Actual Storage response headers** recorded and asserted (N1 decision: verify, don't assume).
  9. No service-role import (existing build guard).
- **Performance and bandwidth (owner instruction):** in CI, record time to first byte and bytes for an image and a PDF range read through the route versus direct Storage. Report the numbers; no thresholds enforced in this checkpoint.
- **Hosted:** after merge, a live check uses **placeholder files only** (generated solid-colour images and a generated blank PDF), uploaded by you in the admin panel. Claude then verifies read-only (rows, objects, headers by plain request) and the files are deleted afterwards. This needs your approval at that time.

## 4. Decisions requested

1. Approve `sharp` 0.35.6 (direct, pinned) and `pdfjs-dist` 6.5.438 (pinned, server-only). `react-pdf` is deferred.
2. Image variant widths: proposed **480, 960, 1600 px** WebP (quality 82); originals kept unchanged.
3. Limits:
   - images ≤ 25 MB and ≤ 50 megapixels;
   - PDFs ≤ 50 MB (bucket limit) and ≤ 2,000 pages.
4. Metadata: strip everything from derived images (recommended), keeping only the colour profile converted to sRGB.
5. HTML/SVG originals wait for the importer checkpoint (recommended).
6. Approve starting checkpoint 2 with this scope.
