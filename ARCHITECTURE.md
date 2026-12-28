# Architecture

> Status: **Approved** (plan and stack approved by the owner 2026-12-02); reconciled with the
> implementation 2026-12-13 (Phase 0–6 audit, `docs/status/2026-12-13-phase-0-6-completion-audit.md`).
> Versions were verified on 2026-12-02; the installed versions are pinned in `package.json`.

## 1. System overview

```
 Browser (reader / admin)
   │  HTTPS
   ▼
 Vercel (Next.js 16 App Router, Node.js 26 runtime)
   ├─ proxy.ts ............ i18n routing · Supabase session refresh · optimistic /admin gate · security headers
   ├─ Server Components ... public reading pages (cached; invalidated by tag on publish)
   ├─ Server Actions ...... admin mutations, comments, reactions, autosave (zod-validated)
   ├─ Route Handlers ...... analytics intake (/v), media (publication-aware), account export, sitemap, robots
   └─ Client islands ...... editor (lazy), PDF viewer (lazy), manga reader, theme toggle, reactions
   │
   ▼
 Supabase (one project per environment)
   ├─ Postgres 17 ......... schema + RLS (the security boundary) + SQL functions
   ├─ Auth ................ email/password, email verification, recovery, TOTP MFA for admin
   └─ Storage ............. `media-private` (drafts, originals) · `media-public` (published variants)
```

**Guiding principle:** the database is the security boundary. Every rule that matters (who can see drafts, who can write works, who can comment) is enforced by RLS, so a bug in the Next.js layer cannot leak unpublished work.

## 2. Confirmed technology stack

| Layer | Choice | Version (2026-12-02) | Licence | Notes |
|---|---|---|---|---|
| Runtime | Node.js | **26.x LTS** ("Lithium", Active LTS since 2026-10-28, EOL 2029-04-30) | MIT | Local machine has 26.14.0. It is also Vercel's default. Pin via `.nvmrc` + `engines`. |
| Framework | Next.js App Router | **16.4.x** (stable; 16.5 is still RC) | MIT | `engines.node >=20.9`. Uses `proxy.ts` (the replacement for `middleware.ts`). |
| UI | React / React DOM | 19.x (as pinned by `create-next-app`) | MIT | |
| Language | TypeScript | **6.0.x** | Apache-2.0 | TS 7.0 (native compiler) is out, but Next 16.4 itself builds with 6.0.2. Adopt 7 once Next's TS plugin officially supports it (ADR-012). |
| Styling | Tailwind CSS | 4.3.x | MIT | CSS-first `@theme` tokens; no component kit. |
| Backend | Supabase (Postgres 17.12, Auth, Storage) | `@supabase/supabase-js` 2.120.0, `@supabase/ssr` 0.12.7, CLI `supabase@3.5.0` via npx | MIT | Clients added in Phase 2; `server-only` 0.0.1 (MIT, 0 deps) marks server modules. CLI is pinned and not a dependency. |
| Editor | TipTap (open-source packages only) | **3.35.1**, pinned exactly: `@tiptap/core`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/extensions` | MIT | Added in Phase 3 M2 after checks (2026-12-03): all MIT, released 2026-11-27 (actively maintained, weekly releases), React 19 peer support, `npm audit` 0 vulnerabilities. `@tiptap/pm` brings the MIT ProseMirror packages; `@tiptap/extensions` has no runtime deps. No StarterKit (we define every node ourselves). Size: one admin-only chunk of ≈ 342 KB raw / **≈ 104 KB gzip**, loaded with `next/dynamic` (`ssr: false`) and referenced by no public route. No TipTap Pro/Cloud (paid). |
| PDF | pdfjs-dist (server, M5, and the reader, Phase 4) | **6.5.438**, pinned exactly; react-pdf not used (ADR-014) | Apache-2.0 / MIT | Installed in Phase 3 M5 checkpoint 2 (owner-approved 2026-12-04) for server-side structural validation and page counts only: no advisory applies (the last, GHSA-hq66-cqwq-w95j, was fixed in 6.2.108); 0 runtime dependencies; optional `@napi-rs/canvas` 1.2.1 (MIT, ≈ 36 MB native drawing polyfill) is installed by npm but not needed to parse and is excluded from the deployment trace. Runs only in an isolated worker thread (`src/lib/media/pdf/`), never in a browser bundle (ESLint fence and build check). react-pdf (reader viewer) waits for Phase 4. |
| i18n | next-intl | latest 4.x | MIT | Actively maintained; supports composition inside `proxy.ts`. |
| Validation | zod | 4.6.7 | MIT | Shared schemas for forms, actions, env and content documents. Already a transitive dependency (eslint-plugin-react-hooks). |
| Images | sharp (server) + `next/image` with a custom loader | **0.35.6**, pinned exactly (already in the tree through Next.js) | Apache-2.0; bundled libvips binaries (`@img/sharp-libvips-*` 1.3.5) LGPL-3.0-or-later, used unmodified, server only | Direct dependency since Phase 3 M5 checkpoint 2 (owner-approved 2026-12-04): newer than every advisory fix (last: GHSA-wq5f-xc86-pv6w, librsvg, fixed in 0.35.5); 3 runtime dependencies (`semver`, `@img/colour`, `detect-libc`), no advisories; Node ≥ 20.9. Variants are generated at upload time (no paid image transformations). Server-only (ESLint fence, build check). |
| Unit/integration tests | Vitest | 5.1.x | MIT | |
| E2E / a11y | Playwright + @axe-core/playwright | 1.65.x | Apache-2.0 / MPL-2.0 | |
| DB tests | pgTAP (available on Supabase) via Supabase CLI | — | PostgreSQL | Runs in **GitHub Actions**: the CI runner starts a throwaway local Supabase stack (ADR-016). |
| Tooling | ESLint 9 flat config + eslint-config-next, Prettier | — | MIT | `next lint` was removed in v16, so ESLint runs directly. |
| Package manager | npm 11 (bundled) | — | — | Avoids installing extra tools; lockfile committed. |
| Hosting | Vercel (Hobby during development) | — | — | Not deployed until approved. |

Rejected or deferred: Prisma/Drizzle (supabase-js plus generated types is sufficient, and RLS needs requests made as the user); next-themes (a ~20-line inline script does the job); DOMPurify/sanitize-html (not needed on the render path because content is rendered from a validated JSON schema, never as raw HTML; see ADR-005); Upstash (an extra account; Postgres-backed rate limiting is enough for this traffic).

## 3. Application structure (planned)

```
src/
  app/
    [locale]/                     # 'en' | 'ne' — public site
      (reading)/                  # home, poetry, stories, writings, manga, collections, series, works/[slug]
      (account)/                  # login, signup, reset, profile
    admin/                        # NOT localised; noindex; requires admin + aal2
    api/                          # beacon, upload finalize, rss
    sitemap.ts  robots.ts
  features/                       # vertical slices; each has components/, actions.ts, queries.ts, schema.ts
    works/  collections/  editor/  reader-poem/  reader-story/  reader-manga/  pdf/
    comments/  reactions/  analytics/  auth/  media/  i18n/  theme/
  lib/
    supabase/ (server.ts, browser.ts, admin.ts[server-only])
    content/  (document schema, renderer, reading-time, normalise)
    security/ (headers, rate-limit, upload-sniff)
  styles/ (tokens.css, typography.css)
  messages/ (en.json, ne.json)
