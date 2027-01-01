# Runbook: administrator sign-in and two-factor authentication (owner)

> Phase 3, milestone 1. The admin area is at `/admin` (English-only, never indexed or cached).
> Admin rights need the `admin` role **and** a TOTP-verified (aal2) session. Postgres RLS
> enforces this; the pages only route you to the right step.

## 1. One-time local set-up (development project)
1. Copy `.env.example` to `.env.local` (it is git-ignored) and fill in:
   - `NEXT_PUBLIC_SITE_URL=http://localhost:3000`
   - `NEXT_PUBLIC_SUPABASE_URL`: Dashboard → Project Settings → Data API → Project URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Dashboard → Project Settings → API Keys → the
     **publishable** key (`sb_publishable_…`). Never a secret or service-role key; the app
     refuses them.
2. Start the app with the production build (lighter on the laptop than `npm run dev` once
   built):
   ```powershell
   npm run build
   npm run start        # http://localhost:3000
   ```

## 2. Enrol your authenticator (first sign-in)
Do this promptly: until a factor is verified, anyone with your password could enrol one. After
enrolment, a second factor can only be replaced through the Supabase dashboard (§5).

1. Install an authenticator app on your phone (any TOTP app: e.g. Aegis, 2FAS, Google
   Authenticator, Microsoft Authenticator, 1Password).
2. Open `http://localhost:3000/admin` → you are sent to **Sign in**. Use the admin account
   created in the Phase 2 runbook.
3. You land on **Set up two-factor authentication** → **Set up authenticator**.
4. Scan the QR code (or type the setup key). The account appears as "Gauruh admin". (An
   account set up before 2027-01-01 keeps its old name, "Untitled admin", in the app; its codes stay valid.
   Most apps let you rename it.)
5. Enter the 6-digit code → **Verify and finish** → the **Dashboard** opens.
6. Store a backup: keep the setup key in your password manager or on paper in a safe place.
   It is shown only once. Without the app or the key, recovery needs the dashboard (§5).

## 3. What the dashboard should show
| Row | Expected |
|---|---|
| Administrator role (database) | confirmed |
| Assurance level | aal2 (two-factor verified) |
| Role claim in access token | admin |
| Sign-in methods | password, totp |
| Recent activity | `role.insert` on `user_roles` (your Phase 2 role grant) |

Then **Sign out**, sign in again and confirm you are asked for a code (not a new set-up), that
a wrong code is refused, and that the current code opens the dashboard.

## 4. Claude's read-only verification afterwards
Claude checks through the read-only MCP, without copying personal data out:
- `auth.mfa_factors`: exactly one **verified** TOTP factor for the admin account, no leftovers;
- `auth.sessions`: your latest session reached **aal2**;
- `public.audit_log` and `public.user_roles` unchanged (one admin row);
- security and performance advisors: nothing new beyond the accepted OI-23 and OI-24.

## 5. Lost phone or authenticator (recovery)
1. Supabase Dashboard → Authentication → Users → your user → **MFA factors** → delete the
   factor. (This needs your Supabase account, which has its own 2FA: enable it.)
2. Sign in at `/admin` again and enrol a new authenticator (§2).
3. Tell Claude, so the change can be checked read-only and noted.

## 6. Troubleshooting
| Symptom | Cause / fix |
|---|---|
| "Sign-in failed…" | Wrong email/password, unconfirmed email, or not the admin account. The message is deliberately the same for all. |
| "Too many attempts…" | Supabase Auth rate limit. Wait a few minutes. |
| "That code didn't work…" | Phone clock drift: set the time automatically. Use the newest code; each code works once. |
| "This account doesn't have administrator access." | Signed in, but the `admin` role is missing (or was revoked). Check `public.user_roles` (Phase 2 runbook §4). |
| Page says Supabase is not configured | `.env.local` is missing or incomplete; rebuild after changing it (`NEXT_PUBLIC_*` values are built in). |
