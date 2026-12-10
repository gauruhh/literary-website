# Phase 5 (readers and community): implementation plan

Status: **for the owner's review before implementation** (prepared 2026-12-10; owner decisions of 2026-12-10 incorporated, section "Owner decisions"). Phase 4 verification was accepted by the owner on 2026-12-10.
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
| C1 | Reader accounts | Sign-up (email and password, the 12-character rule), email verification through the built-in auth email service (owner decision 1), sign-in, sign-out, password reset; the reader stays aal1. A signed-in header island. Admin routes stay closed to readers (existing gate) | FR-12; journey 3, first half |
| C2 | Profile and data rights | Display name, optional avatar (existing media pipeline, image only, size-limited), preferred language and theme (FR-18: per account when signed in). Self-service data export (JSON) and account deletion: an explicit confirmation step (re-entering the password), then deletion of the account, profile, comments, reactions and reports (owner decision 3: comments are deleted; existing `on delete cascade` foreign keys, verified by pgTAP and E2E that nothing of the reader remains, approved comments and counters included), and removal of the avatar file | FR-13, NFR-08 |
| C3 | Reactions | Five reactions per work (owner's provisional labels), one of each kind per reader. Counts from `work_engagement`, cached and tagged. Your own reactions in a client island | FR-14 |
| C4 | Comments and moderation | Plain-text comments, all held for approval; your own pending comments visible only to you, marked "awaiting approval", and **editable (and deletable) until approved** (owner decision 4; already enforced by RLS and the update trigger: only the text of your own pending comment can change, and approved text never changes). Moderation queue (approve, hide, spam), audited; pending count on the dashboard. Reports of approved comments | FR-15, SR-13; journey 6 |
| C5 | Abuse protection | OI-21: a server-side limiter in the comment and reaction actions (Postgres, ADR-011). Honeypot field. Turnstile on sign-up and comment: approved in principle, **activated only after the review in owner decision 2** | SR-08, ST-13, OI-21 |
| C6 | Verification and review | Journeys 3 and 6 in Chromium, WebKit and Firefox; ST-05, ST-06, ST-11 and ST-13; axe on every new page; cache headers of work pages with signed-in readers; performance limits unchanged on reading pages; Phase 5 security review | Phase 5 AC |

## Owner decisions (2026-12-10)

1. **Email:** keep the built-in auth email service during development. The production SMTP
   provider is chosen at the pre-launch checkpoint (recorded as a launch gate). Its rate limits
   mean the C1 live check uses a single sign-up.
2. **Turnstile:** approved in principle. Before activation (C5) Claude presents, for the
   owner's approval: the account setup (a free Cloudflare account, created by the owner), any
   package (preferred: none; the official script loaded only on the two forms), the CSP change,
   server-side token verification, the secret's storage, privacy wording and cost (none
   expected). Until activation the honeypot, the limiter and pre-moderation protect the forms.
3. **Account deletion:** the reader's comments are deleted with the account, after an explicit
   confirmation step. Preferred design, keeping the service-role key out of every reader
   route (CLAUDE.md rule 3): a `private` SECURITY DEFINER function that deletes only the
   caller's own `auth.users` row (`auth.uid()`, never a parameter), with a public invoker
   wrapper and pgTAP tests. It needs a migration, reviewed before the owner applies it.
4. **Moderation:** unchanged, every comment is held for approval (ADR-018). Readers can view and
   edit their own pending comments before approval.

## Still to decide (later, not blocking C1)

- **Migrations:** C2, C4 and C5 may need them (avatar media role, export function, limiter
  table). Each is written, reviewed and CI-tested; the owner applies it.
- **Production email provider:** at the pre-launch checkpoint.

## Owner involvement during the phase

- **C1:** one live sign-up on the dev project with your own test email address. Claude never
  creates or reads accounts on the hosted project.
- **C6:** a short subjective look at the comment and reaction areas. The artistic design is
  still Phase 7.

## Risks

- **Caching:** signed-in state must not make work pages dynamic. Mitigation: islands, and a
  verified Cache-Control header in E2E.
- **Email rate limits** on the hosted project during the live check (owner decision 1).
- **Spam before Turnstile:** pre-moderation already holds every comment, so nothing reaches
  readers unmoderated.
