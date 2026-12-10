# Runbook: Phase 5 C1 live check, reader accounts on the dev project (owner)

C1 is verified on the local stack in CI (Admin auth, `e2e-auth/reader-account.spec.ts`, real
emails through Mailpit). This check confirms the same flow against the hosted **dev** project
with the built-in email service (owner decision 1). Claude never creates or reads accounts on
the hosted project, so this needs you.

Use your own test address. Use a **new** address that has never had an account here: the
check creates one reader account, which you can delete in C2 (or from the dashboard).

## 1. Dashboard settings (Authentication), once

These match `supabase/config.jsonc` so the hosted project behaves like the tested one. None
of them affects the administrator account, its MFA or its sessions.

1. **Sign In / Providers → Email:**
   - "Confirm email" **on**;
   - "Secure password change" **on**;
   - minimum password length **12**;
   - password requirements: lower and upper case letters and digits.
2. **URL Configuration:**
   - Site URL: `http://localhost:3000` (the email links use it);
   - Redirect URLs: add `http://localhost:3000/**`.
3. **Email Templates:**
   - **Confirm signup:** subject `इमेल पुष्टि गर्नुहोस् · Confirm your email`; message body:
     the whole of `supabase/templates/confirmation.html`.
   - **Reset password:** subject `पासवर्ड रिसेट · Reset your password`; message body: the
     whole of `supabase/templates/recovery.html`.

The built-in email service sends only a few emails per hour. If an email does not arrive,
wait an hour rather than retrying many times.

## 2. The check (about 10 minutes)

Run the site locally against the dev project as usual (`npm run dev`), then:

| # | Step | Expected |
|---|---|---|
| 1 | Open `http://localhost:3000/en/account/sign-up`; enter a display name, your test address and a password that meets the rule | "Check your email…" |
| 2 | Open the confirmation email and its link | You land on your account page with "Your email address is confirmed", your address and display name |
| 3 | Select **Sign out** | Back on the home page; the header's Account link now leads to the sign-in form |
| 4 | On `/ne/account/forgot-password`, enter the test address | "…check your email…" in Nepali |
| 5 | Open the reset email's link; enter a new password twice | "Your password has been changed" |
| 6 | Sign out; sign in with the **old** password, then with the new one | The old one fails; the new one opens the account page |

If something differs, note the step and the message shown (never the password) and send it to
Claude.

## 3. What Claude then verifies (read-only)

- One more profile exists, with no administrator role.
- Counts of works, chapters, revisions, media and audit entries are unchanged.
- The security advisors show nothing new.

## Not part of this check

- Reactions, comments, profile editing, data export and account deletion arrive in C2 to C5
  and need the Phase 5 migration, which you apply separately after its review.
- The production email provider is chosen at the pre-launch checkpoint (a release gate).
