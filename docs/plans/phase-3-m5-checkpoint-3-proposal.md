# Phase 3 M5, checkpoint 3: HTML/SVG manga importer (proposal for approval)

Status: **COMPLETE 2026-12-05** (approved 2026-12-04, C3-1 to C3-8). CI: run 47526531905 passed; Admin auth run 47526532142 passed, 88 of 88. **Owner acceptance 2026-12-05:** both *Dui Dhukur* chapters passed all 16 artistic fidelity checks and the 5 usability checks (page visibility, navigation position, scrolling, no artwork obstruction, chapter rendering), browser-only. Usability fix verified: Admin auth run 47529863646, 88/88. No further manual verification needed unless a regression appears.
Owner conditions:
- limits consistent with the approved M5 requirements;
- font licences verified and fonts served locally;
- original and visual fidelity preserved;
- isolation, inert parsing, server validation and private storage kept;
- *Dui Dhukur* stays browser-only (`docs/runbooks/dui-dhukur-dry-run.md`);
- the cover/PDF audit waits for the next migration;
- hosted placeholder media left untouched.

Original proposal date: 2026-12-04. Builds on the approved M5 plan (`phase-3-m5-media-and-manga.md`, section 2.2 and the additional requirements 1–4, 8 and 9), migration 10 (applied) and checkpoint 2 (complete).
**No migration, no new dependency, no hosted upload of real work.**

## 1. Scope

**In:**
1. **Manga chapters, minimally.** Create, rename and open chapters of a `manga` or `illustrated` work, reusing the existing chapters screen. `create_section` already allows them. Needed so an import has a target.
2. **Upload of the original.** `.html` (≤ 5 MB) or `.svg` (≤ 5 MB), through the checkpoint 2 pipeline:
   - direct to the private bucket, SHA-256 recorded, byte-for-byte;
   - the type taken from the bytes (an HTML document, or SVG XML without a DOCTYPE or entities);
   - never served inline; the original download stays `attachment`.
3. **Inert parsing in the admin's browser** (`DOMParser`; scripts never run, nothing is fetched). Page detection in order:
   1. `data-page`;
   2. repeated containers with one top-level `<svg>` each;
   3. each top-level `<svg>`.

   The author sees the count and can switch the rule. A standalone `.svg` is one page.
4. **Conversion** into allow-listed JSON page trees: elements, attributes, text exactly as written (NFC only), ids prefixed per page with `url(#…)` and `href="#…"` rewritten, and `data:` PNG/JPEG/WebP images within limits. The allow-list is in plan 2.2, step 4.
5. **CSS import.** Rules become JSON with a selector grammar and a property allow-list. No `@import`, `@font-face`, external `url()`, `position: fixed/sticky` or large `z-index`. Light and dark rules are kept. Fonts are mapped to Bangers, Patrick Hand, or our faces; anything else falls back and is reported.
6. **Server boundary.**
   - A Server Action (aal2) receives JSON only and validates it with strict zod schemas:
     - allow-lists;
     - limits on nodes, depth, path-data length, text length, `data:` image size and CSS rules;
     - internal references only.
   - It re-checks embedded images with the checkpoint 2 image checks.
   - It stores each page tree as `derived/<id>.json` (role `page_tree`, linked to the original), with the same clean-up-on-failure rules as checkpoint 2.
   - It saves the chapter's `manga_doc` with `save_manga_draft`: pages, media ids, and an `import` block with the report and warnings.
7. **Rendering of a page tree** on the server with `createElement` from the same allow-list, and our own serialisation of the scoped CSS. Never `dangerouslySetInnerHTML`.
8. **Import screen:**
   - the report: pages found, and everything removed, mapped or substituted;
   - warnings that must be acknowledged;
   - a side-by-side preview per page, with keyboard navigation between pages:
     - **left:** the original in an admin-only sandboxed frame. A new route `/admin/media/<id>/sandbox` sends `sandbox allow-scripts`, `default-src 'none'`, `img-src data:`, `font-src 'self'` and no `connect-src`, which gives an opaque origin and no network (D4);
     - **right:** the imported page.
   - **"Confirm the imported appearance"** calls `confirm_manga_import`. Any later change withdraws it (database trigger, migration 10).
9. **Browser-only dry run (D5).** The same screen without uploading: parse, convert and report in the browser, with nothing sent or stored. This is how the owner can check *Dui Dhukur* and share only the report.

**Out (later checkpoints, as planned):**
- the reader core (modes, fullscreen, zoom, progress), plan step 4;
- publishing a manga chapter to readers, and public manga pages;
- image manga overlays and bulk page upload (step 6);
- PDF manga in the reader (step 7);
- manga revision restoration (M5 acceptance, its own checkpoint);
- exports and the originals backup workflow (step 8).

