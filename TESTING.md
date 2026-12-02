# Testing Strategy

> Status: **Proposed** · Last updated: 2026-12-02

## 1. Test pyramid

| Layer | Tool | Scope | Runs |
|---|---|---|---|
| Static | `tsc --noEmit` (strict), ESLint, Prettier check | Whole repo | Pre-commit (lint-staged) + CI |
| Unit | Vitest 5 (node + jsdom) | Pure logic: content schema, verse normalisation, reading time, slugging, rate-limit maths, upload sniffing, i18n message completeness | CI on every push |
| Component | Vitest + Testing Library | Reader blocks, reaction bar, comment form, save indicator | CI |
| Database | pgTAP via `supabase test db` | RLS policies, triggers, functions (publish, rate limit, column protection) | **CI only** (GitHub Actions, ephemeral `supabase start`; ADR-016) |
| Integration | Vitest + a real Supabase (local) | Server actions end-to-end with real RLS: autosave, publish, comment flow | CI (local stack) |
| E2E | Playwright 1.65 (Chromium, WebKit, Firefox; mobile viewports) | Critical user journeys | CI on PRs |
| Accessibility | @axe-core/playwright + manual keyboard/screen-reader passes | Every page template, both themes, both locales | CI + manual before each release |
| Performance | Lighthouse CI (budgets) + `web-vitals` RUM | Home, poem, story chapter, manga, essay | CI on PRs (lab); RUM after launch |
| Security | Dependency audit (`npm audit`, Dependabot), secret scanning, RLS negative tests, header checks, upload fuzz cases | — | CI + weekly |

Coverage target: ≥ 80% lines for `src/lib/**` and `src/features/**/schema.ts|actions.ts`. **100% of RLS policies** have both a positive and a negative pgTAP test.

## 2. Critical security tests (must exist before launch)

| ID | Test | Expected |
|---|---|---|
| ST-01 | Anon selects from `works` where `status='draft'` | 0 rows |
| ST-02 | Reader selects `draft_doc` of a published work | Column not exposed / 0 rows via view; direct table select denied for draft columns |
| ST-03 | Reader inserts/updates/deletes a `works` row | Permission denied |
| ST-04 | Admin **without aal2** updates a work | Denied |
| ST-05 | Reader inserts a comment with `status='approved'`, or updates own comment's status | Stored as `pending`; status update denied |
| ST-05b | Anon/other reader lists comments of a work that has a pending comment | Pending comment not visible; the author sees it marked "awaiting approval" |
| ST-06 | Reader updates another user's comment/profile | Denied |
| ST-07 | Anon lists `media-private` objects / fetches a private path | 403 |
| ST-08 | Request `/admin` as anon or reader | Redirect to login / 404; server action calls return 403 |
| ST-09 | Upload a `.png` whose bytes are HTML/SVG/PDF | Rejected |
| ST-10 | Upload an image with EXIF GPS | Stored variants contain no EXIF |
| ST-11 | Comment body containing `<script>` / `javascript:` link | Rendered as inert text |
| ST-12 | Content doc containing an unknown node type or `javascript:` href | Rejected by schema on save |
| ST-13 | 11 comments in 1 minute from one account | 11th rejected (429) |
| ST-14 | Response headers on public and admin pages | CSP, HSTS, nosniff, Referrer-Policy, frame-ancestors present |
| ST-15 | Built client bundles | Contain no service-role key or other secrets (grep in CI) |
| ST-16 | Analytics tables | Contain no IP addresses or user agents |

## 3. Critical E2E journeys

1. **Reader**: visit home → open a poem → switch to Nepali UI → toggle dark mode → reload (preference persists) → reach a chapter of a story via the TOC → next chapter.
2. **Manga**: open a manga → paged mode → keyboard navigate → switch to vertical scroll → images lazy-load with alt text present.
3. **Account**: sign up → verify email (Supabase local Inbucket/Mailpit) → log in → react → comment (pending) → log out → reset password.
4. **Admin authoring**: log in with TOTP → create poem → type verse with indentation → wait for "Saved" → kill the page → reopen (content intact) → publish → visible publicly with identical line breaks → edit draft (public unchanged) → republish → unpublish (public 404) → delete (soft).
5. **Admin media**: upload image → variants generated → insert in work → publish → image served from the public bucket. Upload PDF → viewer renders → download hidden when disallowed.
6. **Moderation**: pending comment appears in queue → approve → visible publicly → hide → gone.

## 4. Content-fidelity fixtures

The `tests/fixtures/content/` folder holds **owner-supplied or clearly placeholder** samples. Test data is never invented as "literature". Samples:
- Devanagari verse with conjuncts, `।`/`॥`, leading spaces and blank-line stanzas.
- Mixed-script lines (Nepali + English).
- A long line that wraps (checks the hanging indent).
- Pasted HTML from Word/Google Docs.

Golden tests: `doc → render → text` round-trip equals the source byte-for-byte (after NFC). Visual regression snapshots (Playwright `toHaveScreenshot`) for poem, chapter and manga templates in both themes and both locales.

## 5. Performance budgets (Lighthouse CI, mobile, Slow 4G)

| Metric | Budget |
|---|---|
| LCP | ≤ 2.5 s |
| CLS | ≤ 0.1 |
| TBT (INP proxy) | ≤ 200 ms |
| JS (first load, reader pages) | ≤ 120 KB gzip |
| Fonts | ≤ 2 families loaded per page, ≤ 160 KB total |

## 6. Environments for tests

- Tests never touch production.
- **Local machine (no Docker):** typecheck, lint, unit and component tests, and Playwright E2E for read-only flows using mocked data (`next/experimental/testmode` or MSW).
- **CI (GitHub Actions):** `npx supabase start` brings up an ephemeral stack (Postgres, Auth, Storage, Mailpit), applies all migrations, seeds placeholder data, then runs pgTAP, integration and the full E2E suite. The stack is destroyed after each run.
- Tests **never** run against the development project the MCP inspects, or against production, unless the owner approves.
- Test users are created by the test harness and removed afterwards. Credentials come from `.env.test.local` (git-ignored).

## 7. Definition of Done (every feature)

- [ ] Typed, linted, formatted; no `any`, no `// @ts-ignore` without a linked issue
- [ ] Unit and integration tests for logic; pgTAP for any new policy/function
- [ ] E2E updated if a journey changes
- [ ] axe: 0 serious/critical violations; keyboard path verified
- [ ] Both locales and both themes checked
- [ ] No new dependency without a recorded licence/maintenance check
- [ ] Docs/ADR updated if architecture changed