supabase/
  migrations/  seed.sql (placeholder text only)  tests/ (pgTAP)
e2e/  (Playwright)
docs/ (plans, runbooks, security reviews, status; ADRs live in section 6 below, not in docs/adr/)
```

Server-only modules import `server-only` so they fail the build if bundled for the client.

## 4. Key flows

### 4.1 Reading (public, cached)
1. `proxy.ts` resolves the locale and refreshes the session cookie if present (no DB query).
2. The page Server Component fetches the **published snapshot** with the anon key (RLS allows `status='published'` only), caches it with a tag `work:{id}` and renders the content JSON to React.
3. Per-user state (my reactions, comment form) is in client islands or a Suspense-streamed dynamic hole, so the article shell stays cacheable for LCP.
4. A `navigator.sendBeacon` view event goes to `/api/v` (see §4.5).

### 4.2 Authoring with autosave
1. The editor loads `works.draft_doc` (admin only via RLS).
2. Changes are debounced (2 s), then sent through a server action `saveDraft(workId, doc, baseVersion)`. It validates the doc against the content schema, checks optimistic concurrency (`draft_version`) and writes. A revision row is written at most every 5 minutes or on demand.
3. A local IndexedDB backup of unsaved changes survives tab crashes; status shows "Saved · Saving… · Offline — will retry".
4. **Publish** copies `draft_doc` into `published_doc`, computes reading time, word count and search vectors, promotes referenced media to the public bucket, sets `published_at`, writes an audit row, and calls `revalidateTag`/`updateTag` for the work, its collections and the home page.
5. Editing a published work only changes the draft; the live version changes on republish.

### 4.3 Media upload
1. Admin requests an upload: a server action checks admin+aal2 and returns a **signed upload URL** into `media-private/incoming/…`. This avoids Vercel's ~4.5 MB function body limit.
2. The browser uploads directly to Storage.
3. `finalizeUpload` (server) downloads the object, **sniffs magic bytes**, enforces size/dimension/page limits, re-encodes images with sharp (stripping EXIF/GPS) into AVIF/WebP at 480/960/1600/2400 widths, and writes variants under `media-private/works/{id}/…`. It records a `media` row and deletes the incoming original.
4. On publish, the variants referenced by the work are copied to `media-public/works/{id}/…`. On unpublish they are removed from the public bucket.

### 4.4 Auth
- `@supabase/ssr` cookie sessions; server client built with `cookies().getAll/setAll`.
- Authorisation on the server uses `supabase.auth.getClaims()`, which verifies the JWT signature with the project's asymmetric signing keys. Sensitive admin actions use `getUser()`, which also confirms the session hasn't been revoked. `getSession()` is never trusted on the server.
- The admin role lives in `public.user_roles`. A **Custom Access Token Hook** copies it into the JWT (`user_role`) for cheap optimistic checks in `proxy.ts`. RLS checks the **table** through `public.is_admin()` (security definer, `search_path=''`), so revoking the role takes effect immediately.
- Admin writes additionally require `(auth.jwt()->>'aal') = 'aal2'` (TOTP MFA).
- Public signup creates readers only. Comments, edits, reactions and key attempts are limited in the database (ADR-011 revised), a honeypot and email verification apply, and Supabase Auth's built-in rate limits apply. Turnstile is approved in principle; its activation is a pre-launch decision (`docs/security/turnstile-review.md`).

### 4.5 Analytics (privacy-first, first-party): as built in Phase 6 (ADR-031)
- A small inline beacon sends one `view` after load and one `read` when the end of the text first comes into view (an **estimated read**). Nothing is sent without JavaScript, on `/admin`, during prefetch, or with DNT or GPC set.
- `/v` validates the body (page kind, ids, interface language, referrer host), ignores bots, prefetch, DNT/GPC, other origins and the administrator, and computes an **HMAC-SHA-256 pre-hash** of address and user agent with a server-only key. The database never receives an address or user agent.
- `public.record_visit` combines the pre-hash with a **daily random salt** kept only in the database (Kathmandu days, deleted after 2 days, excluded from backups) and writes aggregates only: views, visitor-days, estimated reads and referrer hosts per day. Protected works count landing views, and reads only for a reader with a current grant.
- Aggregates are kept 25 months. The dashboard labels every figure as an estimate and never calls visitor-days unique visitors.

## 5. Rendering & caching strategy

| Page | Strategy |
|---|---|
| Home, listings, work pages, collections, series | Data cached with tag-based invalidation on publish/unpublish/edit (ADR-028). **Work pages render per request** and are sent `private, no-cache, no-store` to every visitor (since Phase 3 M4); page-level CDN caching is OI-42 (Phase 8) and may never weaken protected-work access, revocation or reader privacy |
| Protected-work reading pages (`/account/read/...`) | Dynamic, private, never stored (ADR-029) |
| Search | Dynamic, `no-store`, `noindex` (ADR-030) |
| Comments list and reaction counts (public works) | Cached per work (`cacheLife("hours")`, tag `engagement:{workId}`), expired on every comment, edit, moderation action and reaction; the reader's own reactions and comment state are client-side |
| Comments and reactions of protected works | Read per request with the reader's session (RLS), never cached (ADR-029) |
| Account pages, /admin | Dynamic, `noindex`, `Cache-Control: private, no-store` |

Next 16's Cache Components (`'use cache'`, `cacheTag`) is the mechanism in use (verified in Phase 1).

## 6. Architecture Decision Records (summary)

ADRs are kept in this table (reconciled 2026-12-12: no separate `docs/adr/` folder was created;
longer designs are in `docs/plans/` and each ADR row points to them).

| ADR | Decision | Rationale | Status |
|---|---|---|---|
| 001 | Next.js 16.4 App Router on Node 26 LTS, deployed to Vercel | Stable, supported, matches proposal; Node 26 is current Active LTS and Vercel default | Accepted and implemented (Next.js 16.4, Node 26). Hosting platform confirmed at deployment (Phase 8) |
| 002 | Supabase is the system of record; RLS is the authorisation boundary | Defence in depth: app bugs cannot leak drafts | Accepted and implemented (every table has RLS; pgTAP in CI) |
| 003 | Single-admin model via `user_roles` + `is_admin()`; JWT claim only for optimistic routing | Immediate revocation; avoids stale-JWT trust | Accepted and implemented (Phase 2, Phase 3 M1) |
| 004 | Store content as **validated TipTap/ProseMirror JSON**; separate draft and published copies (refined by ADR-020) | Lossless verse formatting; safe rendering; edit-without-unpublish | Accepted |
| 005 | Render content JSON → React elements on the server with an allow-listed node/mark map; never `dangerouslySetInnerHTML` for content | Eliminates stored-XSS class without a sanitiser dependency | Accepted and implemented (`src/lib/content/doc/render.tsx`) |
| 006 | Custom `verse` node (lines and stanzas) with `white-space: pre-wrap` in addition to TipTap's paragraph | Exact preservation of line breaks/indentation in poems | Accepted; refined by ADR-025 (verse is one text block per passage) |
| 007 | Interface i18n with next-intl, `/en` and `/ne` prefixes; content language is a per-work attribute, translations linked by `translation_group` | A work is authored in one language; UI chrome is translated | Accepted. Interface i18n implemented. **Translation links between works (`translation_group`) not yet implemented: FR-19 reopened (audit 2026-12-13)** |
| 008 | Two storage buckets (private drafts / public published); media is promoted on publish | Satisfies "private draft media" while keeping public images CDN-cacheable | **Superseded** (owner decision A1, M5, 2026-12-04): all media in private storage; readers get derived files of published, readable works through the publication-aware media route (SR-04); nothing is promoted to a public bucket (`media-public` made private and unwritable, migration 11) |
| 009 | Image variants generated with sharp at upload time; `next/image` custom loader | Avoids Supabase paid image transforms and Vercel image-optimisation quotas; strips metadata | Accepted in part: sharp variants at upload (M5). `next/image` is not used; images are served by the media route |
| 010 | First-party, cookieless, aggregate-only analytics | Privacy requirement; no third-party scripts | **Superseded by ADR-031** (Phase 6 as built) |
| 011 | Postgres-backed rate limiting plus Turnstile | No extra paid services; sufficient for expected scale | **Revised:** migration 13 replaced counting recent rows with the attempt limiter `private.take_rate` and its own `private.rate_events` table (OI-21; also used for access keys, migration 14). Turnstile: deferred to a pre-launch decision (owner, 2026-12-12) |
| 012 | TypeScript 6.0 now; re-evaluate 7.x after Next officially supports it | Toolchain stability | Accepted (TypeScript 6.0; TypeScript 7 blocked, OI-19) |
| 013 | CSP: nonce-based strict CSP on `/admin` and auth pages (dynamic anyway); static CSP without nonces on cached public pages | Nonces force dynamic rendering, which would hurt LCP on reading pages; public pages render no untrusted HTML | Accepted; admin part implemented in Phase 3 M1 (see ADR-024) |
| 014 | PDF viewer: **`pdfjs-dist` used directly** (react-pdf was never installed; reconciled 2026-12-12), loaded on demand, worker self-hosted; `disableFontFace`, no system fonts, XFA off, `stopAtErrors` | pdf.js 6 has removed the `isEvalSupported` option together with the eval-based glyph compilation it guarded (glyphs are drawn through `Path2D`), so the original `isEvalSupported:false` requirement no longer applies | Implemented (Phase 4 R4) |
| 015 | No reuse of code from unlicensed repositories; reference-only study | Licence compliance | Accepted |
| 016 | No local Docker. DB, integration and full E2E tests run in GitHub Actions against an ephemeral `supabase start` stack; locally we run typecheck, lint, unit/component tests and E2E for flows that need no database writes | Owner decision (2026-12-02): no Docker on the dev machine; keeps the second free Supabase slot for production | Accepted |
| 017 | Default interface locale is **Nepali** (`ne`); `en` is the secondary locale; both URLs are prefixed (`/ne`, `/en`), and `/` redirects to `/ne` unless a locale cookie exists | Owner decision (2026-12-02) | Accepted |
| 018 | **Comments are post-moderated** (revised 2026-12-10; originally every comment was held for approval, 2026-12-02). A comment by an email-verified reader is public once it passes checks the **database** enforces (author and status forced by trigger, length and text rules, rate limits, link and duplicate limits, comments enabled on a public work), so a direct API request cannot skip them; the honeypot and Turnstile add friction on the web form. Readers edit only the text of their own public comments; hidden, spam and legacy held comments are not editable by readers and become public only through an audited administrator restore | Owner decision (2026-12-10) supersedes pre-moderation and approved-comment immutability | Accepted |
| 019 | Reactions: `loved`, `heartbreaking`, `thought_provoking`, `beautiful`, `emotional` (provisional Nepali labels: मन पर्‍यो · मन दुख्यो · सोच्न बाध्य बनायो · सुन्दर · भावुक बनायो); PDF download is a per-publication flag; reading never requires an account; site name stays a config placeholder. **Revised 2026-12-27 (owner):** one reaction per reader and work, kept by the database (migration 19); who reacted is visible to signed-in readers with access, for reactions given after the notice only (migration 20). Both migrations wait for the owner | Owner decisions (2026-12-02, 2026-12-27) | Accepted |
| 020 | Draft content lives in **separate admin-only tables** (`work_drafts`, `work_section_drafts`); `works`/`work_sections` hold only the published snapshot | Postgres column privileges are per role, and the admin shares the `authenticated` role with readers, so draft *columns* could not be hidden from readers while visible to the admin. Separate tables make "drafts are private" a plain RLS rule with no view tricks | Accepted (Phase 2) |
| 021 | Policy helpers in a non-exposed `private` schema; explicit revoke-then-grant privileges (column-level for comments/profiles/reactions); one permissive policy per role and command; admin = `private.is_admin_aal2()` | Definer helpers can't be called as RPCs; privileges are deterministic regardless of project defaults; avoids the multiple-permissive-policies lint | Accepted (Phase 2) |
| 022 | Environment validated with zod: `next build`/`next start` fail on missing or invalid Supabase settings; `next dev`/`typegen` only warn; secret or service-role keys in `NEXT_PUBLIC_*` are always rejected | Fails fast in production without blocking the preview or CI type checks; stops the most damaging misconfiguration (ST-15) | Accepted (Phase 2) |
| 023 | Backups: nightly `supabase db dump` (roles, schema, data) in GitHub Actions, encrypted with the owner's `age` public key, 30-day artifacts (media with originals weekly, 15-day artifacts, added in Phase 3 M5); restore drill before launch | Free plan has no downloadable backups; no new paid service or account; plaintext never leaves the runner | Accepted (Phase 2), inactive until the owner adds 2 secrets |
| 024 | Admin authentication (Phase 3 M1): `/admin` is a separate English root layout rendered entirely at request time (`instant = false` + `connection()`; a prerendered shell cannot carry a nonce). The proxy refreshes the session, applies an optimistic gate from verified claims (sign-in → TOTP → admin) and sets a per-request nonce CSP, `no-store` and `noindex`. Pages and actions call `checkAdminSession()`: claims at aal2 **and** the `user_roles` row, which RLS shows only to an aal2 admin. TOTP enrolment only while no verified factor exists; replacement via the dashboard. All Auth calls run in Server Actions with the publishable key and the user's cookies; no service-role key | Keeps RLS as the boundary while giving clear routing; revocation applies on the next request; a stolen password can't add a second factor once one exists; the strict CSP closes OI-06 for the admin area | Accepted (Phase 3 M1) |
| 025 | Literary document model (refines ADR-004/006): one allow-list in `src/lib/content/doc/model.ts` (zod, strict objects) shared by the editor and every Server Action. Blocks: `paragraph`, `heading` (levels 2–3), `verse`, `epigraph` (paragraphs/verse; attribution is its last line), `dedication`, `pullQuote`, `sectionBreak`; inline: `text`, `hardBreak`, `footnote` (atom with plain-text note); marks: `bold`, `italic`, `link` (http, https, mailto or a site path; rendered `rel="noopener noreferrer nofollow"`). **Verse is one text block per passage** (`content: text*`, `whitespace: pre`, `code: true`): line feeds are lines, blank lines are stanzas, leading spaces and tabs are kept, Enter inserts a line feed, paste inserts the clipboard's plain text unchanged, bold/italic only. Input and paste rules are off (no smart quotes or auto-formatting anywhere). The only change ever made to text is NFC. Anything outside the allow-list (unknown nodes, marks or keys, unsafe links, control characters, oversize) is **rejected, never cleaned**. Figures/images arrive with media in M5 | Exact verse fidelity with the simplest possible model (stanzas are just text, so nothing can reflow or split them); one validator for editor, save and later render; rejection makes tampering visible instead of silently altering literature | Accepted (Phase 3 M2) |
| 026 | Drafts, autosave and recovery (Phase 3 M3). **Server:** `save_work_draft` / `restore_work_revision` (SECURITY INVOKER, aal2 admin) do the version check and the revision writes in one transaction; a stale version returns `conflict` and writes nothing; any replacement (restore, overwrite after a conflict, taking the saved version) first keeps the other text as a revision. **Client:** `AutosaveController` (1 s after typing stops, at most 5 s while typing, one save at a time, states Saving / Saved / Offline / Conflict / Save failed, retries with back-off; a conflict stops autosave until the author chooses). **Local recovery:** unsaved text is written to IndexedDB ≤ 0.3 s after each change, encrypted with AES-256-GCM (fresh IV; additional data = owner + work) under a key held in `editor_recovery_keys` and never stored in the browser; deleted after the server confirms the same text, on sign-out (after a warning naming the unsaved works; the server key is deleted too) and when another account opens the admin area. A found copy pauses editing until the author restores or discards it; restoring saves it against the version it was based on, so a newer saved draft triggers the conflict choice instead of being overwritten. Sign-out buttons outside the aal2 admin pages never touch local copies, so another account can't destroy them | Atomic, server-enforced concurrency; no silent overwrite or loss; a copy on disk is useless without the admin's aal2 session; works offline after the page has loaded. Limits: one local copy per work per browser (two tabs editing the same work share it; the server-side conflict handling still keeps both texts); copies aren't usable offline after a reload (the key comes with the page) | Accepted (Phase 3 M3) |
| 027 | Publishing workflow (Phase 3 M4, migration 9). **Publishing** names the draft version the author previewed (`publish_work(id, version)`, `publish_section(id, version)`); a newer draft is refused with `PT409`, so what goes public is exactly what was seen; blank text can't be published; the unchecked one-argument functions are removed. **Chapters** (stories and essays only) have the M3 draft/autosave/conflict/revision rules (`save_section_draft`, `restore_section_revision`); a chapter is public only when it is published, not in Trash, and its work is public. **Trash**: `trash_work`/`trash_section` hide and unpublish (the snapshot is kept; restoring never republishes); permanent deletion (`purge_work`/`purge_section`) works only from Trash and only with the item's web address repeated, and RLS limits even the admin's direct deletes to Trash (collections: only when unpublished). Deleting a work removes only what belongs to it (drafts, chapters, history, comments, reactions, collection entries), never media, other works, translations or collections. **Ordering**: move up/down swaps with the nearest neighbour under row locks (deferrable unique positions), so concurrent moves can't break the order. `create_work` makes the work and its draft in one transaction. Chapters and collections are audited | Every publication, reordering and deletion is one transaction; the server, not the UI, enforces the rules | Accepted (Phase 3 M4; owner approval of the plan 2026-12-03, migration awaiting the owner's apply) |
| 028 | Public reading pages and export (Phase 3 M4). **Reads:** public pages read only through a cookie-less `anon` Supabase client inside `'use cache'` functions (`src/features/reading/queries.ts`), so RLS alone decides what exists and no per-user data can enter a shared cache; a missing or unpublished address shows the not-found page, `noindex` and `no-store`, with no content; because Cache Components sends the prerendered layout shell first, that page is streamed with status **200, not 404** (Next.js 16 documents this; a real 404 for addresses unknown at build time needs a lookup in the proxy, accepted temporarily by the owner 2026-12-03, to be resolved in Phase 4 before public deployment: OI-26). **Cache:** cached reads tag themselves (`work:<id>`, `work-slug:<slug>`, `collection:<id>`, `collection-slug:<slug>`; a collection page also carries the tag of every work it lists); each publishing action expires exactly the affected tags with `updateTag`, plus the tags of every collection that lists a changed work (`src/lib/cache-tags.ts`). Admin previews render the draft with the same allow-listed renderer, in the no-store, noindex admin area. **Export:** a small built-in ZIP writer (`src/lib/zip`, stored entries, CRC-32, UTF-8 names) instead of a new dependency; the archive holds each document exactly as stored (JSON) plus a readable text copy with verse unchanged | One security boundary (RLS) for public reads; the cache cannot leak drafts; only changed pages are rebuilt; no dependency for ~150 lines of well-specified format, checked by `unzip` and Python's `zipfile` in tests | Accepted |
| 029 | Protected works (Phase 5 C7, migration 14; owner, 2026-12-12). Two levels: `public` and `protected`. **Row-level protection (option R; supersedes the column-level design):** a protected work's `works` row, and every row that depends on it (sections, media other than the catalogue cover, comments, reactions, totals, commenter profiles, search), is readable only when `private.can_read_work()` is true: listed and (public, or the aal2 administrator, or a confirmed-email reader whose grant matches the key's current version). The public catalogue reads every listed work through `public.catalogue_works()` (invoker wrapper over a definer function; the only new `anon` function), which returns an explicit allow-list: title, subtitle, owner-written excerpt, form, language, date, featured rank, level, and opening lines and chapter count **for public works only**. Keys: 12 characters to 72 UTF-8 bytes, case-sensitive, NFC, weak keys refused, never truncated; bcrypt cost 12 in the database (pgcrypto); never stored, logged, audited, returned or exported; no cross-work uniqueness check (guidance only). Redemption is a database function that limits each account (5 a minute, 20 a day, successes counted, advisory-locked), answers every failure alike, records the attempt even on error, and raises a deduplicated audit alert above 50 failures an hour from 3+ accounts; no automatic lockout; the administrator can pause new unlocks (audited). Grants belong to an account and one work; key change, key revocation and level change end them at the next request. Protected reading happens on per-request account pages (`/account/read/…`: private, no-store, noindex) with the reader's session; the public page of a protected work shows only the catalogue entry | Hides the text, search vector and every future column of a protected work together, with no column grant to keep in step and no change to audited administrator functions; one additive migration that leaves public works unchanged | Accepted (Phase 5 C7) |
| 030 | **Basic literary search (FR-22, owner 2026-12-12/13).** `/ne/search` and `/en/search` search catalogue fields only (title, subtitle, the owner's description, collection and series titles and descriptions, form, language), from a cached, tag-invalidated index built from `catalogue_works()` and published collections. Matching runs in server TypeScript (`src/features/search/`): NFC, lower case, joiners and soft hyphens removed, Devanagari digits folded, every term must match, weighted ranking, at most 50 results. The query never reaches SQL and is never stored or logged by the application. Pages are `noindex`, `no-store`, not in the sitemap, and work without JavaScript. Body text is deferred after V1 (levels A/B in `docs/plans/fr-22-search.md` section 10) | No SQL input from visitors, no load per search, protected text can never match (its document is never in the index), no dependency | Accepted and implemented (owner acceptance 2026-12-13; review `docs/security/fr-22-search-review.md`) |
| 031 | **First-party visitor analytics (Phase 6, migration 15; owner decisions D1–D7 and amendments A1–A5, 2026-12-13).** Supersedes ADR-010. Beacon (≤ 1 KB) to `/v`; HMAC-SHA-256 pre-hash with a server-only key (`ANALYTICS_HASH_KEY`); daily database salt and daily identifiers in `private`, deleted after 2 days and excluded from backups; aggregates only (views, visitor-days, estimated reads, referrer hosts) kept 25 months; DNT/GPC excluded; administrator excluded; protected reads only with a current grant; expiry without an extension (nightly Backup, first visit of a day, opening the dashboard). Six administrator-only reading functions; dashboard with SVG charts and tables. Details: section 4.5, `docs/plans/phase-6-plan.md` | Privacy (no address, user agent or account identity stored; not linkable across days), no third-party service, measurable accuracy | Accepted and implemented (owner acceptance 2026-12-13; review `docs/security/phase-6-review.md`). **Inactive until the Phase 8 production settings exist** (trusted address header, hash key, access-log review) |
| 032 | **Contact messages and sharing cards (P7-8 B, owner's branding, 2026-12-28).** (a) `/ne/contact` and `/en/contact` send through a server action to an email provider's HTTPS address (`CONTACT_*`, server only, `src/lib/mail/contact-mail.ts`): zod limits, a checked reply address, a hidden field, a limit in memory, an idempotency key made from the message, success only after the provider's 2xx answer. No database table, no Studio inbox, nothing logged. Without settings the form is switched off. (b) Sharing cards (1200 × 630 JPEG) are drawn by `sharp` from the original logos and the site's own open fonts, not by `next/og`, which does not shape Devanagari: `/share/{en,ne}.jpg` (static) and `/share/works/<slug>.jpg`, read **as an anonymous visitor on every request** and sent `private, no-cache`; a protected work's card shows its public title only and its artwork is never looked up; a draft has none (404). No new dependency |
| 033 | **What needs an account (owner, 2026-12-28; P7-8 B): the author's pages elsewhere and the contact form.** (a) The icons are the same static HTML for everyone and lead to `/go/<network>`, so no page, script or cache holds an address and reading pages gain no script. The route asks Supabase (`getUser`) for every request, knows four fixed names, takes no address from the request, answers only a page being opened (`Sec-Fetch-Dest`), and redirects with `private, no-store` and no referrer. (b) The addresses are server settings (`SOCIAL_*_URL`), not code, because the repository is public; each must match the exact form of its own service. (c) Guests get the existing prompt as a page (`/<locale>/go/<network>`, `/<locale>/contact`); both are allowed return addresses of sign-in, registration and recovery (`readingReturn`). (d) These pages use the account's root layout: per request, strict nonce CSP, never cached or indexed; Contact left the sitemap. (e) A message carries the account's own name and address; a form that shows another account, or an ended session, sends nothing and keeps the words. No new dependency |
| 034 | **Consent, public help, and what an account decision may claim (owner, 2026-12-28; P7-8 B).** (a) **Nothing optional before an answer.** One cookie, `cookie-choice` (`all` or `essential`, 12 months, readable by scripts), set by `POST /api/cookie-choice` so that Safari does not shorten it. The head script marks `<html data-ask>` when there is no answer; the banner is static HTML shown by that mark, so pages stay cacheable. The beacon and the server's `/v` each check the cookie; Global Privacy Control and Do Not Track count as a refusal and stop the question. The preferences show analytics switched on as a proposal; only the explicit button records it. (b) **Help & Support** (`/help`, four fixed topics) is open without an account under the strict per-request policy; it uses the contact form's private delivery, with its own limits, and never says whether an address has an account. Contact and `/go/*` stay for signed-in readers (ADR-033). (c) **Deletion** keeps password, export and `delete_own_account()`. "Nothing was deleted" is said only when the server knows it; a lost answer says that the outcome is unknown. (d) **Notices of warnings, pauses and suspensions** exist as components in the test preview only; there is no enforcement (`docs/plans/account-decisions-proposal.md`). (e) The policies are the owner's texts, word for word, in `src/features/legal/texts`, marked as drafts. | A visual default is not consent; a promise is made only where the code keeps it | **Built 2026-12-28, for the owner's review** |

## 7. Open-source research summary

| Project | Licence | Maintenance | Verdict |
|---|---|---|---|
| vercel/next.js `examples/with-supabase` | MIT | Example is stale (Tailwind 3, eslint-config-next 15.3) | Reference for the cookie/auth pattern only; don't scaffold from it |
| supabase/ssr | MIT | Active (0.12.7, Sep 2026; pushes Nov 2026) | **Use** |
| ueberdosis/tiptap | MIT | Very active (3.35.1, 27 Nov 2026; 39k★) | **Use** core and open extensions only |
| wojtekmaj/react-pdf | MIT | Active (11.1.0; pins pdfjs-dist 6.5.438) | Not used: `pdfjs-dist` is used directly (ADR-014) |
| mozilla/pdf.js | Apache-2.0 | Very active (6.5.438, 1 Nov 2026) | **Use** (`pdfjs-dist`, pinned; ADR-014) |
| amannn/next-intl | MIT | Active (pushed 1 Dec 2026) | **Use** |
| cure53/DOMPurify | Apache-2.0 / MPL-2.0 | Active | Not needed (ADR-005); keep as fallback if HTML import is added |
| hiretimsf/Next.js-Blog-App (469★) | **No licence** | Last push Jan 2026 | Study only; **must not copy code** |
| jianglai520/my-blog | **No licence** | Small, recent | Study only (RLS + Playwright layout ideas) |
| thepracticalengineer/nextjs-blog-cms | MIT | New, 0★, 48 open issues | Low trust; ideas only, no wholesale reuse |
| Manga readers (Yomikiru, Houdoku, Adolla) | Various | Active | Desktop/RN apps built around third-party scraping, so not reusable. Borrow UX concepts only (webtoon scroll vs paged mode, preloading) |

**Conclusion:** no existing project matches the literary, bilingual, single-author model closely enough to fork. We build on well-maintained libraries and write the domain code ourselves.

## 8. Risks & mitigations

| ID | Risk | Impact | Mitigation |
|---|---|---|---|
| R-01 | ~~C: drive had 0 bytes free; `npm` failed with ENOSPC~~ | — | **Resolved 2026-12-02:** 17.7 GB free; npm registry and cache verified. Watch for regressions: `node_modules`, `.next` and Playwright browsers need roughly 3–4 GB |
| R-02 | Supabase free projects **pause after inactivity**, and free plan has **no downloadable backups/PITR** | Downtime; data loss | Scheduled `supabase db dump` + storage export via GitHub Actions to an encrypted artifact; restore drill before launch; consider Pro before launch |
| R-03 | Supabase built-in SMTP is rate-limited (not for production) | Signups/password resets fail | Configure a custom SMTP provider before launch (owner decision; free tiers exist) |
| R-04 | Vercel Hobby is non-commercial only, with function/body limits | Uploads >4.5 MB | Owner confirmed **non-commercial initially** (2026-12-02). Direct-to-storage signed uploads; move to Pro before any monetisation |
| R-05 | Nonce CSP forces dynamic rendering | LCP regression | ADR-013 split policy; revisit Next's SRI support |
| R-06 | No Docker locally, so no local Supabase stack for RLS/pgTAP tests | Slower feedback: DB tests only run in CI | ADR-016: CI runs `supabase start` + `supabase test db` on every PR; PRs touching `supabase/` cannot merge unless that job is green. Keep migrations small so CI round-trips stay quick |
| R-13 | GitHub Actions minutes (free: unlimited on public repos, 2,000 min/month on private) | CI could hit its quota on a private repo | Done 2026-12-02: npm cache; `database.yml` runs only when `supabase/**` or the generated types change; docs-only changes skip CI; superseded runs cancelled; Dependabot monthly and grouped with a cooldown. Watch the usage page monthly |
| R-07 | MCP Supabase access is read-only (by design) | Claude can't apply migrations | Owner applies migrations with `npx supabase db push` after review; Claude writes and tests migration files locally |
| R-08 | Devanagari font weight (Noto Serif Devanagari is large) | LCP/CLS | `next/font` subsetting (`devanagari`), `display: swap`, size-adjusted fallback, only 2 weights |
| R-09 | TipTap paste from Word/Google Docs may mangle verse | Content fidelity | Custom paste rules + "paste as plain verse" mode; fixture tests with real Nepali text supplied by the owner |
| R-10 | pdf.js security history (e.g. CVE-2024-4367) | XSS via crafted PDFs | Admin-only uploads, `isEvalSupported:false`, keep pdfjs current, Dependabot |
| R-11 | Single admin account is a high-value target | Full compromise | MFA (aal2 in RLS), no admin signup path, audit log, short sessions, alerting on admin login |
| R-12 | Supabase SSR auth cookies are readable by JS (needed by the browser client) | Token theft if XSS | Strong XSS posture (ADR-005, CSP), short JWT expiry, refresh-token rotation (Supabase default) |