The import stores a **private draft only**. `publish_section` for manga already exists in the database, but no publish button for manga chapters is added in this checkpoint.

## 2. Limits (in `src/config/media.ts`)

| Limit | Proposed |
|---|---|
| HTML or SVG original | 5 MB |
| Pages per import | 500 (database limit) |
| Elements per page / per import | 20,000 / 200,000 |
| Nesting depth | 64 |
| Path data per `d` / per page | 200 KB / 2 MB |
| Text per node | 10,000 characters |
| Embedded `data:` image | **1 MB** each (corrected from 5 MB: images live inside their page file, which is limited to 2 MB), 30 MP, the checkpoint 2 checks |
| CSS rules / declarations per import | 2,000 / 20,000 |
| Page tree file | 2 MB |

The real file (~432 KB, 11 pages) is far inside these. The limits are checked in the browser for early messages, and again on the server.

## 3. Security

Plan section 3 applies unchanged. Each row gets a malicious fixture:
- `<script>`, `on*` attributes, `javascript:`/`data:text/html` URLs;
- external `use`, `image` or `href`; `foreignObject` holding a form or iframe; SMIL `animate`/`set` changing `href`;
- CSS `@import`, external `url()`, `expression()`, `position: fixed`, `z-index: 2147483647`, selectors escaping the scope;
- XML entities / billion laughs, a DOCTYPE in SVG;
- deep nesting, giant path data, too many nodes, an oversized `data:` image, a decompression bomb inside `data:`;
- a malformed tree sent straight to the Server Action, bypassing the browser.

**Sandbox test (Playwright):** the original in the frame cannot read cookies, `localStorage` or `parent`; it cannot make network requests; and its scripts cannot reach the admin page.

## 4. Fidelity (requirement 2)

Measured on several synthetic placeholder manga with different structures:
- `data-page`;
- container pages;
- bare SVG pages;
- different `viewBox` values and aspect ratios;
- HTML-positioned and SVG-text bubbles;
- light and dark rules;
- Nepali and English text.

The checks:
- text identical (byte for byte after NFC);
- element and attribute counts per page;
- bubble positions (bounding boxes);
- a **visual comparison**: Chromium screenshots of the sandboxed original page and the imported page, pixel difference below a threshold, with the difference images kept as CI artifacts.

All placeholder manga are written for the tests and clearly labelled.

## 5. Tests

- **Vitest:** the zod page-tree and CSS validators (the security boundary, pure JSON), id-rewriting and CSS-scoping helpers, the type check of the bytes, and the limits.
- **Playwright, real Chromium:**
  - the converter, run in the browser where it runs in use, so no DOM library is needed in the unit tests;
  - the import flow and the dry run (nothing sent);
  - the warnings gate and confirmation, and its withdrawal after a change;
  - the malicious fixtures, the sandbox isolation and the fidelity screenshots;
  - axe on the import screen.
- **Local-stack integration (Admin auth workflow):**
  - the stored page trees and `manga_doc`;
  - clean-up after injected failures;
  - aal1 and visitor refusals;
  - the sandbox route's headers;
  - page trees never readable by visitors while unpublished.
- **pgTAP:** no new SQL. The existing `080_media_manga` covers `save_manga_draft` and `confirm_manga_import`.

## 6. Decisions requested

