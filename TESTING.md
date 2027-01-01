# Testing Strategy

> Status: **In use** · Reconciled with the implementation 2026-12-13 (Phase 0–6 audit,
> `docs/status/2026-12-13-phase-0-6-completion-audit.md`). Where practice differs from the
> original plan, the table says so; no target was lowered.

## 1. Test pyramid

| Layer | Tool | Scope | Runs |
|---|---|---|---|
| Static | `tsc --noEmit` (strict), ESLint, Prettier check | Whole repo | Pre-commit (lint-staged) + CI |
| Unit | Vitest 5 (node + jsdom) | Pure logic: content schema, verse normalisation, reading time, slugging, env validation, JWT-claim parsing and admin checks, upload sniffing, i18n message completeness | CI on every push |
| Component | ~~Vitest + Testing Library~~ **not used** (Testing Library is not installed) | Reader blocks, reaction bar, comment form, save indicator are covered in the browser by the Playwright suites instead | CI |
| Database | pgTAP via `supabase test db` | RLS policies, triggers, functions (publish, rate limit, column protection) | **CI only**: workflow `database.yml`, ephemeral `supabase start`, runs when `supabase/**` or the generated types change (ADR-016). Also there: two connections at once (`scripts/db/race-checks-test.sh`) and the list of deletions from an upgraded database to a copy outside and back (`tests/db/`, `vitest.db.config.ts`). None of these has the protections of Supabase's API (`safeupdate`, time limits): what the website itself calls is also asked through the API, `e2e-auth/recovery-api.spec.ts` (2027-01-02) |
| Investigation | Playwright with the Firefox that Mozilla publishes (`e2e-firefox/`, workflow `released-firefox.yml`) | The pages and journeys where the test Firefox crashed, with and without the scanner and the simulated theme. Replaces no other test | CI, only when it changes |
| Integration | **As built:** Playwright against the local Supabase stack (`e2e-auth/`, workflow `admin-auth.yml`), checking Postgres directly after each action | Server actions end-to-end with real RLS: autosave, publish, comments, reactions, protected works, search, analytics | CI (local stack) |
| E2E | Playwright 1.66 (Chromium, WebKit, Firefox; mobile viewports) | Critical user journeys | CI on PRs |
| Accessibility | @axe-core/playwright + manual keyboard/screen-reader passes | Every page template, both themes, both locales | CI + manual before each release |
| Performance | **As built:** Chrome DevTools throttling and performance entries (`e2e/support/performance.ts`, no Lighthouse dependency; section 5). INP and real-user Web Vitals are **not measured yet: Phase 8** (section 5) | Home, listings, poem, chapter, essay, PDF page | CI (lab) |
| Security | Dependency audit (`npm audit`, Dependabot), secret scanning, RLS negative tests, header checks, upload fuzz cases | — | CI + Dependabot (monthly version updates; security updates immediately) |

Coverage target: ≥ 80% lines for `src/lib/**` and `src/features/**/schema.ts|actions.ts` (unchanged scope and threshold, owner 2026-12-13).
- **First real measurement (unit tests only):** CI run 49102297038, `@vitest/coverage-v8`
  approved 2026-12-13 as a development dependency. Reported by `npm run test:coverage` and
  `scripts/coverage-report.mjs`; no file in the scope is excluded.
- **Requirement scope (50 files): lines 45.4% (865 of 1,905), statements 44.0%, branches
  43.7%, functions 53.0%: NOT MET.** All of `src`: lines 22.4%.
- **Why:** every `actions.ts` file has 0% *unit* coverage: 888 lines in admin-auth, comments,
  engagement, manga, media, publishing, reader-auth, structure and works. So do
  `media/schema.ts` and several `src/lib` modules that need a server, a database or Storage:
  `cache-tags`, `auth/session`, `media/storage-rest`, `route-helpers` and the Supabase
  clients. Without the actions the rest of the scope is about 85%.
