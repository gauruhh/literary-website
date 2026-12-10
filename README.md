# {{SITE_NAME}}: an independent literary publishing platform

A bilingual (Nepali / English) home for one author's literature: poetry, stories, essays,
manga and illustrated works, and PDFs. The author publishes; visitors read without an
account; registered readers can comment and react. The literature is the centre of the
experience: this is not a portfolio, a blog or a social network.

> **Status (2026-12-04):** Phases 1 (foundation) and 2 (database and security) are complete.
> The Phase 2 migrations are applied to the development database only; nothing is deployed.
> Phase 3 (authoring) is in progress: milestone 1 (administrator sign-in with two-factor
> authentication) is complete and verified live; milestone 2 (the literary editor) is complete; milestone 3 (autosave, recovery, history) is complete; milestone 4 (publishing, public reading pages, chapters, collections, Trash, export) is complete and verified live by the owner. Milestone 5 (media and manga) has not started. The site name is undecided (`{{SITE_NAME}}`), and all literary content in
> the repository is clearly labelled placeholder text.

## Contents
- [Technology stack](#technology-stack)
- [What is implemented](#what-is-implemented)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Continuous integration](#continuous-integration)
- [Project documentation](#project-documentation)
- [Roadmap](#roadmap)
- [Ground rules for contributors](#ground-rules-for-contributors)

## Technology stack
| Area | Choice |
|---|---|
| Runtime | Node 26 LTS (`.nvmrc`), npm |
| Framework | Next.js 16.4 App Router (`proxy.ts`), React 19, TypeScript 6 (strict) |
| Styling | Tailwind CSS 4.3 with design tokens (`DESIGN.md`) |
| Internationalisation | next-intl; Nepali is the default locale (`/ne`), English at `/en` |
| Backend | Supabase: Postgres 17, Auth (TOTP MFA for the admin), Storage, Row Level Security |
| Validation | zod (environment, inputs) |
| Planned | TipTap 3 editor (Phase 3), react-pdf / pdf.js reader (Phase 4), sharp image variants |
| Tests | Vitest (unit), Playwright + axe (E2E and accessibility), pgTAP (database security) |
| CI | GitHub Actions; Dependabot for npm and actions |

Architectural decisions and their reasons are recorded as ADRs in `ARCHITECTURE.md`.

## What is implemented
**Phase 1: foundation**
- Locale routing (Nepali by default, locale switch that keeps the current page) with `lang` set
  on every page and on every work's own container.
- Responsive reading shell: header, a book-style "Contents" menu on mobile, footer, home page,
  one page per literary form, localised 404, and a collection shelf.
- Verse rendering that preserves the author's line breaks and indentation exactly.
- Light/dark theme that follows the system, remembers the reader's choice, and applies before
  first paint.
- Security headers (CSP, frame and content-type protection, referrer and permissions policies).
  HSTS and `upgrade-insecure-requests` are sent only on real HTTPS deployments.
- Accessibility: skip link, visible focus, 24 px minimum targets, axe-clean pages in both
  themes and locales.

**Phase 2: database and security (applied to the dev project 2026-12-03)**
- Seven forward-only migrations: profiles and admin roles, works with separate
  draft and published versions, sections, manga pages, collections and series, media,
  revisions, moderated comments, private reactions with public totals, reports, engagement
  counters, an audit log, publishing functions and storage buckets.
- Row Level Security on every table, with admin writes requiring both the admin role and
  multi-factor authentication (`aal2`); a custom access token hook; all comments held for
  moderation; rate limits on comments and reactions.
- 169 pgTAP assertions covering both what each role may do and what it may not, including
  regression tests for the Phase 2 security review (`docs/security/phase-2-review.md`).
- Validated environment configuration (a build fails without valid Supabase settings or if a
  secret key is supplied), typed Supabase clients for server and browser, session refresh in
  the proxy, and server-side admin authorisation helpers.
- Generated database types (`src/lib/supabase/database.types.ts`), checked by CI against the
  migrations.
- Encrypted backups (active): the database nightly (artifacts kept 30 days) and media,
  originals included, weekly (kept 15 days) and on demand; restore runbooks.

**Phase 3: authoring (in progress)**
- Milestone 1: an English-only admin area at `/admin` with email/password sign-in, TOTP
  two-factor set-up and verification, sign-out, and a dashboard; a strict per-request nonce
  CSP; access checked in the proxy, on every page and action, and by RLS
  (`docs/runbooks/admin-mfa.md`). Verified live on the dev project by the owner (2026-12-03).
- Milestones 2–3: the literary editor (verse kept exactly), autosave, encrypted local
  recovery, two-window conflict handling and revision history.
- Milestone 4: preview and version-checked publishing; minimal `/ne` and `/en` reading pages
  for works, chapters and collections; chapters for stories and essays; collections and
  series with reordering; Trash with restore and confirmed permanent deletion; a per-work
  ZIP export of the original documents (ROADMAP.md, Phase 3).

## Getting started
### Prerequisites
- Node 26 and npm (see `.nvmrc`).
- Optional: a Supabase project for the dev environment. Public pages work without one.
- Docker is **not** required: the database test stack runs in GitHub Actions.

### Install and run
```bash
npm ci
cp .env.example .env.local   # then fill in the values (never commit .env.local)
npm run dev                  # http://localhost:3000 → redirects to /ne
```

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL. An `https://` value also enables HSTS. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable (`sb_publishable_…`) key only. Secret and service-role keys are rejected. |

Environment variables are read only through `src/lib/env.ts`. A production build fails with a
clear message if they are missing or invalid; development only warns.

### Database
Migrations live in `supabase/migrations/` and are applied **by the owner**, following
`docs/runbooks/apply-phase-2-migrations.md`. Never run `supabase db reset --linked` or
`supabase test db --linked`.

## Testing
| Command | What it runs |
|---|---|
| `npm run check` | typecheck, lint, format check and unit tests |
| `npm run typecheck` | `next typegen` + `tsc --noEmit` |
| `npm run lint` | ESLint with zero warnings allowed |
| `npm test` | Vitest unit tests |
| `npm run build` | Production build (must pass before a PR) |
| `npm run test:e2e -- --workers=1` | Playwright E2E + axe on desktop and mobile Chromium |
| `FULL_BROWSERS=1 npm run test:e2e` | Adds Firefox and mobile WebKit (normally left to CI) |
| `node scripts/ne-review.mjs` | Regenerates the Nepali string review sheet |

On modest machines, run Playwright with one worker and leave cross-browser runs to CI.
Database tests (pgTAP), SQL lint and type generation run only in CI (`TESTING.md`).

## Continuous integration
| Workflow | Runs when | Jobs |
|---|---|---|
| `ci.yml` | Pushes to `develop`/`main` and PRs that change app code | Typecheck · lint · format · unit, then build, client-bundle secret scan, E2E and axe on Chromium, Firefox and WebKit |
| `database.yml` | Changes under `supabase/`, the generated types, or the workflow itself | Ephemeral local Supabase: apply all migrations, pgTAP, `db lint`, type generation and a diff against the committed types |
| `admin-auth.yml` | Changes to admin, auth, session, security or proxy code, dependencies, migrations or Auth config | Ephemeral local Supabase: real sign-in, TOTP enrolment and step-up, token claims, MFA enforcement in RLS, role revocation (Chromium) |
| `backup.yml` | Database nightly, media weekly, and on demand | Encrypted database dump (30-day artifacts) and media with originals (15-day artifacts) |

Docs-only changes don't trigger CI. A newer push cancels the older run on the same branch.
Dependabot opens grouped update PRs monthly, after a cooldown.

## Project documentation
| Document | Contents |
|---|---|
| `REQUIREMENTS.md` | Functional, non-functional and security requirements (FR, NFR, SR IDs) |
| `ARCHITECTURE.md` | Stack, request and data flows, ADRs, risks |
| `DATABASE.md` | Schema, RLS matrix, storage, migrations, backups |
| `DESIGN.md` | Tokens, typography, reading modes, accessibility rules |
| `TESTING.md` | Test layers, security tests (ST IDs), Definition of Done |
| `ROADMAP.md` | Phases, acceptance criteria, open-issues register |
| `CLAUDE.md` | Working rules for the AI coding assistant |
| `docs/runbooks/` | Applying migrations, admin sign-in and MFA, backup and restore |
| `docs/i18n/ne-ui-review.md` | Nepali interface strings awaiting the owner's review |

## Roadmap
| Phase | Scope | Status |
|---|---|---|
| 0 | Prerequisites | ✅ Done |
| 1 | Foundation: shell, i18n, theme, security headers, test harness, CI | ✅ Approved 2026-12-02 |
| 2 | Data model and security core | ✅ Complete 2026-12-03 (dev project) |
| 3 | Authoring: sign-in, MFA, editor, media, publishing | 🚧 In progress (milestones 1–3 of 6 complete, 4 delivered) |
| 4 | Reading experiences: poetry, prose, manga and PDF readers | Planned |
| 5 | Readers and community: accounts, comments, reactions, moderation | Planned |
| 6 | Analytics and insights | Planned |
| 7 | Hardening and launch readiness | Planned |

The major visual redesign is deferred until the core features are complete. Details,
acceptance criteria and open issues are in `ROADMAP.md`.

## Ground rules for contributors
- Never invent, rewrite or "improve" literary content; use labelled placeholders. Preserve verse
  exactly.
- The security boundary is Postgres RLS: every new policy ships with positive and negative
  pgTAP tests.
- No `dangerouslySetInnerHTML`, no secrets in code or logs, no service-role key in reader code.
- UI strings live in `messages/{ne,en}.json`; use design tokens, not raw colours.
- Ask before adding dependencies. Commits are small and conventional (`feat:`, `fix:`, …).

## Licence
No licence has been chosen; all rights are reserved by the author. The literary works published
through the platform remain the author's.
