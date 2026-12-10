# Security review: Phase 5 migration 13 (`20261211120000_reader_engagement`)

Status: **reviewed; CI green** (Database 48500915569: 12 pgTAP files, 685 tests; Admin auth 48500915595, 103/103). Not applied anywhere but the CI stack.
The owner applies it after this review and its pre-apply checklist (section 5).

## 1. What it changes

| Area | Change |
|---|---|
| Comments, insert | Email-verified readers' comments are `approved` (public) at once, after the checks below (ADR-018 revised 2026-12-10). The policy now requires `status = 'approved'` for readers' rows; the trigger sets it, so it cannot be chosen. |
| Comments, update | Readers update only their **own `approved`** rows (policy), and only `body` (trigger; `status`, owner, work, section, parent refused with 42501). Body changes set `edited_at` (the "Edited" mark). |
| Comments, existing rows | None changed. `pending` rows from the earlier policy stay visible to their author and the administrator only, and can no longer be edited by readers. `hidden` and `spam` rows are untouched. |
| Abuse checks | Same text by the same reader within a day refused; more than two links refused; limits below. |
| Limiter | `private.rate_events` (RLS on, no policies, no grants) and `private.take_rate()` (definer, advisory lock per reader and action). Comments 5/min and 50/day, edits 10/min and 100/day, reactions 30/min and 300/day. Counted on success, so deleting and re-posting cannot reset a limit (OI-21). |
| Moderation audit | New `comment.removed` entry when the administrator deletes another reader's comment (status changes were already audited as `comment.moderated`). |
| Account deletion | `public.delete_own_account()` (invoker) → `private.delete_own_account()` (definer). It deletes `auth.users` where `id = auth.uid()`, with no parameter. It is refused for any account with a role, and refused unless the JWT `amr` has a password sign-in from the last 5 minutes. The cascade removes the profile, settings, comments, reactions, reports and limiter events. Other readers' replies are detached and keep their status. |

## 2. Threats considered

| # | Threat | Mitigation | Test |
|---|---|---|---|
| T1 | Reader publishes a hidden or spam comment by editing it | Update policy admits only own `approved` rows. | 040: "editing cannot make a hidden comment public again", "the author cannot restore a hidden comment" |
| T2 | Reader sets their own status, owner, work or parent through the API | Column grants and the trigger (42501). | 040 ST-05; trigger branch |
| T3 | Old pending comments become public | Insert-only behaviour change; no data update; pending rows are excluded by the update policy. | 040: held comment stays private and uneditable |
| T4 | Unverified address comments with a token obtained some other way | `private.is_email_confirmed()` reads `auth.users.email_confirmed_at`. | 110 |
| T5 | Limiter bypass by deleting, toggling or running requests in parallel | Separate events table, counted on success, advisory lock. | 040 OI-21; 110 reaction toggle |
| T6 | Reader reads or clears limiter events | No grants on the table; only the definer function writes. | 110 privileges |
| T7 | Deleting someone else's account | No parameter; `auth.uid()` only; anon has no execute. | 110 |
| T8 | Deleting the administrator through this function | Refused for any `user_roles` row. | 110 |
| T9 | Stolen older access token deletes an account | Fresh password `amr` (≤ 5 min) required; the C2 action re-authenticates with the password first. | 110 (none and 10-minute-old refused) |
| T10 | Counters drift | Existing counter triggers. | 110 counters; deletion drops counts |
| T11 | Stored XSS | Unchanged: comments are plain text, rendered as React text nodes (CLAUDE.md rule 5). | C4 E2E |
| T12 | Definer function search path hijack | Every new definer pins `search_path = ''`. | 010 schema guards |

## 3. Residual risks

- Limits are per account. Mass account creation is limited by Auth's email confirmation and
  sign-up limits; Turnstile is the C5 option and needs the owner's review before activation.
- The 5-minute re-authentication window relies on the `amr` timestamp in the JWT that Auth
  signs. That is sound, but the action must still call `signInWithPassword` immediately
  before (C2).
- Avatar files are not in the database cascade. The C2 action removes them (service-role
  module, `server-only`, never reachable from reader routes without the caller's verified id).

## 4. CI evidence

Database 48500915569 ✅: pgTAP 12 files and 685 tests (010 guards, 040 rewritten, 110 new), db lint, generated types equal the committed types. CI 48500915555 ✅. Admin auth 48500915595 ✅ (103/103, the local stack with migration 13 applied). File SHA-256 `32a62560…de08ab0`.

## 5. Pre-apply checklist (owner)

`docs/runbooks/apply-migration-13.md`.
