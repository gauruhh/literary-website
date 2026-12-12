# Phase 5 (readers and community): implementation plan

Status: **Phase 5 accepted by the owner 2026-12-13 for its implemented, automatically verified scope** (`docs/status/2026-12-12-phase-5-acceptance-report.md`); the Firefox journey-3 finding (7), the hosted checks (C1, C7 positive path, OI-40) and every pre-launch gate remain open and are not passed. Plan approved 2026-12-10, with the revised comment policy below (post-moderation). Phase 4 was approved as complete on 2026-12-10. **C1 complete 2026-12-10** (CI 48497887726; Admin auth 48497887759, 103/103, the reader-account journey with real emails through Mailpit); **accepted by the owner 2026-12-10**; hosted acceptance (email settings, templates, URLs, one live sign-up and reset) outstanding with the owner (`docs/runbooks/phase-5-c1-live-check.md`). **C2a complete 2026-12-10** (Admin auth 48539268644 and 48542325909, 104/104; CI 48539268371, 256 E2E): display name, language and theme, JSON export, own-account deletion. Verified end to end:

**Update 2026-12-11:** migration 13 applied by the owner 2026-12-10 and verified read-only; post-migration Backup 48551719879 (originals) verified (hosted completion record: `docs/runbooks/apply-migration-13.md`). C3 and C4 implemented; their CI verification found and fixed an ambiguous embed (PGRST201) and is in progress; the V1 font limit on Nepali work pages needs an owner decision (ROADMAP OI-41). C7 proposed.
- deletion needs the password (a wrong one is refused) and an explicit confirmation;
- it removes the avatar file, then nothing of the reader remains (auth user, sessions, profile, settings, comments, reactions, reports, limiter events, avatar objects);
- the old refresh token stops working and sign-in fails;
- a refreshed token keeps the original password-sign-in time.

**Status 2026-12-12:** C2b (avatar upload) and FR-18 (theme and language per account) implemented and verified in Chromium and WebKit (Admin auth 48819167938: 119 passed, C2 included); Firefox C2 open (`docs/security/phase-5-review.md` finding 7; a manual check in a released Firefox is a pre-launch gate). **Migration 13** (`20261211120000_reader_engagement`, C2/C4/C5 database part) security-reviewed (`docs/security/phase-5-migration-13-review.md`), approved by the owner 2026-12-10, **applied by the owner and hosted-verified 2026-12-10** (`docs/runbooks/apply-migration-13.md`; pre-migration Backup 48504453484, post-migration Backup 48551719879). C1 hosted acceptance outstanding (`docs/runbooks/phase-5-c1-live-check.md`). C7 next, database work only after the owner's approval and security amendments.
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
| C4 | Comments and moderation | Post-moderated plain-text comments (section "Revised comment policy"): public at once for email-verified readers after the database checks; edit and delete your own, with a localised "Edited" mark; reports. Administrator view: reported and recent comments; hide, remove, mark spam, restore; all audited. **Immediate publication is enabled only together with the C5 database limits**: C4 and C5 ship their database part as one migration, and the comment form goes live only after it is applied | FR-15, SR-13; journey 6 |
| C5 | Abuse protection | OI-21: limits enforced **in the database**, so direct API requests cannot skip them: comments and edits per minute and per day, links per comment, identical repeats; reactions as today. The limiter counts attempts in its own table (not existing rows), so delete-and-repost cannot reset it. Server actions add zod validation, a honeypot and friendly errors. Turnstile on sign-up and comment: approved in principle, **activated only after the review in owner decision 2** | SR-08, ST-13, OI-21 |
| C6 | Verification and review | Journeys 3 and 6 in Chromium, WebKit and Firefox; ST-05, ST-06, ST-11 and ST-13; axe on every new page; cache headers of work pages with signed-in readers; performance limits unchanged on reading pages; Phase 5 security review | Phase 5 AC |
| C7 | Protected literary works (owner requirement 2026-12-11; **approved 2026-12-12, implemented; migration 14 applied and hosted-verified 2026-12-12**) | Every published work stays in the catalogue; public or protected (signed-in, email-verified account plus the work's own access key). Enforced in the database (one access rule for text, chapters, manga, media, comments and reactions), bcrypt key hashes, account-bound grants invalidated by key changes, per-account and per-work limits, no protected content in shared caches, metadata, sitemap, search or exports. Plan, security design and decisions D1–D10: `docs/plans/phase-5-c7-protected-works.md` | Owner requirement 2026-12-11 |

## Owner decisions (2026-12-10)

1. **Email:** keep the built-in auth email service during development. The production SMTP
   provider is chosen at the pre-launch checkpoint (a release gate). Its rate limits mean the
   C1 live check uses a single sign-up.
2. **Turnstile:** approved in principle. Before activation (C5) Claude presents, for the
   owner's approval: the account setup (a free Cloudflare account, created by the owner), any
   package (preferred: none; the official script loaded only on the two forms), the CSP change,
   server-side token verification, the secret's storage, privacy wording and cost (none
   expected). Until activation the honeypot and the database limits protect the forms.
3. **Account deletion:** the reader's comments are deleted with the account, after genuine
   password re-authentication. Design, keeping the service-role key out of every reader route
   (CLAUDE.md rule 3): a `private` SECURITY DEFINER function that deletes only the caller's
   own `auth.users` row (`auth.uid()`, never a parameter), refuses administrators, and is
   reached through an invoker wrapper; the cascade removes profile, settings, comments,
   reactions and reports. The action then removes the avatar file (Storage policy: own folder)
   and signs the reader out. Deleting the user ends its refresh sessions; an access token
   already issued elsewhere can only write rows that need the profile, so it fails.
