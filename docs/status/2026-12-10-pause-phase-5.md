# Pause: Phase 5, during C1 verification (2026-12-10)

Paused at the owner's request. Nothing unfinished is in the working tree. No migration is
written or applied for Phase 5 yet.

## State

- **Phase 4:** approved as complete by the owner (2026-12-10); migration 12 applied and
  verified; post-migration Backup 48482291147. OI-40 (hosted positive-path media check) is a
  tracked release gate.
- **Phase 5:** plan approved with post-moderated comments (ADR-018 revised); docs updated in
  862d2f0.
- **C1 (reader accounts):** implemented and pushed in commit `feat(accounts): reader sign-up…`
  (after 862d2f0):
  - account pages `/{ne,en}/account/{,sign-in,sign-up,forgot-password,new-password}` in their
    own request-time root layout `src/app/(account)/[locale]/account/` (nonce CSP, no-store,
    noindex via `src/proxy.ts`);
  - `src/features/reader-auth/` (schema, actions, forms, labels), `/auth/confirm` route,
    `supabase/templates/{confirmation,recovery}.html`, config `site_url` 127.0.0.1:3200;
  - header account link (in the Contents menu below `md`); `Account` messages (en, ne);
  - unit tests 335/335 locally; E2E `e2e-auth/reader-account.spec.ts` (Mailpit).
- **CI on that commit:**
  - Database 48485677361 ✅; Repository guard ✅.
  - CI 48485677391 ❌ **only `format:check`**: `supabase/templates/confirmation.html` and
    `recovery.html` are not Prettier-formatted. Build and E2E were skipped because of it.
  - Admin auth 48485677333 ❌ (finished after the pause): 98 passed, 1 failed, 4 not run
    (the rest of `reader-account.spec.ts`, serial). The failure: signing up a second time with
    the same, still unconfirmed address answered "Too many attempts" instead of "Check your
    email". Auth refuses to resend the confirmation that soon (`over_email_send_rate_limit`),
    and the action shows rate limiting as its own message. This is a real (minor) enumeration
    signal, not only a test problem: for sign-up, an email-resend limit must get the same
    "Check your email" answer (keep the separate message for the sign-in and request limits).

## Not started

- The Phase 5 database migration (C2 account deletion, C4 post-moderated comments, C5 database
  limiter). Design is in `docs/plans/phase-5-plan.md` ("Revised comment policy" and owner
  decision 3). Working notes for it: `tests.create_user` in `supabase/tests/000_setup.test.sql`
  must confirm email by default; `040_community` needs rewriting for post-moderation;
  `audit_log.actor_id` has no FK (deleting a user is safe there).
- C1 hosted live check (needs the owner: the same two email templates in the hosted project's
  Authentication → Email Templates, a redirect URL for the local dev server, and one sign-up
  with the owner's own test address). A runbook still has to be written.

## Exact next action on resume

1. `npx prettier --write supabase/templates`, commit (`style:`), push.
2. In `signUp` (`src/features/reader-auth/actions.ts`), answer `over_email_send_rate_limit` with
   `checkEmail`; add a unit test. Commit with step 1, push, and wait (one background
   `gh run watch`) for CI and Admin auth; fix any further genuine failure of
   `reader-account.spec.ts` (four of its tests have not run yet).
3. When green: record C1 complete in ROADMAP/CLAUDE.md, write the C1 hosted live-check
   runbook, then begin the Phase 5 migration (written and CI-tested; the owner applies it).
