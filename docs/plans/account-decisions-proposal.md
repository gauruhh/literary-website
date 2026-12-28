# Proposal: warnings, pauses and suspensions of reader accounts

Date: 2026-12-28 · **Superseded the same day** by the owner's
four batches: built locally as migration 24 (not applied), with five levels and appeals
(`docs/plans/four-batches-design.md`, section 5). Kept for the reasons it gives.

## What exists and what does not

- Exists: hiding, removing, marking as spam and restoring single comments; reports; limits on how often a reader may
  comment or react.
- Built in the review of 2026-12-28: the four notices a reader would see (`src/features/moderation-notice`), shown only in
  the test preview with made-up examples. The help page is public, so a decision can be questioned while signed out.
- Missing: no table keeps a decision, nothing stops a reader from commenting, reacting or signing in, and the Author Studio
  has no control for it. The policies already describe these measures, so today they could only be carried out by hand in
  Supabase.

## Rules to keep

- The author decides each case. No points, no strikes, no automatic measure.
- Every decision has a kind, a written reason, a beginning and, except a permanent one, an end. It stops by itself at its
  end; nothing has to run for that.
- The database enforces it. A hidden button is not enforcement.
- The author's own account can never be restricted.

| Kind | Lasts | Reader may | Reader may not |
|---|---|---|---|
| `warning` | until seen | everything | nothing |
| `commentsPaused` | 7 days | read, react, manage the account | write, edit or answer comments |
| `restricted` | 30 days | read, ask for a review, take a copy of the data, delete the account | comment, react, open new protected works |
| `suspended` | no end | ask for a review while signed out, ask for a copy or deletion through Help | sign in to use the site |

## One migration, after 17 to 20

1. `private.account_decisions`: `id`, `user_id` (references `auth.users`, on delete cascade), `kind`, `reason` (1 to 1,000
   characters), `decided_by`, `decided_at`, `until`, `lifted_at`, `seen_at`. RLS on, no direct privileges.
2. `private.holds(p_kinds text[])`: whether the caller has a decision of these kinds that is neither lifted nor over.
   `security definer`, empty `search_path`, index on `(user_id, until)`.
3. `private.can_comment_on` and the reaction policy ask it too, so both the insert rule and the edit rule refuse. Reading
   stays as it is, except protected works for `restricted` and `suspended`.
4. `public.my_account_decision()` for the reader: kind, reason, dates. Never who decided.
5. `public.decide_account(...)` and `public.lift_account_decision(...)` for the administrator at `aal2`, with a record in
   `audit_log` (who, which kind, when; not the text).
6. pgTAP tests, positive and negative, for each kind: before, during, after its end, lifted, another reader, a guest, the
   administrator without the second factor.

For `suspended`, the server closes the running sessions as well (`auth.admin.signOut`, or a ban with an end date). That
needs the service key in the Studio's server code only, never in a reader's route. An access token already given out works
until it runs out, so rules 2 and 3 must hold on their own.

## On the site

- The notice goes above the account page and the comment form, from `my_account_decision()`.
- The sign-in page shows the suspension notice instead of the general message **only after the password was right**, so
  nobody can ask whether an address is suspended.
- The Author Studio needs a small form beside a reported comment: kind, reason, a preview of the notice, and Lift. The
  Studio was to stay unchanged in this review; its design needs the owner's approval.

## Questions for the owner

1. Build this before launch, or launch with comment moderation only and correct the policy text accordingly?
2. May a restricted reader keep the protected works they had opened? The table above says: no new ones.
3. After an account is deleted, the decision disappears with it and the person can register again. Is that acceptable? The
   alternative is to keep a fingerprint of the address, which the privacy policy would have to say.
