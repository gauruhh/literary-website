# Phase 3 M5, checkpoint 2: upload pipeline and media route

Status: **COMPLETE 2026-12-04**. Approved and implemented 2026-12-04 (commits b631744 to 3aaf3eb; CI evidence in section 10). All required tests passed (CI; Admin auth rerun 47328815041). Hosted placeholder check passed: 38 + 9 checks (`docs/runbooks/m5-hosted-media-check.md`). No hosted upload has been made: hosted testing needs separate approval.
Builds on migration 10 (applied 2026-12-04). Closes the application-side parts of OI-34 that belong to uploads and serving.

## 1. Owner decisions (2026-12-04)

| # | Decision |
|---|---|
| 1 | Dependencies `sharp` 0.35.6 and `pdfjs-dist` 6.5.438, exact versions, direct, **server-only** in this checkpoint. No `react-pdf`, no other packages. Check advisories, transitive dependencies, native libraries and Node/CI compatibility before installing. Audit after installing; no unrelated upgrades. Stop if an approved version has an unresolved applicable vulnerability |
| 2 | Image variants **480, 960, 1600 px WebP**. Originals byte for byte with SHA-256. Aspect ratio and transparency kept. Orientation applied before metadata is removed. All metadata stripped from derivatives. No upscaling, no cropping. Fine manga lines and small dialogue text stay readable. Decoded content validated, not just names, types or magic bytes |
| 3 | Initial limits: **images 15 MB and 30 MP; PDFs 25 MB and 500 pages**, configurable in one documented place (`src/config/media.ts`). Bounded memory, time, concurrency and decompression. Check Vercel compatibility and report conflicts |
| 4 | PDF.js for structure and page count; no scripting, external loading or active content. The served copy described exactly (not "sanitised"). Safe handling of encrypted, malformed and active-content PDFs. Private original and checksum kept |
| 5 | Approved private-storage architecture. Permissions checked before accepting or processing. No public file or incomplete usable record after a failure. Clean-up of partial failures. Read-only orphan report; **no destructive orphan clean-up**. Storage quota covers originals and derivatives |
| 6 | `/media/<id>` and the administrator-only original route, with the caching rules of the migration 10 review (`private, no-cache` + ETag; re-check before 304 and on every Range request; originals `private, no-store`; safe file names; type and `nosniff`; no service role). Direct Storage requests must not bypass privacy. Storage cache headers measured |
| 7 | Minimal, functional, accessible admin panel: progress, understandable errors, file information, storage use. No artistic redesign |
| 8 | Tests listed in the approval (section 9), automation-first, fabricated fixtures, heavy tests on GitHub Actions |
| 9 | HTML/SVG, importer, manga editor and reader views stay out. No real literature or valuable media. No hosted upload tests without approval. Option B and original-media restoration stay mandatory before valuable originals |

## 2. Dependency audit

| Check | sharp 0.35.6 | pdfjs-dist 6.5.438 |
|---|---|---|
| Advisories (GitHub advisory database, 2026-12-04) | None applies. Newest fixed: GHSA-wq5f-xc86-pv6w (librsvg, < 0.35.5), GHSA-rgj7-g3m4-5g8c (libheif, < 0.35.4), GHSA-f88m-g3jw-g9cj (libvips, < 0.35.0) | None applies. Newest fixed: GHSA-hq66-cqwq-w95j (arbitrary JavaScript on opening a PDF, 5.6.83 to < 6.2.108) |
| Licence | Apache-2.0; prebuilt libvips binaries `@img/sharp-libvips-*` 1.3.5 LGPL-3.0-or-later (unmodified, dynamically loaded, server only) | Apache-2.0 |
| Runtime dependencies | `semver` 7.8.6 (ISC), `@img/colour` 1.1.0 (MIT), `detect-libc` 2.1.2 (Apache-2.0): no advisories | None. Optional `@napi-rs/canvas` 1.2.1 (MIT, no advisories, ≈ 36 MB native binary per platform) |
| Native code | libvips with its codecs (libjpeg-turbo, libpng/spng, libwebp, libheif/aom); the advisories above are all fixed in this release | `@napi-rs/canvas` (Skia). pdf.js loads it only to polyfill drawing APIs; parsing never uses it. **Excluded from the deployment trace** (checked by `scripts/check-media-trace.mjs`); locally and in CI npm still installs it |
| Node / CI | Node ≥ 20.9 (we run 26.14 locally and 26 in CI, `.nvmrc`) | Node ≥ 22.13 or ≥ 24 |
| Maintenance | Release 2026-11-28 | Mozilla, release 2026-11-01 |
| After install | `npm audit`: **0 vulnerabilities** (all and production). Lockfile: adds `pdfjs-dist` and the optional `@napi-rs/canvas` binaries (13 entries); `sharp`, `@img/colour` and sharp's `semver` move from optional to direct; **no version changes, no removals**. The npm warning about install scripts concerns two existing dev tools (`@parcel/watcher`, `@swc/core`), not the new packages | |