| # | Decision | Recommendation |
|---|---|---|
| C3-1 | Scope as in section 1, including minimal manga chapters, so the importer comes before the reader core (the plan's order was structure → reader → importer) | Approve: the importer is the riskiest part and gives the reader real data |
| C3-2 | No DOM library: the converter is tested in real Chromium; only the JSON validators run in Vitest | Approve (no new dependency; tests use the parser that is actually used) |
| C3-3 | Fonts Bangers and Patrick Hand through `next/font/google` (SIL OFL), downloaded at **build time** and served from our origin; no request to Google when reading | Approve (no dependency; builds already have network access) |
| C3-4 | Page trees stored as `derived/<id>.json` in the private bucket, as planned, rather than inside `manga_doc` | Approve (keeps drafts and revisions small; the 2 MB `manga_doc` limit would allow only a few pages) |
| C3-5 | Limits in section 2 | Approve, or adjust |
| C3-6 | Standalone `.svg` imports as a one-page chapter in this checkpoint | Approve (same validation; small) |
| C3-7 | The cover/PDF audit gap (checkpoint 2, item 15) waits for the next migration, together with anything later checkpoints need | Approve |
| C3-8 | The *Dui Dhukur* dry run in the browser after this checkpoint, on the dev site, by the owner; only the report is shared | Confirm timing |

## 7. Unchanged rules

- Placeholder manga only.
- No real literature or valuable media uploaded.
- Hosted checks use generated files and need approval.
- No migration, deployment, paid service, skill or dependency without approval.
- Option B and original-media restoration remain mandatory before valuable originals are stored.

## 8. Implementation (2026-12-05)

**Limits checked against the approved M5 requirements:**
- HTML ≤ 5 MB (plan 2.2), ≤ 500 pages, and the chapter document ≤ 2 MB (`is_manga_doc`): all unchanged.
- Embedded images corrected to 1 MB each, so a page file (≤ 2 MB) can hold them; they also pass the checkpoint 2 image limits.
- All limits are in `src/config/media.ts` (`mangaImportLimits`).

**Fonts:**
- Bangers and Patrick Hand: SIL OFL, verified in google/fonts (`ofl/bangers/METADATA.pb`, `ofl/patrickhand/METADATA.pb`).
- They come through `next/font/google`, downloaded at build time and served from our origin. No request goes to Google when reading (tested: no outside requests while reviewing).

**Files:**

| Area | Files |
|---|---|
| Model and allow-list (browser, server, renderer) | `src/lib/manga/model.ts`, `css.ts`, `react.ts` |
| Conversion (browser, inert) | `src/features/manga/import/convert.ts` |
| Upload, re-validation, confirmation | `src/features/manga/actions.ts`, `queries.ts`; `src/lib/media/markup.ts` |
| Screens | `src/features/manga/MangaImporter.tsx`, `MangaPage.tsx`, `MangaChapter.tsx`, `forms.tsx`; `/admin/media/manga-check`; the chapter page |
| Original view | `/admin/media/<id>/sandbox` (opaque-origin sandbox, `frame-ancestors 'self'`); admin CSP `frame-src 'self'`; `X-Frame-Options` lifted only on that route |
| Works | `manga` and `illustrated` can be created and have chapters |

**Design notes:**
- Imported pages render only in the browser: the admin nonce policy blocks inline styles in server HTML. Their CSS is applied as an adopted stylesheet scoped to the page, and page roots hidden by the file's own CSS are shown.
- Page trees and the stylesheet are private `derived/<id>.json` files, linked to the original.
- Re-importing replaces the chapter's pages. Earlier page files stay, because the revision history references them.

**Not changed:** no migration, no dependency, no hosted upload.

**Tests:**
- **Unit:** 44 new, in `src/lib/manga/model.test.ts`: validators, hostile values, limits, CSS scoping, rendering, chapter document, byte identification.
- **Local stack:** `e2e-auth/manga.spec.ts`:
  - the dry run sends nothing and its report holds no text;
  - four structures, an entity SVG refused, and an exact Nepali double space kept;
  - the original kept byte for byte, private, and its download;
  - no visitor access through the route or Storage;
  - fonts, positioning, z-index limit and id prefixing;
  - isolation probe: cookie, storage, parent and network all blocked, opaque origin;
  - the hostile file reduced to safe text;
  - sandbox route headers and refusals;
  - a tampered page refused by the server, leaving nothing behind;
  - fidelity, with text identical and a pixel difference under 3 %;
  - the confirmation gate and its withdrawal;
  - axe on both screens.

**Compatibility with the owner's chapters (2026-12-05).** Structure checked against Dui Dhukur Part 1 (6 pages, 21 panels) and Part 2 (11 pages, 52 panels), using a fabricated fixture of the same shape (`gridManga`). Fixed:
- page markers: `article.pg`, `.pg`, `.page`, `data-n` and page ids;
- shared SVG definitions outside the pages: copied into each page under an `s-` prefix;
- `@container` rules: imported, validated and scoped;
- shorthands written with `var()` (borders, bubble tails): taken from the declaration text and validated like any declaration;
- background and `border-image` longhands now allowed;
- navigation outside the pages is now reported;
- the file input is enabled only after hydration (a file chosen earlier was ignored);
- `<use>`/`<feImage>` elements whose reference is refused are dropped.

**Isolation:** each of the original's outside requests must be refused by the browser before it is sent (CSP, or the same-origin rule for SVG `<use>`); none may complete, and our pages attempt none.

**Fidelity:**

| Check | Mean pixel difference |
|---|---|
| Grid panel drawing | 0.027 |
| Bare SVG page 1 | 0.016 |
| Bare SVG page 2 | 0.004 |

**Known, tracked:** the intermittent autosave crashed-tab test (checkpoint 2, item 12).
