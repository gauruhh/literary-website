# Review: Cloudflare Turnstile (Phase 5 C5, owner decision 2)

Status: **decided by the owner on 2026-12-30 (E5): not used at launch.** Nothing is activated, no account was made, and
it no longer blocks the launch. When to look again: section 6. Until then Turnstile stays approved in principle only. It
needs the owner's decision before any account, key or code is added (no new external account,
paid service or unnecessary dependency without approval). Prepared 2026-12-10 from Cloudflare's
and Supabase's current documentation (sources at the end).

## 1. What already protects the site without it

| Threat | Protection today (tested in CI) |
|---|---|
| Mass sign-ups | Supabase Auth: email confirmation required; sign-up and email-sending rate limits; honeypot field; the same answer for every address (no enumeration) |
| Password guessing | Auth's sign-in rate limit; 12-character password rule; the administrator also needs TOTP (aal2) |
| Comment and reaction spam | Only signed-in, **email-verified** readers; database limits that direct API calls cannot skip (comments 5/min and 50/day, edits 10/min and 100/day, reactions 30/min and 300/day); no repeats within a day; at most two links; honeypot; post-moderation (hide, spam, remove, all audited) |

Turnstile would add a check that a **browser with a person** is present. That mostly matters
against scripted sign-ups that use many real email addresses. The other layers cover comments
already, because every comment needs a confirmed account.

## 2. Cost

- Free. Managed mode is unlimited on the free plan; up to 20 widgets and 10 hostnames per widget.
- **But it needs a Cloudflare account**, which is a new external account and needs the owner's
  approval. No payment details are needed for the free plan.

## 3. Privacy

- Cloudflare processes the visitor's IP address and browser signals to decide. Cloudflare
  states it does not use them for tracking or advertising and that Turnstile meets GDPR,
  ePrivacy and CCPA requirements.
- By default Turnstile returns a one-time **token, not a cookie**. Pre-clearance (a
  `cf_clearance` cookie) must stay **off**.
- **The privacy notice must name Cloudflare** as a processor for the forms that use it.
- Recommended scope: **only the sign-up form** (and, if abuse appears, password reset). Never on
  reading pages, so reading stays free of third-party requests.

## 4. Security and integration

- **No new dependency.** Load Cloudflare's `api.js` directly with the account pages' per-request
  CSP nonce and render explicitly; no React wrapper package.
- **CSP on the account pages:** the script loads under the existing nonce (`strict-dynamic`
  carries it to Turnstile's own resources), and `frame-src` changes from `'none'` to
  `https://challenges.cloudflare.com`. Reading pages and the admin area are unchanged.
- **Verification is done by Supabase Auth.** With CAPTCHA protection on in Auth settings, Auth
  checks the `captchaToken` itself, and our server needs no Turnstile secret.
- **Important side effect:** Auth then requires a token for **sign-in, sign-up and password
  reset alike**, including the administrator's sign-in. Activation therefore also needs:
  - the widget on `/admin/login`;
  - Cloudflare's official test keys in the local stack and CI, which always pass, so the E2E
    suites keep running.
- Tokens are single use: the widget is reset after every attempt.
- **Accessibility:** managed mode is usually non-interactive. When it shows a challenge, the
  widget is keyboard and screen-reader operable (to be verified in the NVDA/TalkBack pass). A
  failed check must give a localised message and a retry, never a dead end.
- **Failure mode:** if Cloudflare is unreachable, sign-up and sign-in fail. This is fail-closed,
  as Auth enforces it. It is acceptable for sign-up; for the administrator's sign-in it is a new
  availability dependency.

## 5. Recommendation

1. **Do not activate for V1 development.** The layers in section 1 cover the current risks.
2. **Decide at the pre-launch checkpoint**, together with the production email provider, from
   real signals: sign-up volume, unconfirmed accounts and Auth rate-limit hits.
3. If activated: free plan, managed mode, pre-clearance off, through Supabase Auth's CAPTCHA
   setting, with the widget on sign-up, sign-in (reader and admin) and reset. Add a privacy-notice
   entry, Cloudflare's test keys in CI, and the CSP change on account pages only. This is about
   half a day of work plus E2E.
4. Not on comments: every comment already requires a confirmed account and passes the database
   limits.

Owner decisions needed if it is ever activated (the first one is answered: not at launch):
1. activate now, at pre-launch, or not at all;
2. the scope: the Phase 5 plan's decision 2 names sign-up **and the comment form**; this review
   recommends sign-up (and reset if needed) without comments. If comments are kept in scope, the
   comment action would verify the token on the server (`siteverify`, a secret stored as an
   environment variable on the server only); that is the only case needing our own secret.

## 6. When additional verification may become necessary (owner, 2026-12-30, E5)

What protects the site stays as it is: confirmed addresses, the age question, the limits in the database and at the
login service, the hidden field, the limit for guests' help requests, one answer for every address, and reports. Look at
these numbers monthly after the launch, and after anything strange:

| Sign | Where to see it | Look again when |
|---|---|---|
| Registrations that nobody confirms | Supabase → Authentication → Users; `unconfirmed` in `private.retention_due()` | More than 20 in a day, or more than half of a month's registrations |
| Confirmation emails that bounce, or complaints | The email provider's dashboard | Bounces above 4 %, or any complaint about unwanted emails |
| The limits of the login service are reached | Supabase → Logs → Auth, answers 429 | On two days in a week |
| Comments by accounts less than a day old | Studio → Moderation, signs of unusual activity | More than 5 a week that you remove as spam |
| Help requests by guests that are never confirmed | `support_unconfirmed` in `private.retention_due()` | More than 20 in a day |

The numbers are a starting point chosen by Claude, not a measured limit. **First** lower the limits of the login service
in Supabase; that costs nothing and shares no data. Only if that is not enough decide about Turnstile, for the
registration form first. It would add Cloudflare to the policy, and a privacy question for the professional review.

## Sources

- [Cloudflare Turnstile plans](https://developers.cloudflare.com/turnstile/plans/)
- [Turnstile is free for everyone (Cloudflare blog)](https://blog.cloudflare.com/turnstile-ga/)
- [Turnstile and Content Security Policy](https://developers.cloudflare.com/turnstile/reference/content-security-policy/)
- [Clearance (pre-clearance cookie)](https://developers.cloudflare.com/cloudflare-challenges/concepts/clearance/)
- [Supabase: Enable CAPTCHA protection](https://supabase.com/docs/guides/auth/auth-captcha)
