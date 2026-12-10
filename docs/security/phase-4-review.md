# Phase 4 (reading experiences): security review

Reviewed 2026-12-10 by Claude. Scope: everything Phase 4 added, R1 to R6. It builds on
`phase-3-review.md`, and on `migration-12-review.md` for the one new migration.

## 1. Summary

No open security finding. During Phase 4, verification found and fixed one caching defect
(3.1). Migration 12 is written, reviewed and CI-tested; it is **not applied**, and applying it
needs the owner's authorisation. The release gates are unchanged (section 6).

## 2. What changed, and how it was checked

| Area | Change | Risk considered | Result and evidence |
|---|---|---|---|
| R1 status codes | The proxy checks with the publishable key whether a reading address exists publicly, and answers 404 when it does not | Leaking unpublished existence; failing open | Uses only RLS-visible data. An unknown, draft, scheduled or trashed work gives the same 404. When the lookup is unavailable it fails open to the page, whose own reads show nothing unpublished. E2E `expectNotPublic` |
| R2/R3 public pages | Catalogue, listings, collection neighbours, resume, side-notes | Drafts or trashed works in listings and neighbours | Public client under RLS. Cache tags are invalidated on publish, unpublish and Trash. E2E: the Trash test removes a work from home, listings and neighbours |
| R3 resume | `localStorage` keeps the chapter slug and scroll position | Script or URL injection from stored values | `parseResumePoint` validates the slug against the slug pattern and clamps the scroll value. It only ever builds a same-site path. Unit tests |
| R4 covers and PDFs | `work_served_media` (migration 12); cover figure; PDF in the reader | Originals, paths, drafts | See `migration-12-review.md`. pgTAP 100 and E2E: originals are never named in the page |
| R4 downloads (FR-11) | `?download=<work>` on `/media/<id>`; per-work setting | Downloads when off; downloads of other files | zod-validated UUID. Attachment only when that public work's served PDF is this file and downloads are on; 404 otherwise. Audited setter, aal2 admin only. E2E "PDF downloads (FR-11)" |
| R5 metadata | JSON-LD inline script; canonical and hreflang; sitemap; robots; static OG image | Script injection through titles; listing unpublished works | `serializeJsonLd` escapes `<`, `>`, `&`, U+2028 and U+2029; a unit test cannot close the element. It holds only objects built by our own code from published fields. The sitemap reads the public catalogue only. robots and `noindex` stay on during the preview (OI-13) |
| R6 performance | Client islands take strings as props; the error boundary reads its texts from the provider | Leaking messages or data into the client | Only the `Error` messages reach the client provider; the other islands get plain strings |

## 3. Findings

### 3.1 Fixed: a 404 for an unpublished address could be served without `Cache-Control`

- **Found by** Admin auth 48451426800. The trace showed `x-nextjs-cache: HIT`, the not-found
  page served from the prerender cache, and no `Cache-Control` header.
- **Risk.** A 404 without `Cache-Control` may be cached heuristically by a shared cache. Once
  published, a work could then stay hidden behind a stale 404. Content was never exposed.
- **Fix** (9cea5ac). The proxy sets
  `private, no-cache, no-store, max-age=0, must-revalidate` and `X-Robots-Tag: noindex` on its
  own 404 rewrite, instead of depending on how the page is rendered.
- **Evidence.** The existing E2E assertion in `expectNotPublic`.

### 3.2 Reviewed, no change

- **`dangerouslySetInnerHTML`** is used in exactly two places, both fixed code, never content
  (rule 5):
  - `ThemeScript` (a constant script);
  - `JsonLd` (escaped JSON).
- **Service-role key:** not referenced by any module reachable from reader routes. Only
  `env.ts` names it.
- **`getSession()` on the server:** three Phase 3 uses (manga page trees, orphan report, admin
  media session). Each only forwards the access token to Storage, which verifies it itself.
  Each sits behind verified checks (`requireAdmin` or RLS), and nothing trusts the session's
  contents. Unchanged since `phase-3-review.md`.
- **Public CSP:** unchanged. `script-src 'self' 'unsafe-inline'` is needed by the static
  (prerendered) shell, which cannot carry a per-request nonce, as documented in Phase 1. The
  JSON-LD block is a data block (`application/ld+json`) and does not execute.
- **No new dependency, external service or account.** The sharing image is a static file
  made once with the already-installed `sharp`.

## 4. Privacy

- **No new storage of personal data.** Resume positions stay in the reader's own browser
  (`localStorage`) and are never sent to the server.
- **Performance measurement** is lab-only, in tests. No analytics was added (that is Phase 6).

## 5. Accessibility and security interplay

- **The no-JavaScript menu** is native `<details>`. It needs no script and no inline handler.
- **The PDF viewer** renders from bytes the media route has already authorised, so no
  third-party viewer or URL is involved.

## 6. Release gates (unchanged)

- **Option B:** a full hosted database and media restoration rehearsal is mandatory before
  launch and before uploading valuable original literary files. Checksums and the CI restore
  test are not proof of hosted restoration.
- **Migration 12:** to be applied by the owner after explicit authorisation
  (`docs/runbooks/apply-migration-12.md`). Until then the hosted dev project shows no covers
  or PDFs, and fails closed.
- **No deployment** without the owner's approval. The site stays `noindex` until launch
  (OI-13).