- **Integration and E2E coverage is not counted.** The Server Actions are exercised by the
  Playwright integration suites (`e2e-auth/`, Admin auth workflow) against a real database,
  and their database rules by pgTAP. Those suites test behaviour and security, but Vitest
  coverage does not see them, and it would be wrong to report them as unit coverage.
- **Important logic with no unit test at the first measurement** (now tested; see below): the input validation and error mapping in each
  `actions.ts` (zod parsing, error-code to message mapping, cache-tag expiry choices), the
  media upload preparation and finalisation (`media/actions.ts`), and the publishing actions'
  order of checks.
- **Second measurement (2026-12-14, after the improvement work): CI run 49129214787 on commit
  6495a26. Requirement scope (51 files): lines 85.1% (1,684 of 1,979), statements 80.9%,
  branches 76.3%, functions 86.5%: MET for the 80% lines target.**
  - The scope, the threshold and the counting are unchanged. Untested files still count as 0%,
    and no file was excluded.
  - Most of the gain comes from unit tests for every `actions.ts`: 78.8% of their lines (741
    of 940), up from 0%. Each test checks real behaviour: the authorisation gate,
    input validation, writes scoped to the caller's own rows or the work in the form, fixed
    error wording with no database detail, and cache expiry. Writing them found and fixed four
    defects:
    - `claimedType` matched inherited object members;
    - `publishChapter` checked chapter ownership only after publishing;
    - `moveChapter` and `movePart` expired another work's pages for a mismatched form;
    - the coverage report showed an empty scope as a 100% pass (it now says NOT MEASURED and
      fails).
  - **Still below 50% or untested:**
    - `manga/actions.ts` (finalisation, about 30%) and `media/actions.ts` (finalisation, about
      48%), exercised end to end by `e2e-auth/manga.spec.ts` and `media.spec.ts` against real
      Storage;
    - `media/storage-rest.ts` and the Supabase client factories, which are thin wrappers over
      network calls.
  - Statements (80.9%) and branches (76.3%) are reported for information; the requirement is
    stated for lines.
- **Enforced in CI since 2026-12-14 (owner):** the unit job fails when lines in the requirement's
  scope are below 80%, or when nothing in that scope was measured (`scripts/coverage-report.mjs`).
  The scope, the counting and the target are unchanged. Statements, branches and functions are
  reported separately and are not enforced; no other threshold is mandatory without the owner's
  approval.

New in FR-07 and FR-19 (2026-12-13): pgTAP `140_figures`, `150_translations`, the
`010_schema_guards` allow-list (`work_figure_media`); E2E `e2e-auth/figures-translations.spec.ts`;
unit tests for the figure model, renderer, export, reading time, catalogue, refusal messages,
translation errors and JSON-LD. **100% of RLS policies** have both a positive and a negative pgTAP test (checked by review, not by a tool).

## 2. Critical security tests (must exist before launch)