**Corrections to the proposal:**
- `isEvalSupported` no longer exists in pdf.js 6: the library no longer uses `eval` or `new Function` at all. Verified in the shipped build files.
- pdf.js refuses Node `Buffer`s and is given a plain copy.

## 3. Upload pipeline (as implemented)

```
browser                          server action (aal2 admin)               Storage (RLS)
  │ 1. prepareMediaUpload ──────► admin? type? size? work? budget?
  │ ◄──── id, private URL, own token
  │ 2. POST originals/<id>.<ext> (Cache-Control: no-cache, progress) ─────► aal2 admin + path shape
  │ 3. finalizeMediaUpload ─────► (one at a time per instance)
  │                               read original back ◄──────────────────
  │                               bytes → type; full decode / PDF worker
  │                               budget again; derived files ─────────► derived/<id>.<ext>, no-cache
  │                               ALL rows in ONE insert (or remove every file written)
```

- **Nothing passes through a function's request body.** The original goes straight to Storage, so Vercel's 4.5 MB request limit does not apply. This is checked: the largest request to the app during a > 4.5 MB upload is recorded in CI.
- **Permissions before anything is accepted or processed:** each action calls `requireAdmin()` (verified claims at aal2 plus the database role). Storage RLS allows only the aal2 administrator to write, and only `originals/<uuid>.<ext>` or `derived/<uuid>.<ext>` in the private bucket.
  The browser gets its own access token back from the server, which it already holds in the session cookie. This keeps `supabase-js` and the environment module out of the browser bundle, so the CI secret scan stays unchanged.
- **No public or incomplete state after a failure:**
  - Rows are written last, in one statement, so either the original and all its derived files exist, or none do.
  - Any failure removes every object the upload wrote.
  - An object without a row is never readable by visitors: Storage serves only `derived/` objects whose row is in public use.
  - If a removal fails, the object stays private and appears in the read-only report.
