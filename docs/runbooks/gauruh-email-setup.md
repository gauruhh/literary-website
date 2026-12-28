# Runbook: Gauruh emails and the contact page

What the owner sets up outside the code. Nothing here has been done on the hosted project: Claude changed no provider,
sender or account setting, and sent no email (2026-12-28).

## 1. The two account emails (Supabase)

The site's own files: `supabase/templates/confirmation.html` (registration) and `supabase/templates/recovery.html`
(password reset). Both are written by `node scripts/email-templates.mjs`; never edit them by hand. The local test
database uses them already. The hosted project needs a copy:

1. Supabase dashboard → **Authentication** → **Email Templates**.
2. **Confirm signup:** subject `इमेल पुष्टि गर्नुहोस् · Confirm your email`; paste the whole of `confirmation.html`.
3. **Reset password:** subject `पासवर्ड रिसेट · Reset your password`; paste the whole of `recovery.html`.
4. **Authentication → SMTP settings:** sender name `Gauruh`. A real sender address needs an email provider and a domain
   (a launch gate; the built-in sender is for tests only).
5. **URL configuration:** the Site URL must be the site's real address. The emails take their link and the small smiley
   from it (`/auth/confirm`, `/brand/gauruh-smiley.png`). The smiley therefore appears only once the site is public;
   without it the email is complete, because the name is written as text.

Then register once with a test address in each language and reset its password (`phase-5-c1-live-check.md`).

- The language follows the language in which the reader registered; without one, it is Nepali.
- **Each January:** run `node scripts/email-templates.mjs` and paste both files again, for the year in the last line.
  Supabase's templates cannot work out the year.

## 2. The contact page

Messages go from the site's server to an email provider, and from there to the contact address the owner approved. There
is no inbox in the Studio, and nothing is stored in the database or written to a log. Until all four settings exist, the
page says that messages cannot be sent yet and the form is switched off.

**For signed-in readers only (owner, 2026-12-28).** Guests see the Contact page with the sign-in prompt in the form's
place. The name and address in a message are the account's, confirmed by Supabase for every message; whatever a form
says about its sender is ignored. If the sign-in ends while someone is writing, their words stay in the form.

| Setting (server only) | What it is |
|---|---|
| `CONTACT_API_URL` | The provider's sending address. The request has the form of Resend's (`https://api.resend.com/emails`); another provider needs a small change in `src/lib/mail/contact-mail.ts` |
| `CONTACT_API_KEY` | A key that may only send |
| `CONTACT_FROM` | The approved sender, for example `Gauruh <name@the-site's-domain>` |
| `CONTACT_TO` | The owner's contact address. **Never commit it or write it in a document** |

Set them in the hosting platform's private settings and restart the site: they are read for every request.
Choosing a provider, its plan and its sender is the owner's decision; nothing has been bought or registered.

**Step by step, with Resend** (its rules read on 2026-12-28; check them again before starting):

1. Open an account **with the contact address the owner approved**. The free plan then allowed 100 emails a day, 3,000 a
   month and 3 domains.
2. Make an API key that may only send.
3. **First test, without a domain:** the provider's test sender (`onboarding@resend.dev`) may write only to the address of
   the account itself, which is this contact address. Put the four settings into the private `.env.local` on the laptop,
   restart the site, and send one message. For a private test only, never for the public site.
4. **For the public site:** a domain the owner has. Add it at the provider, copy the DNS records it shows (SPF and DKIM)
   to the domain's DNS, wait until it is verified, then use a sender at that domain. A gmail.com address cannot be the
   sender; it is only where the messages arrive.
5. The same domain and provider can also carry the account emails (section 1, SMTP settings).

**Protection:** a hidden field for scripts, length limits (name 100, message 5,000 characters), at most 5 messages an
hour from one reader and 30 in all. The limit is kept in the server's memory: it starts again after a restart and is
not shared between servers. **Phase 8:** the hosting platform's own limit for `POST` requests to `/ne/contact` and
`/en/contact`, and `ANALYTICS_CLIENT_IP_HEADER`, which also limits by visitor.

**Test after the settings exist:** send one message to yourself in each language; answer it, and check that the answer
goes to the address of the account that wrote; check that nothing of the message is in the hosting log.

**The site's own emails (2026-12-28, batches 2 to 4).** The same provider, key and sender also carry the emails about
replies, account decisions, policy changes and help requests; the notice to you about a new help request or an appeal goes
to `CONTACT_TO` and says only the number and the subject. They need migrations 21 to 26 and `SITE_SERVER_KEY`
(`docs/runbooks/regular-jobs.md`). Help requests are no longer emails: they are answered in the Author Studio, under
Support. A guest's address is **not confirmed** by asking for help: before you change, disclose or delete anything for
someone, let them prove that the address is theirs.

- Provider allowance (Resend's free plan, checked 2026-12-28: 100 a day, 3,000 a month). An announcement of new policies
  is one email to every reader. The queue tries each email six times within about 15 hours and then gives up on it, so with
  more than about 90 readers that plan would leave some without the email. The notice in the account is there in any case.
  Before the first announcement to more readers than that: a larger plan, or a longer queue (a small change).
- Each email exists as HTML and as plain text, in the reader's own language (Account → Preferences). A guest gets the
  language of the page.
- Emails about replies carry the one-press unsubscribe that mailbox providers ask for.

**Keeping messages:** the privacy policy says 12 months after a matter is settled. For contact messages, nothing deletes them for you: go
through the inbox, its sent and deleted mail, and the provider's own message log.

## 3. The author's four pages elsewhere

The icons are on every page for everyone; only signed-in readers get further (owner, 2026-12-28). They lead to
`/go/facebook`, `/go/x`, `/go/whatsapp` and `/go/instagram`, which ask Supabase who is asking and then redirect. The
addresses are private settings of the server. **Never commit them or write them in a document: the repository is public.**

| Setting (server only) | Accepted form |
|---|---|
| `SOCIAL_FACEBOOK_URL` | `https://www.facebook.com/<name>` or `https://www.facebook.com/share/<code>/` |
| `SOCIAL_X_URL` | `https://x.com/<name>` |
| `SOCIAL_WHATSAPP_URL` | `https://www.whatsapp.com/channel/<code>`; never a phone number, a chat or a group |
| `SOCIAL_INSTAGRAM_URL` | `https://www.instagram.com/<name>/` |

Anything else, also an address with a query, is refused: a signed-in reader then reads "This link is not available
yet". They are read for every request, so a change needs a restart but no new build. On the owner's laptop they are in
`.env.local`. **Before launch, put the four into the hosting platform's private settings.**

Checked on 2026-12-28 in a browser that was signed in nowhere: the Facebook profile, the Instagram profile and the
WhatsApp channel open. The Facebook setting is the profile's direct address, which Facebook itself names as the official
one of the sharing link the owner supplied. X confirms that the account exists, but its page refuses automated browsers.