| ID | Test | Expected |
|---|---|---|
| ST-01 | Anon selects from `works` where `status='draft'` | 0 rows · `030_content` |
| ST-02 | Reader/anon reads the draft of a (published) work | Drafts live in `work_drafts` (ADR-020): anon → permission denied; reader and aal1 admin → 0 rows · `030_content` |
| ST-03 | Reader inserts/updates/deletes a `works` row | Insert denied (42501); update/delete affect 0 rows and the row is unchanged · `030_content` |
| ST-04 | Admin **without aal2** updates a work | Denied (0 rows / 42501), also for drafts, publishing, moderation and storage · `030`, `040`, `050` |
| ST-05 | Reader inserts a comment naming `status`/`user_id`, changes own comment's status, edits own **hidden**, **spam** or legacy **pending** comment, or calls an admin moderation function | Naming the columns is denied (42501); a normal insert by an email-verified reader is public (`approved`, post-moderation, ADR-018 revised); status changes and edits of non-public comments are refused (42501 / 0 rows); admin functions refused without aal2 admin · `040_community`, Phase 5 migration test |
| ST-05b | Anon/other reader lists comments of a work with hidden, spam and legacy pending comments | Only public comments visible; the author sees their own with status · `040_community` |
| ST-06 | Reader updates another user's comment/profile | 0 rows affected, rows intact · `020_identity`, `040_community` |
| ST-07 | Anon lists `media-private` objects / fetches a private path | 0 rows via the API (no anon policy); bucket is not public · `050_storage_audit` |
| ST-08 | Request `/admin` as anon or reader | Redirect to sign-in (303 from the proxy); a reader who signs in is refused and signed out; a forged admin token is rejected; aal1 admins are held at MFA · `e2e/admin.spec.ts`, `e2e-auth/admin-auth.spec.ts`, `src/lib/auth/admin-gate.test.ts` |
| ST-09 | Upload a `.png` whose bytes are HTML/SVG/PDF | Rejected |
| ST-10 | Upload an image with EXIF GPS | Stored variants contain no EXIF |
| ST-11 | Comment body containing `<script>` / `javascript:` link | Rendered as inert text |
| ST-12 | Content doc containing an unknown node type or `javascript:` href | Rejected by schema on save. **Implemented Phase 3 M2**: `src/lib/content/doc/model.test.ts` (unknown nodes/marks/keys, `javascript:`/`data:`/protocol-relative links, control characters, oversize) and `src/features/works/schema.test.ts` (the save action's input check) |
| ST-13 | Burst of comments, edits or reactions from one account; repeated identical comment; comment with many links | Rejected by the database limiter with `PT429` (PostgREST → HTTP 429) or 23514; limits documented in DATABASE.md · `040_community`, Phase 5 migration test |
| ST-14 | Response headers on public and admin pages | CSP, HSTS (HTTPS only), nosniff, Referrer-Policy, frame-ancestors present; admin pages: per-request nonce CSP without `'unsafe-inline'` scripts, `no-store`, `noindex`, and no CSP violations at runtime · `headers.test.ts`, `e2e/foundation.spec.ts`, `e2e/admin.spec.ts` |
| ST-15 | Built client bundles | Contain no service-role key or other secrets (grep in CI); the env check also refuses secret/service-role keys in `NEXT_PUBLIC_*` (`src/lib/env.test.ts`) |
| ST-16 | Analytics tables | Contain no IP addresses or user agents |

### Database test files (Phase 2)
| File | Covers |
|---|---|
| `000_setup.test.sql` | Installs helpers in the CI database (committed there only) |
| `010_schema_guards.test.sql` | RLS on every table, a policy on every table, no exposed definer functions, pinned `search_path`, every FK indexed, audit log not writable, comment column privileges |
| `020_identity.test.sql` | Sign-up trigger, profiles and settings isolation, NFC/length/avatar-path checks, roles not grantable via API, aal1 vs aal2, access-token hook (incl. forged claim) |
| `030_content.test.sql` | ST-01–04, visibility of sections/pages/media/collections, publish/republish/unpublish, draft edits invisible until republish, **verse whitespace preserved**, integrity checks |
| `040_community.test.sql` | ST-05, 05b, 06, 13; moderation + audit; replies; reports; reactions and counters |
| `050_storage_audit.test.sql` | Buckets and limits, ST-07, avatar folders, aal1/aal2 storage, audit log contents and immutability |
| `060_autosave.test.sql` (Phase 3 M3) | Save and restore functions: no `anon` execute; reader and aal1 admin refused; version bump; verse stored exactly; checkpoints at most every 10 min; a stale version returns `conflict` and writes nothing; manual saves always recorded (unchanged text not duplicated); overwrite keeps `replaced`; restore keeps `before_restore` and refuses a stale version or another work's revision; unknown modes, non-NFC titles and non-documents refused. Recovery keys: created only by their own aal2 admin, key chosen by the database, invisible to aal1, other accounts and anon; deletable only by the owner. Readers cannot write revisions |
| `070_publishing_workflow.test.sql` (Phase 3 M4) | Reader and aal1 admin refused for every new function; the one-argument publish functions are gone. `create_work` creates work and draft together (a refused title leaves no work). Publishing an older version than the draft is refused and changes nothing; the previewed version publishes verse byte-identical; later draft edits stay invisible to readers; blank text can't be published. Chapters: poems have none; appended in order; unique web addresses; version-checked saves and publishing; a published chapter of an unpublished work, an unpublished chapter, every chapter of an unpublished work and a chapter in Trash are all invisible to anon. Move up/down: swaps, refuses beyond the ends and invalid steps, skips and refuses chapters in Trash. Trash: hides and unpublishes; restore returns a draft (chapters at the end); permanent deletion only from Trash with the right web address, deleting only that item: shared media, other works, translation links, collections and the order of the remaining entries survive; direct deletes outside Trash and of published collections return nothing. Collection entries: appended, duplicates refused, moved, removed with renumbering. Audit entries for work, chapter and collection changes |
| `190_one_reaction.test.sql` | One reaction per reader and work; earlier rows untouched; refused inserts change nothing |
| `200_reaction_names.test.sql` | Who reacted: signed-in readers with access only; earlier reactions never named; pages; pictures |

### Signed-in admin tests (Phase 3 M1, OI-25)
Workflow `admin-auth.yml` (CI only) starts the local Supabase stack, creates a test admin and a
test reader through the public sign-up API (confirmed and granted as `postgres`; no
service-role key), builds the app against it and runs `e2e-auth/` on Chromium:
reader refused and no session kept; real access-token claims (`user_role` only for the admin);
aal1 admin held at MFA and given **no rows** by RLS with its real token; TOTP enrolment (codes
from `tests/support/totp.ts`, RFC 6238-tested) → aal2 with `amr` totp and audit rows visible;
sign-out; wrong code rejected; role revocation effective while the old token is still valid.
It runs when admin, auth, session, security or proxy code, shared dependencies
(`package*.json`) or database migrations and Auth config change.

`e2e-auth/editor.spec.ts` (Phase 3 M2) runs next in the same workflow, reusing the enrolled
TOTP secret (git-ignored `e2e-auth/.state.json`): create a poem, type prose (no smart quotes or
dash substitution), paste placeholder Nepali verse and type more lines, check the word count and
distraction-free mode, save, then read the draft back **from Postgres** and compare it byte for
byte, reopen it, run axe, and assert no CSP violations; a padded title is refused and the stored
draft kept. The workflow also runs on changes to `src/lib/content/**`, `src/components/admin/**`
and `src/styles/**`.

`e2e-auth/autosave.spec.ts` (Phase 3 M3, runs between the two above) signs in once and then,
reading Postgres directly to check what was stored: autosave within 3 s of typing stopping;
**Offline** when the connection drops (encrypted local copy with no readable text), saved on
reconnect; **Save failed** on a server error, saved on **Retry now**; a tab closed while
offline, then **recovered** from the local copy (editing paused until the choice); **two
windows** editing at once (conflict shown, nothing overwritten, both texts kept in the history
whichever is chosen); **history** preview and restore of placeholder verse byte for byte, with
the replaced draft kept; another account's local copies deleted; **sign-out** warns about
unsaved writing, then deletes local copies and the server-side key. Unit tests cover the
autosave controller with fake timers (`src/features/editor/autosave.test.ts`) and the
encryption (`recovery-crypto.test.ts`: round trip, no readable text, fresh IVs, wrong key,
owner, work or tampering refused).

`e2e-auth/publishing.spec.ts` (Phase 3 M4, runs last) checks, against Postgres and with
cookie-less requests as a visitor: previews and exports are no-store, noindex and refused
without a session (303 to sign-in); an unpublished address shows only the not-found page, noindex and no-store, with no content (status 200 or 404, OI-26); publishing the previewed version shows the
placeholder verse **exactly** on `/ne` and `/en` (axe clean); draft edits stay invisible until
republished, and a preview made stale by a later save is refused; a chapter is public only
when both it and the work are published (unpublishing the work hides every chapter);
keyboard reordering changes the public order; a series lists only published works, in the
chosen order, refreshed when a listed work is published or trashed; Trash unpublishes, restore
returns a draft, and permanent deletion (disabled until the exact web address is typed)
removes only that work; the ZIP export passes `unzip -t` and Python's `zipfile`, its JSON
equals the stored draft (`jsonb` comparison) and its text copy holds the verse byte for byte;
the audit log records every step. Unit tests: the renderer (`render.test.ts`), the ZIP writer
(`src/lib/zip/index.test.ts`, also read by Python when available), the export contents
(`export.test.ts`) and audit labels for every action the migrations write. The workflow now
also runs on changes to public routes (`src/app/**`), `src/lib/**`, components and messages.

### Suites added in Phases 3 (M5–M6) to 6 (reconciled 2026-12-13)

| Layer | File | Covers |
|---|---|---|
| pgTAP | `080_media_manga` | Media and manga tables and functions (10b), private columns, move audit |
| pgTAP | `090_m6_hardening` | Direct writes revoked (OI-33), audited moves, `media-public` private |
| pgTAP | `100_public_work_media` | `work_served_media`, PDF download permission (FR-11) |
| pgTAP | `110_reader_engagement` | Post-moderation, edits, reports, the database limiter (ST-05, ST-13, OI-21) |
| pgTAP | `120_protected_works` | Access levels, keys, grants, limits, catalogue allow-list, no key in audit (FR-29) |
| pgTAP | `130_analytics` | `record_visit`, administrator-only reading functions, ST-16 deny- and allow-lists, purge, protected reads only with a grant |
| E2E (local stack) | `media.spec.ts`, `manga.spec.ts` | Uploads, sniffing, variants, originals, manga importer and reader, PDF reader and download permission |
| E2E | `export-draft.spec.ts`, `public-cache.spec.ts`, `reorder.spec.ts`, `verse-paste.spec.ts` | Export leaks, warmed public caches, reordering (OI-29), paste fidelity (OI-27) |
| E2E | `reader-account.spec.ts`, `reader-moderation.spec.ts` | Journeys 3 and 6 (Chromium, WebKit, Firefox) |
| E2E | `protected-works.spec.ts` | FR-29 / C7 in all three browsers |
| E2E | `search.spec.ts` | FR-22 in all three browsers |
| E2E | `analytics.spec.ts` | Phase 6: beacon, exclusions, accuracy run, dashboard, log review |
| pgTAP | `210_reader_messages` to `260_retention` | Migrations 21 to 26 (2026-12-28): notices and the email queue, policy versions and acceptance, audience counts, decisions and appeals, help requests, retention that only counts |
| E2E | `community.spec.ts`, `help-requests.spec.ts`, `zy-terms.spec.ts` | From one person to another: reply, report, decision, appeal; a guest's and a reader's request answered in the Studio; publishing and accepting Terms. Emails go to a capture. Chromium, WebKit, Firefox |
| E2E | `autosave.spec.ts` (OI-43 additions, 2026-12-13) | Undo cannot cross a restored or replaced text; leaving through an in-app link right after typing still saves; writing after the session ended is recovered |

**Known failure:** Firefox finding 7 (`docs/security/phase-5-review.md`), never skipped and never
reported as passed. Since 2026-12-13 Firefox runs in its **own Admin auth job** (own runner and
stack; its Chromium prerequisites reported as a separate step), so the Chromium and WebKit job
shows its own result. The released-Firefox manual check stays a pre-launch gate.

## 3. Critical E2E journeys

1. **Reader**: visit home → open a poem → switch to Nepali UI → toggle dark mode → reload (preference persists) → reach a chapter of a story via the TOC → next chapter.
2. **Manga**: open a manga → paged mode → keyboard navigate → switch to vertical scroll → images lazy-load with alt text present.
3. **Account**: sign up → verify email (Supabase local Inbucket/Mailpit) → log in → react → comment (public at once) → edit it ("Edited") → log out → reset password → delete account (password re-entered; comments, reactions and sessions gone).
4. **Admin authoring**: log in with TOTP → create poem → type verse with indentation → wait for "Saved" → kill the page → reopen (content intact) → publish → visible publicly with identical line breaks → edit draft (public unchanged) → republish → unpublish (public 404) → delete (soft).
5. **Admin media**: upload image → variants generated → use it as a cover or manga page (inserting it into a poem, story or essay awaits FR-07, reopened 2026-12-13) → publish → image served by the publication-aware media route from private storage (SR-04), and no longer served after unpublishing. Upload PDF → viewer renders → download hidden when disallowed.
6. **Moderation** (post-moderation): a reader's comment is public → another reader reports it → the report appears in the admin view → hide → gone publicly, and the author cannot make it public by editing → restore → public again; every action audited.

## 4. Content-fidelity fixtures

The `tests/fixtures/content/` folder holds **owner-supplied or clearly placeholder** samples. Test data is never invented as "literature". Samples:
- Devanagari verse with conjuncts, `।`/`॥`, leading spaces and blank-line stanzas.
- Mixed-script lines (Nepali + English).
- A long line that wraps (checks the hanging indent).
- Pasted HTML from Word/Google Docs.

Implemented so far (Phase 3 M2): `src/lib/content/doc/fixtures.ts` holds the labelled
placeholder verse (leading spaces, a tab, trailing spaces, one and two blank lines, `।`, `॥१॥`,
conjuncts with ZWJ/ZWNJ, mixed Nepali/English) and a document using every node and mark. Unit
tests check validator → plain text and ProseMirror `fromJSON → toJSON` round-trips are exact;
the editor E2E checks browser → database. Pasted Word/Google Docs HTML is parsed only through
the editor's own rules (unknown elements and all styles are dropped); a dedicated paste fixture
is added in M3.

Golden tests: `doc → render → text` round-trip equals the source byte-for-byte (after NFC). Visual regression snapshots (Playwright `toHaveScreenshot`) are **not implemented**; the Admin auth suite uploads placeholder screenshots for human review instead. Phase 7 (P7-0) proposes a screenshot baseline.

## 5. Performance budgets (mobile, Slow 4G, 4× CPU)

Measured with Chrome's own DevTools throttling and the browser's performance entries
(`e2e/support/performance.ts`; no Lighthouse dependency). The method is the same for every
measurement. A breach is investigated, not answered by changing the limit.

| Metric | Provisional V1 limit (owner, 2026-12-10), asserted | Long-term target (OI-02) |
|---|---|---|
| LCP | ≤ 2.5 s | ≤ 2.5 s |
| CLS | ≤ 0.1 | ≤ 0.1 |
| Initial JS, compressed | ≤ 160 KB | ≤ 120 KB, **not met** (≈155 KB) |
| Initial fonts, compressed | ≤ 205 KB; **≤ 230 KB on Nepali work pages** (OI-41, owner 2026-12-12) | ≤ 160 KB, **not met** (≈199 KB in 3 files; ≈227 KB on Nepali work pages) |
| TBT (INP proxy) | measured and reported, not asserted (OI-37, owner decision) | ≤ 200 ms, **not met** at 4× CPU locally |
| INP (NFR-01) | **not measured: Phase 8** (owner, 2026-12-13); acceptance criteria in ROADMAP Phase 8 | ≤ 200 ms at p75 |

Where it runs: the **Admin auth suite**, the only one with a real (local) database and
published placeholder works. The public suite's fake endpoint would measure a page waiting for
a catalogue that never loads.
- **Pages:** home and listings in Nepali and English, poem (Nepali and English), chapter and
  essay (`publishing.spec.ts`), and the cover and PDF page (`media.spec.ts`).
- **Text pages** must load no reader or pdf.js code.

## 6. Environments for tests

- Tests never touch production.
- **Local machine (no Docker):** typecheck, lint, unit tests, and the public Playwright suite (Chromium, one worker) against a build that uses a clearly fake Supabase endpoint (no mocking library). Laptop limits apply: heavy runs go to CI.
- **CI (GitHub Actions):** `npx supabase start` brings up an ephemeral stack (workflows `database.yml` and `admin-auth.yml`) (Postgres, Auth, Storage, Mailpit), applies all migrations, seeds placeholder data, then runs pgTAP, integration and the full E2E suite. The stack is destroyed after each run.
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
