# Phase 3 milestone 5: media pipeline and manga (plan for approval)

Status: **approved by the owner 2026-12-03; M5 start approved 2026-12-04** (decisions in sections 9 and 10). Migration 10 is applied only by the owner, after separate approval.
Requirements: FR-05, FR-10, FR-24 to FR-28, SR-04, SR-07, SR-14, NFR-11 (REQUIREMENTS.md).
Development and tests use **placeholder** manga only (a synthetic HTML manga written for the
tests, clearly labelled), until backups are configured and verified.

## 1. What the reference work tells us

The owner's *Dui Dhukur: Part 2* (described by the owner; not in the repository):

| Property | Consequence for the design |
|---|---|
| One self-contained HTML file, ~432 KB, 11 pages | Import one file per chapter or part; no asset folders to resolve |
| Artwork is inline SVG; no image files | Pages can be stored as vector trees: crisp at any zoom, small, real text |
| Embedded CSS and JavaScript | CSS is imported (sanitised, scoped); the JavaScript is **not** run on our site: its features are provided by our reader |
| Speech bubbles and captions | Kept as real text (selectable, searchable, read by screen readers) |
| Google Fonts (Bangers, Patrick Hand) | Self-hosted at build time; no request to Google at reading time |
| Prev/next, page select, arrow keys, swipe, URL hash, responsive, light/dark | All provided by our trusted reader, consistently for every manga |

The owner additionally wants: fullscreen, zoom, remembered reading progress, and vertical
scroll, single-page and double-page modes.

## 2. Architecture

### 2.1 Three formats, one reader

```
            upload (admin, aal2)                      reader (trusted code, ours)
image  ──►  original kept ─► sharp: re-encode, ─►  page = <picture> + text overlays
            byte-for-byte    strip metadata,
            (private)        WebP/AVIF widths
PDF    ──►  original kept ─► page count, checks ─►  page = pdf.js canvas (lazy)
HTML   ──►  original kept ─► import (2.2) ──────►  page = validated SVG/HTML tree → React
```

Every format becomes the same **manga chapter document**: an ordered list of pages, each with a
size, alt text (ne/en), an optional overlay layer (speech bubbles and captions as text with
position, `lang` and style), and its artwork (image variants, a PDF page, or a vector tree).
The reader only ever renders this validated document; it never renders uploaded markup.

### 2.2 Secure HTML manga import

Goal: keep the author's layout, SVG artwork, bubble positions, captions, typography and look,
while **none of the uploaded code runs on our site** and the security boundary stays on the
server.

1. **Upload the original.** The admin picks an `.html` file (≤ 5 MB). The browser computes its
   SHA-256 and uploads it **unchanged** to the private bucket through a short-lived signed
   upload URL issued by a Server Action (aal2 admin, validated name, size and hash). The server
   re-reads the object, verifies the hash and the size, and records it as an original
   (FR-27). It is never public.
2. **Parse without executing.** The admin's browser parses the file with `DOMParser`
   (`text/html`). That creates an **inert document**: scripts do not run, nothing is fetched,
   no event handler fires. CSS is parsed with a constructed `CSSStyleSheet` (`replaceSync`
   ignores `@import`). No parsing library is needed.
3. **Find the pages.** Detection rules, in order: elements with `data-page`; repeated sibling
   containers that each hold one top-level `<svg>`; otherwise each top-level `<svg>`. The import
   report shows the count found (the author confirms it, e.g. 11) and lets the author choose
   the rule if the guess is wrong.
4. **Convert to an allow-listed tree.** Each page becomes JSON: element name, allowed
   attributes, children, text exactly as written (NFC only). Allowed:
   - SVG: `svg g defs symbol use(internal #id only) title desc path rect circle ellipse line
     polyline polygon text tspan textPath linearGradient radialGradient stop clipPath mask
     pattern filter` and a fixed list of `fe*` primitives; geometry, presentation, transform,
     `viewBox`, `preserveAspectRatio`, `id`, `class`.
   - Text overlays: `foreignObject` and positioned `div/p/span/br/strong/em/b/i` holding bubble
     and caption text.
   - Embedded raster images only as `data:` PNG, JPEG or WebP, size-limited.
   - Dropped and listed in the report: `script`, every `on*` attribute, `javascript:` and
     external URLs, external `use`/`image` references, `iframe`, `object`, `embed`, `link`,
     `form`, `a`, `animate`/`set` that target links or URLs, `<meta>`, comments.
   - IDs are prefixed per page so pages never collide; `url(#id)` and `href="#id"` are
     rewritten to match.