- **Budget:** `storageBudget.maxBytes` (900 MiB of the Free plan's 1 GB, across all buckets).
  - Checked before upload, counting the original plus an estimate equal to its size.
  - Checked again before the derived files are written, once their real sizes are known.
- **Concurrency:** one upload is processed at a time per server instance, two more may wait, and beyond that the answer is "busy". The panel retries automatically: 10 times, 3 s apart.
- `Cache-Control: no-cache` is sent as an exact header (N1). `supabase-js` would send `max-age=no-cache`, so plain `fetch`/XHR is used instead.

## 4. Images

- The type comes from the bytes: JPEG, PNG, WebP, or AVIF (HEIF with AV1). The file name and declared type are ignored, apart from a friendly early refusal. HEIC, GIF, TIFF, BMP, SVG, HTML and ZIP are named in the refusal.
- **Header first:** dimensions are read without decoding.
  - Over 30 MP, or over 20,000 px on a side (thin strips), is refused before any pixel is decoded, which covers decompression bombs.
  - Animated or multi-image files are refused.
- **Full decode:** every pixel is decoded, streamed, at the strictest failure level (`failOn: "warning"`), so truncated or damaged data is refused.
- **Derived files:**
  - Each approved width the image reaches, plus its own width when it is narrower than 1,600 px and more than 10 % wider than the largest width kept. A 300 px image gives one 300 px copy, never enlarged.
  - Fit `inside` (no cropping), EXIF orientation applied first, converted to sRGB, transparency kept.
  - **No metadata at all:** EXIF, GPS, XMP, IPTC and ICC are removed. Tests check this with a fabricated sideways JPEG carrying GPS, XMP and a P3 profile.
- **Lossy or lossless, whichever is smaller:** each width is encoded both ways (lossy quality 86 with `smartSubsample`; lossless at effort 1). This keeps line art pixel-exact; see section 8.
- **Bounded resources:** one libvips thread, no operation cache, and sharp's own 45 s timeout per pipeline.

## 5. PDFs

**What the served copy is:** a **byte-for-byte copy of the checked original**, stored as `derived/<id>.pdf`.
- **It is not sanitised:** nothing is removed or rewritten.
- It exists so that the original object itself is never readable by visitors (Storage serves only `derived/` objects).
- Its safety rests on:
  1. the checks below at upload;
  2. the response headers (`application/pdf`, `nosniff`, `default-src 'none'`);
  3. the future reader (Phase 4), which will render with pdf.js and scripting disabled.
- The original and its SHA-256 are kept privately. The copy has the same SHA-256 (recorded on both rows).

**Isolation:**
- pdf.js runs in a Node **worker thread** with a heap limit (512 MB) and a 45 s deadline, after which the thread is terminated.
- It parses from memory with no font, CMap, ICC or WASM URLs (no external loading), `stopAtErrors`, no XFA, no font faces and no rendering.

**Policy:**

| PDF | Result |
|---|---|
| Not a PDF; damaged; cut short (no `%%EOF` at the end); unparseable pages or annotations | Refused: "could not be read completely" |
| Encrypted (needs a password, **or** only carries permission restrictions) | Refused: "save an unprotected copy" |
| More than 500 pages | Refused. A false `/Count` is ignored: pdf.js walks the real page tree, so a huge declared count costs nothing and the stored count is the real one |
| JavaScript: document open action, name tree, page or form-field actions | Refused |
| Launch, remote or embedded GoTo, SubmitForm, ImportData, non-web link targets (`javascript:`, `file:`, relative), or any automatic action on opening other than going to a page | Refused |
| Embedded files or file-attachment annotations | Refused |
| XFA forms; sound, movie, screen, 3D or RichMedia | Refused |
| Any of these names in the uncompressed bytes (second layer: `/JavaScript`, `/JS`, `/Launch`, `/EmbeddedFile(s)`, `/RichMedia`, `/XFA`, `/SubmitForm`, `/ImportData`, `/GoToE`, `/GoToR`, `/Sound`, `/Movie`, `/Rendition`) | Refused |
| Ordinary `https:`, `http:` and `mailto:` links | **Accepted**; their number is recorded (`variants.links`) |
| Named navigation (next page and the like), `resetForm`, optional-content toggles | Accepted (no effect outside a viewer) |

## 6. Media routes

**`GET /media/<id>`** (derived files only; originals are never served here, not even to the administrator):
- **Authorisation, twice per request, before any byte or 304:**
  1. The media row must be visible to the requester under RLS. Visitors see only a derived file in use by something public; the aal2 administrator also sees unused files, for previews.
  2. Storage reads the object with the requester's rights, under the same rule.
- **Response headers:**
  - `Cache-Control: private, no-cache`;
  - `ETag` (Storage's content fingerprint, see section 12);
  - `Content-Type` from the row;
  - `X-Content-Type-Options: nosniff`;
  - `Cross-Origin-Resource-Policy: same-origin`;
  - CSP `default-src 'none'; frame-ancestors 'self'`, plus `sandbox` for images (a sandboxed PDF cannot be shown inline);
  - `Content-Disposition: inline; filename="<id>.<ext>"`.
- **Conditional requests:** a matching `If-None-Match` gets 304 only after both checks.
- **Ranges (PDF only):** one range gives 206 with `Content-Range`. A range past the end gives 416 `bytes */size`, also only after the check. Several ranges or bad syntax are ignored, and the whole file is sent, as RFC 9110 allows.
- **Unavailable files:** unpublished, Trash, unused, original, unknown or malformed ids all get the same 404 with `no-store`.
- The proxy no longer runs for `/media/`: no locale redirect, and no cookie is ever set on a media response.

**`GET /admin/media/<id>/original`:**
- Requires the aal2 administrator: the proxy gate first, then `checkAdminSession()`, then the admin-only details function, then Storage RLS.
- Always `attachment`, with a safe file name: an ASCII fallback with quotes, semicolons and backslashes removed, plus the exact name RFC 8187-encoded.
- `private, no-store`, `nosniff`, CSP `default-src 'none'; sandbox`.
- Visitors are redirected to sign-in, an aal1 administrator to MFA. A non-original, unknown or malformed id gets 404.

## 7. Limits and deployment compatibility

All limits are in `src/config/media.ts`.

| Limit | Value | Fits |
|---|---|---|
| Image original | 15 MB, 30 MP, 20,000 px per side | Bucket 50 MB; decode ≈ 120 MB of pixels at most, streamed |
| PDF original | 25 MB, 500 pages | Bucket 50 MB; worker heap 512 MB |
| Processing | 1 at a time per instance, queue 2; sharp 45 s per pipeline, 1 thread; PDF 45 s, 512 MB heap | Vercel Hobby: 2 GB, 1 vCPU, 300 s |
| Server action duration | `maxDuration = 120` on `/admin/media` | ≤ 300 s (Hobby) |
| Request body | Files never pass through the app | Vercel 4.5 MB request limit (20 MiB beta not needed) |
| Response body | `/media/<id>` streams from Storage | Vercel's response limit does not apply to streamed responses (still counted in duration) |
| Storage | 900 MiB budget across buckets | Free plan 1 GB; global file limit 50 MB |
| Upload method | Standard (single request) uploads up to 25 MB | Supabase documents standard uploads as ideal up to 6 MB and resumable (TUS) uploads above. Larger files work but restart from zero if the connection drops (section 12) |

Deployment checks (CI, `scripts/check-media-trace.mjs` after `next build`):
- the PDF worker, its core and the two pdf.js build files are traced into the `/admin/media` function;
- `@napi-rs/canvas` is not;
- no sharp or pdf.js code is in any browser bundle.

**Not verified on Vercel itself:** no deployment is approved.

## 8. Measurements (fabricated images, local machine; CI numbers in section 10)

**Lossy WebP quality on line art.** Fabricated 2400 × 3400 line art (1 px hatching, thin diagonals, small blocky lettering). PSNR is measured against an exact resize to the same width.

| Quality | 480 px | 960 px | 1600 px |
|---|---|---|---|
| 82 | (not recorded) | 441,700 B, 38.2 dB | 979,158 B, 39.8 dB |
| 86 | 78,088 B, 39.2 dB | 482,654 B, 40.1 dB | 1,086,038 B, 41.4 dB |
| 90 | 94,242 B, 41.7 dB | 539,348 B, 42.3 dB | 1,219,268 B, 43.7 dB |

**Lossless versus lossy at the same widths:**

| Source | 480 px | 960 px | 1600 px |
|---|---|---|---|
| Line art | lossless **3,298 B** vs lossy 78,088 B | **6,562 B** vs 482,654 B | **8,146 B** vs 1,086,038 B |
| Photograph-like gradient | lossy **2,744 B** vs lossless 112,132 B | **7,832 B** vs 603,932 B | **20,102 B** vs 1,361,836 B |

Hence the rule "encode both, keep the smaller":
- line art is stored pixel-exact, so hairlines and small lettering are exactly as resized;
- photographs are stored lossy, at 39–41 dB.

The unit test requires ≥ 32 dB for the 1600 px line-art copy.

**Processing time and memory, Windows laptop, one libvips thread:**

| Original | Time | Result |
|---|---|---|
| 1200 × 600 JPEG | < 1 s | – |
| 4000 × 3000 JPEG (12 MP) | ≈ 1.6 s (lossy only; both encodings: see CI) | 3 widths, 31.6 KB in total from a 758 KB original |
| 30 MP JPEG | Full validation 2.3 s, derived files 1.8 s | Peak process memory 163 MB |

## 9. Tests

**Unit tests (Vitest), 71 new:**

| File | Covers |
|---|---|
| `src/lib/media/detect.test.ts` | Each format, disguised HTML and SVG, other formats, a PDF header only at the start |
| `src/lib/media/http.test.ts` | Range parsing (16 cases: 206, 416, ignored), ETag comparison, header-injection-proof file names, Nepali names, media headers |
| `src/lib/media/image-core.test.ts` | Each format; type mismatch; truncation; random bytes behind a valid signature; a 36 MP decompression bomb of ≈ 100 KB refused from the header in well under 5 s; a 400 MP header; a thin strip; animation; EXIF rotation; original bytes unchanged; widths, aspect ratio and no cropping; no upscaling; orientation then metadata removal (EXIF, GPS, XMP, IPTC, ICC); transparency; line-art readability (PSNR) |
| `src/lib/media/pdf/inspect.test.ts` | Page count; the 500/501 limit; false counts; truncated and garbage files; bytes unchanged; JavaScript (open action, name tree, form); Launch; `javascript:` links; embedded files and attachment annotations; XFA; encryption; web links accepted; the second layer; the worker thread, its deadline and crash handling |
| `src/lib/media/limiter.test.ts` | Order, one at a time, queue limit, a slot freed after an error |

**Integration (`e2e-auth/media.spec.ts`, Admin auth workflow, local stack, fabricated files):**
- upload and stored state, original byte for byte, no-cache objects, metadata removal;
- eleven refused files (misleading type and extension, truncated, bomb, animated, JavaScript, attachment, encrypted and truncated PDFs, oversized, SVG), leaving nothing behind;
- PDF copy byte for byte;
- shared image, and a PDF without a work;
- two concurrent uploads;
- budget before upload and during processing;
- clean-up after injected database and storage failures (local stack only);
- request bodies under the function limit for a file over 4.5 MB;
- route headers, ETag, and 304 only while published;
- 404 at once after unpublishing, for conditional and Range requests too;
- PDF 206, suffix range, 416, several ranges;
- direct Storage requests as visitor and reader matching the route;
- actual Storage response headers recorded;
- original downloads (headers, bytes, refusals, aal1 held at MFA);
- no uploads to `media-public` or by readers or visitors, and no other path shape;
- Trash;
- axe (WCAG 2.2 AA) on the panel;
- performance (route versus direct Storage; anonymous listing for N5).

## 10. CI evidence (GitHub Actions, local Supabase stack, fabricated files only)

- **CI** (lint, typecheck, unit tests, build, secret scan, media build checks): passed on every push of this checkpoint (last: run 47328814947).
- **Admin auth** run 47328815041 (commit 3aaf3eb): **all media tests passed** (73 passed in total). One failure: the existing autosave test "unsaved writing survives a crashed tab" (`e2e-auth/autosave.spec.ts:189`); see section 12, item 12.
- **Defects found by the integration tests and fixed before the checkpoint was finished:**
  - PostgREST sends NULL for a column that only some rows of a bulk insert set, so every upload was refused (`variants: {}` plus `defaultToNull: false`).
  - The site-wide static CSP replaced the media route's sandboxed policy, and the proxy replaced the original download's policy and `no-store`. Both now keep their own headers.
  - Identically named cover/PDF buttons: the file name is now part of the accessible name.

Measurements recorded by the tests (`[measure]` lines, CI runner):

| Measurement | Result |
|---|---|
| 1200 × 600 JPEG with GPS/XMP/ICC | 2 sizes, 1 KB, 0.3 s |
| Two concurrent uploads (2400 × 3400 line art PNG, 4000 × 3000 photo-like JPEG) | Both saved: line art 3 sizes / 18 KB in 1.7–2.2 s, photo 3 sizes / 31 KB in 2.7–3.5 s; wall clock 5.5–7.3 s (processed one after the other) |
| > 4.5 MB file (7.29 MB noise JPEG) | Largest request to the app **136 bytes**; exactly one direct upload to Storage; stored object exactly 7,289,545 bytes; 3 sizes (1.6 MB) in 1.8–2.2 s |
| Actual Storage response headers (direct authenticated download of a published WebP) | `cache-control: no-cache`, `content-type: image/webp`, ETag present, `accept-ranges: bytes`; **no `x-content-type-options`, no `content-disposition`** (Storage's own; the app route adds both) |
| First byte, 5 requests each (172-byte image) | Route 8–11 ms; direct Storage 3–4 ms |
| PDF 64 KB range via the route | 8 ms each |
| N5: visitor listing the derived folder | 16 ms; bucket holds 20 objects, visitor sees 2 (the published ones) |

## 11. OI-34 after this checkpoint

| Item | Status |
|---|---|
| N1 no-cache objects, real Storage headers | **Verified on hosted:** stored `no-cache`, served as `private, no-cache`. The CDN answers HIT while access lasts and BYPASS (refused) immediately after unpublishing |
| N2 bytes, not declared types; `nosniff` | Implemented (bytes, full decode, route `nosniff`); Storage's own download headers recorded |
| N4 `media-public` private | M6 (unchanged; still empty, unwritable, tested again) |
| N5 policy cost | Measured on the local stack (small scale); hosted visitor download about 380–450 ms from Nepal. Repeat at realistic scale later |
| R1 importer builds `media` | Importer checkpoint |
| R2 originals only as `attachment` | Implemented for image and PDF originals; HTML/SVG viewer with the importer |
| R3 route test | Done (unused, draft and unpublished files: 404) |
| Route caching requirements | Implemented and tested |

## 12. Known limitations and decisions requiring approval

**Owner decisions on this section (2026-12-04):**
- Keep the Storage ETag (item 1).
- Public media lookup deferred to Phase 4 (item 2).
- Published cover/PDF changes allowed after the explicit confirmation (item 3).
- Encrypted PDFs refused; ordinary http, https and mailto links allowed (item 4).
- Direct Storage `nosniff` tracked, with no redesign, as long as validation and privacy controls stay effective (item 13).
- Dependabot PRs deferred (item 14).

Admin auth rerun 47328815041 (attempt 2) **passed**, so item 12 is intermittent; it is tracked. Hosted check: `docs/runbooks/m5-hosted-media-check.md`.

1. **ETag is Storage's content fingerprint, not the SHA-256** (review 9.5.1 asked for the SHA-256).
   - The SHA-256 column is admin-only since OI-22, so the route cannot read it as a visitor.
   - Storage's tag is also a content fingerprint, and the authorisation order is unchanged.
   - Option: grant `select (sha256)` to visitors for derived rows (a migration). The SHA-256 of a published derived file is not sensitive. **Decision needed.**
2. **Reader pages will need a public way from an original to its served copies.**
   - Covers and PDFs point to originals, which visitors cannot read, and `original_id` is admin-only.
   - Needed for Phase 4 (a migration: a public lookup or column grant). Not needed in this checkpoint.
3. **Covers and PDFs take effect at once on a published work** (the panel asks first). They do not go through draft and publish. Keep this, or move it into the publishing flow later?
4. **Encrypted PDFs are refused even when they only carry restrictions**, and web and email links are allowed. Confirm.
5. **Standard uploads up to 25 MB:** no resumption after a dropped connection. Resumable (TUS) uploads would need a dependency or a hand-written client. Propose only if needed.
6. **Per-instance limits:** concurrency and the budget check are per server instance. Simultaneous uploads on two instances could pass the budget together; the budget keeps a reserve of about 100 MB below the plan's 1 GB.
7. **`@napi-rs/canvas` behaves differently by environment:** installed and loaded by pdf.js locally and in CI; left out of the deployment, where pdf.js only logs a warning. Parsing is unaffected.
8. **Process-wide sharp settings:** `sharp.concurrency(1)` and `sharp.cache(false)` also apply to Next.js's image optimiser in the same process (not used yet).
9. **Small gaps:**
   - Shared images cannot yet be set as a cover from the panel (only images of the work itself).
   - The route is not tested with a signed-in reader's app session, because readers cannot sign in to the app yet. Storage is tested with a reader token.
10. **Not verified on hosted:** Supabase CDN behaviour for authenticated downloads, hosted Storage headers, and performance at hosted scale. Needs the approved hosted check with placeholder files.
11. **Option B and original-media restoration** remain mandatory before valuable originals are stored.
12. **The autosave "crashed tab" test is intermittent:**
    - It failed in 2 of 5 Admin auth runs of this checkpoint, after passing in the six runs before it.
    - Received: the server draft already held the line typed while the browser was offline.
    - This checkpoint changed no editor or autosave code. The test runs before the media tests, and it has not been weakened.
    - Cause not yet known (hypothesis: a timing gap in Playwright's offline emulation around navigation). To investigate separately.
13. **Direct Storage downloads carry no `nosniff`** (measured). They serve only derived files in public use, with the content type the pipeline set (`image/webp`, `application/pdf`), checked from decoded content. The app route adds `nosniff`, `Content-Disposition` and CSP; Phase 4 readers use the route.
14. **Dependabot branches** rebased before the fixes failed the media setup. They need a rebase; merging stays the owner's decision.
15. **Cover and PDF changes are not audited** (found in the hosted check): the audit log records media creation and status changes, not changes to `cover_media_id` or `pdf_media_id`. Fixing it needs a trigger (a migration); proposed for the next migration.