4. **Comments: post-moderation** (revised 2026-12-10, supersedes pre-moderation and
   approved-comment immutability; ADR-018 revised). See below.

## Revised comment policy (owner, 2026-12-10)

**Readers.** Email-verified readers comment; a comment is public as soon as it passes the
checks. They edit and delete their own public comments; an edit passes the same checks and
shows a localised "Edited" mark. They report comments. Visitors read public comments and
cannot comment. Account deletion removes the reader's comments.

**Administrator.** Hide, remove (delete), mark spam, restore a hidden or spam comment, review
reports, with every action audited (existing `comment.moderated` audit trigger, extended to
deletions by the administrator).

**Database design (one migration with C5's limits, reviewed and CI-tested before the owner
applies it):**
- Insert trigger: author forced to `auth.uid()`, status forced to `approved` for readers
  (today: `pending`), email verification checked against `auth.users.email_confirmed_at`
  (a definer helper), comments enabled on a public work, chapter belongs to the work, and the
  C5 limits.
- Update policy: a reader may update only their own **`approved`** comment, and the trigger
  allows only the text to change (sets `edited_at`, counts towards the edit limit). Hidden,
  spam and pending rows are not updatable by readers, so **editing can never restore a
  moderated comment**; status changes stay administrator-only (aal2).
- Existing rows: nothing is published. Legacy `pending` comments stay private (visible to
  their author and the administrator) until the administrator decides; hidden and spam stay
  as they are. The hosted dev project currently has no comments (to be re-checked read-only
  before application).
- Counters: `comments_count` already follows status changes (approve, hide, restore, delete);
  pgTAP checks exact totals through every transition.
- Replies (one level) only to public comments; a hidden parent's replies stay as they are.
- Reports: on public comments only, once per reader; the administrator resolves them.

**Security points tested (C6):** reader and administrator separation; moderation bypass by
direct requests (ST-05); stored XSS (comments rendered as text only, ST-11); spam limits
(ST-13); counter integrity; no personalised data in shared caches (signed-in state only in
client islands or `no-store` responses); no account enumeration (sign-up, sign-in and reset
give the same answer whether or not the address exists); genuine password re-authentication
before deletion.

## Clarifications (owner, 2026-12-11)

- **Turnstile:** the complete review (`docs/security/turnstile-review.md`) comes before any
  activation. **Scope conflict for the owner's decision:** this plan (decision 2) names sign-up
  and the comment form; the review recommends sign-up (and reset, if abuse appears), not
  comments (every comment already needs a confirmed account and passes the database limits).
  Enabling CAPTCHA in Supabase Auth applies to every password sign-in, including the
  administrator's, so activation must keep **administrator sign-in compatible**: the widget on
  `/admin/login`, Cloudflare's test keys in CI, and TOTP unchanged.
- **Avatars (C2b):** optional; at most 1 MiB uploaded; JPEG, PNG or WebP only; re-encoded on the
  server with the existing `sharp` (metadata stripped, fixed small size, WebP) before storage in
  the reader's own `avatars/{id}/` folder; never shown on reading pages from a third-party
  origin (NFR-11); removed with the account.
- **FR-18 and language:** FR-18 covers the **theme**: per device, and per account when signed
  in. Resolution, implemented in C2:
  - at sign-in, the account's theme is applied in that browser;
  - while signed in, the header's theme switch also saves to the account.
  
  The **interface language** follows the address (FR-19, ADR-017):
  - the account's language preference applies at sign-in (the destination opens in that
    language) and on the account page;
  - a new account's preference is the language used at sign-up (set when the email is
    confirmed), so English readers are not sent to Nepali;
  - a remembered language for visitors stays after V1 (OI-11).
- **Screen readers (release gate, reconciled):** NVDA with Chrome or Firefox on Windows, TalkBack
  with Chrome on Android, VoiceOver with Safari on iPhone (ROADMAP OI-09, Phase 8). Before
  launch, not blocking Phase 5.
- **Cross-browser:** journeys 3 and 6 in Chromium, WebKit and Firefox stay a Phase 5 acceptance
  criterion (C6). The authenticated suite runs Chromium only today, so C6 adds the other two
  engines for these journeys.
- **TBT** stays a tracked diagnostic (200 ms reference), not a V1 gate. Enforced: LCP, CLS, JS
  and fonts. Fonts: 205 KB, and 230 KB on Nepali work pages only (OI-41, owner 2026-12-12;
  Devanagari subsetting is Phase 7 work).
- **Turnstile (owner, 2026-12-12): deferred to pre-launch.** Not activated in Phase 5; the
  database limits, validation, email verification and the other abuse controls stay as built.
  The review (`docs/security/turnstile-review.md`) remains an outstanding release decision.

## Still to decide (later, not blocking C1)

- **Migrations:** C2, C4 and C5 may need them (avatar media role, export function, limiter
  table). Each is written, reviewed and CI-tested; the owner applies it.
- **Production email provider:** at the pre-launch checkpoint.

## Owner involvement during the phase

- **C1:** one live sign-up on the dev project with your own test email address. Claude never
  creates or reads accounts on the hosted project.
- **Migrations:** applying the Phase 5 migration(s) after review.
- **C6:** a short subjective look at the comment and reaction areas is optional (acceptance is
  delegated). The artistic design is still Phase 7.

## Risks

- **Caching:** signed-in state must not make work pages dynamic. Mitigation: islands, and a
  verified Cache-Control header in E2E.
- **Email rate limits** on the hosted project during the live check (owner decision 1).
- **Spam with post-moderation:** comments are public at once, so the database limits must be
  live before the comment form is (C4 and C5 ship together); reports and the administrator
  view handle what gets through. Turnstile adds friction after its review.