5. **Import the CSS safely.** Rules become JSON (selector + declarations), validated against a
   selector grammar and a property allow-list, then **scoped** under the page container:
   - no `@import`, `@font-face` or external `url()` (only `url(#local-id)`);
   - no `position: fixed/sticky` and no huge `z-index`, so artwork can't cover our controls;
   - font families are mapped to the approved, self-hosted fonts (Bangers, Patrick Hand, our
     Devanagari and Latin faces), and anything else falls back and is reported;
   - the author's light and dark rules (`prefers-color-scheme` or a theme class) are mapped to
     the reader's theme switch.
6. **Server validation is the boundary.** A Server Action receives the JSON, not HTML, and
   validates it with strict zod schemas (allow-lists, counts, sizes, nesting depth, path-data
   length). Anything not allowed is rejected, whoever produced the JSON. Then it is stored as
   the chapter's draft (version-checked, like M3/M4), and the action is audited.
7. **Rendering.** Public and admin pages render the tree with `createElement` from the
   allow-list (no `dangerouslySetInnerHTML`, CLAUDE.md rule 5). The scoped CSS is serialised by
   **our** code from the validated rules, escaped, inside the page container.
8. **Fidelity check before publishing.** The import screen shows the import report (pages
   found, everything removed or mapped) and a side-by-side preview of each page:
   - left: the **original** in an admin-only sandboxed frame. It is served by our route from
     the private bucket with `Content-Security-Policy: sandbox allow-scripts; default-src
     'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src
     'self'`. That gives it an opaque origin (no cookies, storage or session) and no network;
   - right: the imported page in our reader.
   The author accepts or goes back. Publishing works per chapter as in M4.

The comic's own JavaScript is replaced, not run: navigation, page selection, keys, swipe, hash
and themes come from our reader. If a future HTML manga needs behaviour that the reader does
not provide, it is reported at import; showing such a work in a sandbox to readers would be a
separate decision.

### 2.3 Reader (shared by the admin preview and the public page)

- Modes: single page, double-page spread (wide screens), vertical scroll; right-to-left option
  per work.
- Navigation: previous/next buttons, page selector, keyboard (arrows, Page Up/Down, Home/End),
  swipe (pointer events), URL hash (`#p-5`), all ours, all keyboard-operable.
- Fullscreen (Fullscreen API on the reader), zoom and pan (buttons, keyboard, pinch); vector
  pages stay sharp.
- Remembered progress: on the device (localStorage, per work and chapter); per account comes
  with reader accounts (Phase 5).
- Light and dark themes, including the author's own theme rules.
- No third-party requests: fonts are self-hosted.

M5 builds this reader with all of the above, used by the admin preview and a minimal public
page. Phase 4 adds the visual design, preloading, performance budgets and SEO.

### 2.4 Structure

Parts → chapters → pages (FR-26). A new `work_parts` table (position, title, slug, optional
cover) and an optional `work_sections.part_id`; chapters become available for `manga` and
`illustrated` works (today only stories and essays). Covers: the work's existing
`cover_media_id`, plus an optional cover per part and per chapter.

## 3. Security considerations

