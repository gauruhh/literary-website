# Phase 5 (readers and community): implementation plan

Status: **draft for the owner's approval** (prepared 2026-12-10, after Phase 4 verification).
Scope and acceptance criteria come from ROADMAP.md, Phase 5, and from REQUIREMENTS FR-12 to
FR-15, FR-18, NFR-08 and SR-05/06/08. Nothing here adds scope.

## Starting point

Phase 2 already built most of the database side, tested by pgTAP `020_identity` and
`040_community`:
- profiles, comments (always inserted `pending`), reactions (five kinds), comment reports and
  engagement counters;
- RLS on all of these;
- the rate limits ST-13 relies on.

Phase 5 is mainly the application on top of them. The register assigns OI-21 here: a
server-side limiter in the actions, plus a CAPTCHA on sign-up.

## Constraints carried forward

- Placeholder content and fabricated accounts only. Existing dev works, revisions and account
  records stay untouched and unread.
- **Pages stay cacheable.** Per-reader state (your reactions, your pending comment, the
  signed-in header) lives in client islands or Suspense holes. The work page's cache headers
  are verified (Phase 5 AC).
- No new dependency, service or account without approval. Migrations are written and
  CI-tested; the owner applies them.
- Option B and every other release gate stay as they are.

## Milestones (each CI-green before the next)

| | Milestone | Content | Closes |
|---|---|---|---|
| C1 | Reader accounts | Sign-up (email and password, the 12-character rule), email verification, sign-in, sign-out, password reset; the reader stays aal1. A signed-in header island. Admin routes stay closed to readers (existing gate) | FR-12; journey 3, first half |
| C2 | Profile and data rights | Display name, optional avatar (existing media pipeline, image only, size-limited), preferred language and theme (FR-18: per account when signed in). Self-service data export (JSON) and account deletion | FR-13, NFR-08 |
| C3 | Reactions | Five reactions per work (owner's provisional labels), one of each kind per reader. Counts from `work_engagement`, cached and tagged. Your own reactions in a client island | FR-14 |
| C4 | Comments and moderation | Plain-text comments, all held for approval; your own pending comment marked "awaiting approval". Moderation queue (approve, hide, spam), audited; pending count on the dashboard. Reports of approved comments | FR-15, SR-13; journey 6 |
| C5 | Abuse protection | OI-21: a server-side limiter in the comment and reaction actions (Postgres, ADR-011). Honeypot field. Turnstile on sign-up and comment, **if approved** (see decisions) | SR-08, ST-13, OI-21 |
| C6 | Verification and review | Journeys 3 and 6 in Chromium, WebKit and Firefox; ST-05, ST-06, ST-11 and ST-13; axe on every new page; cache headers of work pages with signed-in readers; performance limits unchanged on reading pages; Phase 5 security review | Phase 5 AC |

## Decisions needed from the owner (before the milestone named)

1. **Approval of this plan** (before C1).
2. **Email delivery** (before C1). The hosted project's built-in email service is meant for
   testing and is strictly rate-limited. Real readers need an SMTP provider, which is an
   external account and could involve cost. Two options:
   - keep the built-in service during development and decide on a provider before launch
     (recommended);
   - choose a provider now.
   Local and CI tests use Mailpit and need nothing.
3. **Turnstile** (before C5). Cloudflare Turnstile is free, but it is an external account and a
   third-party script on sign-up and comment forms (the CSP needs its origin). The fallback is
   a honeypot, rate limits and pre-moderation only. SR-08 names a CAPTCHA, so recommended:
   **approve Turnstile**, loaded only on those two forms.
4. **Account deletion and comments** (before C2). Either delete the reader's comments, or keep
   approved comments anonymised ("A former reader"). ROADMAP lists this as the owner's
   decision.
5. **Migrations** (C2, C4 and C5 may need them: avatar media role, export function, limiter
   table). Each is written, reviewed and CI-tested; you apply it.

## Owner involvement during the phase

- **C1:** one live sign-up on the dev project with your own test email address. Claude never
  creates or reads accounts on the hosted project.
- **C6:** a short subjective look at the comment and reaction areas. The artistic design is
  still Phase 7.

## Risks

- **Caching:** signed-in state must not make work pages dynamic. Mitigation: islands, and a
  verified Cache-Control header in E2E.
- **Email rate limits** on the hosted project during the live check (decision 2).
- **Spam before Turnstile:** pre-moderation already holds every comment, so nothing reaches
  readers unmoderated.
