# Runbook: Phase 5 C1 hosted acceptance, reader accounts on the dev project (owner)

C1 was accepted by the owner on 2026-12-10 on its automated evidence (CI 48497887726, Admin auth
48497887759 and 48500915595, 103/103). Those runs cover the whole journey on the local stack with
real emails through Mailpit:
- sign-up, confirmation, sign-in and sign-out;
- the same answer for used addresses;
- reset, with the old password refused;
- the administrator refused at the reader sign-in;
- forged links, headers and the 320 px layout.

**This check covers only what CI cannot:** the hosted project's email settings, templates and
URLs, with the built-in email service. Claude never creates or reads accounts on the hosted
project, so this needs you. About 10 minutes.

Use a **new** test address of your own that has never had an account here. The check creates
one reader account; delete it in C2 (account deletion), or later from the dashboard.

## 1. Dashboard settings (once)

Open <https://supabase.com/dashboard>, then the project **literary-website-dev**, then
**Authentication** in the left sidebar. None of these settings touches the administrator
account, its MFA or its sessions.

### 1a. Sign In / Providers → Email

- **Confirm email:** on.
- **Secure email change:** on (if shown).
- **Secure password change:** on.
- **Minimum password length:** 12.
- **Password requirements:** "Lowercase, uppercase letters and digits".

Select **Save**.

### 1b. URL Configuration

- **Site URL:** `http://localhost:3000` (the address in the email links).
- **Redirect URLs:** add exactly these two entries, and nothing broader. They allow only the
  account pages:
  ```
  http://localhost:3000/ne/account**
  http://localhost:3000/en/account**
  ```

Leave any existing entries as they are. Do not add `http://localhost:3000/**` or `*`. Even an
address that is allowed is checked again by the site: `/auth/confirm` accepts only `/ne/…` or
`/en/…` paths on this site, and a reset link always goes to the new-password form.

### 1c. Emails → Templates

**Confirm signup:**
- Subject: `इमेल पुष्टि गर्नुहोस् · Confirm your email`
- Body: replace everything with the text below. It is the same as
  `supabase/templates/confirmation.html`.

```html
<!-- Sign-up confirmation (Phase 5 C1). Placeholder site name until the owner chooses one. -->
<h2>इमेल ठेगाना पुष्टि गर्नुहोस् · Confirm your email address</h2>
<p>यो ठेगानाबाट खाता बनाउन तलको लिङ्क खोल्नुहोस्। तपाईंले खाता बनाउनुभएको होइन भने यो इमेल बेवास्ता गर्नुहोस्।</p>
<p>
  To finish creating your account, open the link below. If you did not sign up, ignore this email.
</p>
<p>
  <a
    href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup&next={{ .RedirectTo | urlquery }}"
    >पुष्टि गर्नुहोस् · Confirm</a
  >
</p>
```

**Reset password:**
- Subject: `पासवर्ड रिसेट · Reset your password`
- Body: replace everything with the text below. It is the same as
  `supabase/templates/recovery.html`.

```html
<!-- Password reset (Phase 5 C1). Placeholder site name until the owner chooses one. -->
<h2>पासवर्ड रिसेट · Reset your password</h2>
<p>
  नयाँ पासवर्ड रोज्न तलको लिङ्क खोल्नुहोस्। तपाईंले यो माग्नुभएको होइन भने यो इमेल बेवास्ता गर्नुहोस्; तपाईंको पासवर्ड
  परिवर्तन हुँदैन।
</p>
<p>
  To choose a new password, open the link below. If you did not ask for this, ignore this email;
  your password stays the same.
</p>
<p>
  <a
    href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next={{ .RedirectTo | urlquery }}"
    >नयाँ पासवर्ड रोज्नुहोस् · Choose a new password</a
  >
</p>
```

Select **Save** after each template.

The built-in email service sends only a few emails an hour. If an email does not arrive within
a few minutes, check the spam folder, then wait an hour rather than retrying.

## 2. The check

Run the site against the dev project as usual (`npm run dev`), then:

| # | Step | Expected |
|---|---|---|
| 1 | Open `http://localhost:3000/en/account/sign-up`; enter a display name, your test address and a password that meets the rule | "Check your email…" |
| 2 | Open the email: the subject and text are bilingual. Select **Confirm** | Your account page, with "Your email address is confirmed", your address and your display name |
| 3 | Select **Sign out**, then open `http://localhost:3000/ne/account/forgot-password` and enter the test address | The Nepali "check your email" message |
| 4 | Open the reset email and select its link; enter a new password twice | The account page with "Your password has been changed" |

If something differs, send Claude the step number and the message shown, never the password.

## 3. Then Claude verifies (read-only)

- Exactly one more profile exists, and it has no administrator role.
- Works, chapters, revisions, media and audit counts are unchanged.
- The security advisors show nothing new.

## Not part of this check

- Profile, export and account deletion (C2), reactions (C3) and comments (C4) need migration
  13 and come with their own short checks.
- The production email provider is chosen before launch (a release gate). The production Site
  URL and Redirect URLs are set then, for the production domain only.