| Risk | Control |
|---|---|
| Script in uploaded HTML or SVG runs on our origin | It never does: the HTML is parsed inertly; only allow-listed, server-validated JSON is rendered, through React elements. The original is opened only in the admin sandbox (opaque origin, no network) |
| Uploaded content reads cookies, the session or APIs | Not rendered as code on our origin. The sandbox has an opaque origin: no cookies, storage or same-origin requests; `connect-src` is `'none'`. Admin pages keep their nonce CSP |
| CSS abuse (overlays over our controls, data exfiltration via `url()`, `@import`) | Property and selector allow-lists, scoping, no external URLs, no fixed positioning, bounded `z-index` |
| SVG tricks (`use` of external files, `foreignObject` with scripts, SMIL changing `href`) | Element and attribute allow-lists; internal references only; `foreignObject` holds only allow-listed text elements |
| Resource exhaustion (huge files, deep nesting, giant path data, decompression bombs) | Size caps (HTML 5 MB, image 50 MB free-plan cap, pixel limit for sharp), node, depth and path-length limits enforced again on the server |
| Spoofed file types | Magic-byte sniffing; extension and MIME allow-lists per bucket; SVG and HTML never stored in the public bucket as SVG or HTML |
| Leaks of unpublished media | Originals and drafts in the private bucket (aal2 admin only); previews use short-lived signed URLs; admin routes no-store and noindex; only processed, published copies go to the public bucket |
| Metadata in photos (location, device) | Served images are re-encoded without metadata; originals keep theirs but stay private |
| Third-party tracking via fonts | Fonts self-hosted at build; public CSP stays `font-src 'self'` |
| Integrity of originals | SHA-256 recorded at upload and verified by the server, in exports and backups |

New security tests: malicious fixtures for every row above (unit tests of the import and
validation), a sandbox test (the original cannot read cookies, storage or the parent and
cannot reach the network), pgTAP for new tables, buckets and policies, and an E2E check that
public manga pages make no third-party requests.

## 4. Storage requirements (Supabase Free: 1 GB files, 50 MB per upload, 5 GB + 5 GB cached egress a month, 500 MB database)

| Content | Estimate | Notes |
|---|---|---|
| HTML manga (Dui Dhukur-like part, 11 pages) | ~0.4 MB original + ~0.5 MB imported draft + ~0.5 MB published ≈ **1.5 MB per part** | 100 parts ≈ 150 MB |
| Image manga, per page | original 1–3 MB + private variants ~1 MB + public variants ~1 MB ≈ **3–5 MB per page** | 1 GB ≈ 200–300 pages: the binding limit. WebP only (no AVIF) saves about a third |
| PDF manga | original + public copy ≈ **2 × file size** | a 20 MB PDF uses 40 MB |
| Database | page metadata small; imported page trees kept in **storage** as content-addressed JSON, so drafts and revisions stay small in the 500 MB database | |
| Egress | vector pages ~50 KB each; image pages ~200–400 KB | 5 GB uncached ≈ 15,000–25,000 image page views a month |

New buckets or bucket changes (migration 10): `media-private` additionally accepts
`text/html` (originals only), `image/svg+xml` (originals only) and `application/json` (page
trees); `media-public` additionally accepts `application/json` (published page trees, never
HTML or SVG). Paths: `originals/<media-id>`, `variants/<media-id>/<width>.<ext>`,
`pages/<sha256>.json`.

**Backups (FR-27).** The nightly database dump does **not** include storage files. Proposed: a
second encrypted workflow that archives `originals/` with a SHA-256 manifest (age-encrypted,
like ADR-023). GitHub artifact storage is limited, so for larger libraries the owner also
keeps a periodic local copy (the export ZIP includes originals). Decision D2.

## 5. Data model (migration 10, applied by the owner)

- `media_kind`: add `html`, `svg`, `page_tree`; `media`: `role` (`original`, `variant`,
  `page_tree`), `original_id` (variants and trees point to their original), `filename`.
- `work_parts` (RLS like `work_sections`); `work_sections.part_id`; `create_section` allowed for
  `manga` and `illustrated`.
- Manga chapter documents use the existing draft and publish functions (version-checked,
  revisions, Trash, audit), with a separate validated "manga document" schema.
- `manga_pages` (live metadata today, limitation L-2) is replaced by the pages list inside the
  chapter document, so pages have draft and published copies like text.
- Publishing a manga chapter promotes its processed media to the public bucket; unpublishing,
  Trash and permanent deletion remove public copies; media shared with another work is never
  deleted.
- pgTAP tests for every new policy and function (positive and negative).

## 6. Dependencies (approval needed, CLAUDE.md rule 11)

| Package | Use | Licence | Notes |
|---|---|---|---|
| `sharp` | Image re-encoding, metadata stripping, variants (server only) | Apache-2.0 | Already in the planned stack; native libvips binaries (~10 MB installed) |
| `pdfjs-dist` | PDF page count and checks on the server; page rendering in the reader (lazy) | Apache-2.0 | Planned for Phase 4 (react-pdf is not needed); scripting disabled |

No HTML or SVG parser or sanitiser package: the browser's inert `DOMParser` does the
parsing, and our zod allow-lists on the server are the boundary. Fonts come through `next/font`
(already available), self-hosted at build (Bangers and Patrick Hand are SIL OFL).

## 7. Implementation order (each step CI-green before the next)

1. **Migration 10 + pgTAP** (kinds, roles, buckets, parts, manga chapters, publish/unpublish
   media promotion). Dry run and runbook; the **owner applies it**.
2. **Upload pipeline**: signed uploads, hash and size verification, magic bytes, originals kept;
   sharp variants; media library page in the admin.
3. **Structure**: parts, manga chapters, covers, keyboard page reordering, alt text.
4. **Reader core**: modes, navigation, keyboard, swipe, hash, fullscreen, zoom, progress, themes;
   admin preview and minimal public page.
5. **HTML manga import**: inert parsing, page detection, conversion, CSS scoping, font mapping,
   server validation, import report, side-by-side sandboxed preview.
6. **Overlays and SVG**: speech bubbles and captions as text for image manga (form-based,
   keyboard-operable placement); standalone SVG illustrations through the same tree validation.
7. **PDF manga** with pdf.js in the reader; download permission per work.
8. **Publishing, Trash and export**: media promotion and removal, export ZIP with originals
   (byte-identical, SHA-256 verified), storage-backup workflow (per D2).
9. **Tests and docs**: unit and security fixtures, pgTAP, E2E in GitHub Actions (uploads,
   import fidelity with the placeholder HTML manga, reader keyboard and touch, sandbox
   isolation, no third-party requests, export byte-equality), live-check runbook, report.

## 8. Decisions for the owner

- **D1.** Approve `sharp` and `pdfjs-dist` (section 6).
- **D2.** Originals backup: encrypted workflow for `originals/` plus a periodic local copy
  (recommended), or local copy only.
- **D3.** Build the full reader core in M5 (recommended; it is needed to verify every format),
  leaving visual design, preloading and performance to Phase 4.
- **D4.** The sandboxed original view stays admin-only (recommended); readers see only the
  imported version.
- **D5.** Compatibility check of the real *Dui Dhukur* file: the import screen can run as a
  **dry run in the browser** (parse and report only, nothing uploaded or stored). Recommended:
  the owner runs that dry run on the dev site and shares only the report (page count, items
  removed or mapped), so no real literature enters storage before backups are verified.
- **D6.** Approved fonts for imported manga: Bangers and Patrick Hand now; further fonts on
  request (each self-hosted, licence recorded).

## 9. Owner decisions and additional requirements (2026-12-03)

- **D1** `sharp` and `pdfjs-dist` approved, subject to the usual licence, maintenance, security
  and bundle-size checks (recorded when each is added).
- **D2** Encrypted automated backups of the database **and** original media, plus periodic local
  copies, with integrity verification (SHA-256 manifest checked on backup and on restore) and a
  **tested restore**. Destination chosen after the costs and free-plan limits are explained.
- **D3** The full functional reader core is built in M5; artistic refinement and final
  performance work are Phase 4 and Phase 7.
- **D4** The original HTML view is administrator-only and strictly isolated; readers see only
  the validated import.
- **D5** Browser-only dry run of *Dui Dhukur*: nothing uploaded, stored or transmitted; only
  the import report is shared.
- **D6** Bangers and Patrick Hand self-hosted; further approved fonts later, including
  Devanagari fonts.

Additional requirements, all part of M5's acceptance:

1. The importer is **general**, not built around one comic: different artistic styles, page
   sizes and aspect ratios, colours and panel layouts. Tests use several synthetic placeholder
   manga with different structures (page containers, bare SVG pages, `data-page`, varied
   viewBoxes, HTML-positioned and SVG-text bubbles, light/dark rules).
2. Original text, SVG artwork, bubble positions, captions and responsive layouts are preserved
   as faithfully as possible; fidelity is measured (text identical, element counts, visual
   comparison against the sandboxed original).
3. **Clear import warnings** for unsupported or removed content; a chapter with unresolved
   warnings cannot be published silently: the author must review them.
4. **Publishing requires the author's explicit confirmation of the imported appearance** (per
   import, recorded with the version), on top of the M4 preview.
5. Originals stay byte-for-byte unchanged for backup and export (SHA-256 checked).
6. **Bulk page upload** (several images at once, ordered by file name, then adjustable) and
   keyboard-accessible page reordering.
7. The dashboard shows **actual storage use** (per bucket and in total, against the free-plan
   limit) and each file's size.
8. Enforced limits: upload size, SVG complexity (nodes, depth, path length), image dimensions
   and pixel count, PDF page count and size.
9. Malicious HTML, CSS, SVG and PDF files cannot reach authentication, cookies, APIs or private
   content (security fixtures for each).
10. **Backup restoration is verified before valuable original literature is stored.**

## 10. Owner decisions at the start of M5 (2026-12-04)

- **Start approved**, one checkpoint at a time, automation-first testing, no scope expansion.
- **Migration 10:** preparation of the SQL and its pgTAP tests approved after the design review
  (`phase-3-m5-migration-10-design.md`); applying it to the hosted project needs separate
  approval, and only the owner applies it.
- **OI-30 in migration 10:** audit chapter, collection-item and manga-page moves (identifiers,
  previous and new positions, actor, time; no literary content), transactional, no event for
  failed or no-op moves; tests for success, refusal, permissions and rollback.
- **Skills:** Code Review and UI UX Pro Max evaluated before implementation
  (`docs/status/2026-12-04-skills-and-ci-evaluation.md`); neither installed without approval.
  Frontend Design deferred to Phase 4, the custom literary design skill to Phase 7.
- **CI:** the E2E job limit raised from 30 to 45 minutes; Playwright caching evaluated before
  any further workflow change; heavy tests stay on GitHub Actions.
- **Dependencies:** `sharp` and `pdfjs-dist` approved in principle only; before installing
  either, report exact version, licence, maintenance, advisories, footprint and CI/deployment
  impact, and get installation approval.
- **Media safety:** fabricated placeholder media and manga only; no valuable originals; the
  *Dui Dhukur* check stays a browser-only dry run until the backup restoration checks and
  option B succeed; original-media restoration must be explicitly proven before valuable
  uploads are allowed.


## 11. Owner decisions at the migration 10 checkpoint (2026-12-04)

- **Approved:**
  - `save_manga_draft` and `work_revisions.manga_doc`;
  - the media ownership model (shared images, or work-owned media), on condition that referenced media stays protected from accidental deletion;
  - the internal transactional move helpers;
  - the OI-32 test timing fix.
- **Applying 10a/10b is withheld** until the security review is complete. Review, media access architecture and proposed amendments: `docs/security/m5-migration-10-review.md`.
- **Unpublished media must never stay permanently accessible.** The media access architecture is chosen under that rule (review section 3).
- **Manga revision restoration is part of M5 and its acceptance**, using the criteria in review section 5:
  - restore goes to the private draft only;
  - the published edition is unchanged;
  - a version conflict returns `conflict` and writes nothing;
  - `before_restore` keeps the current pages;
  - the confirmation is withdrawn;
  - media references are re-checked, and a bad revision is refused whole;
  - text saves and restores are refused for manga chapters;
  - aal2 admin only.
