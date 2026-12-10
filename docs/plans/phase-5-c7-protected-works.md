# Phase 5 C7: Protected literary works — technical plan and security design

Status: **proposed for the owner's review (2026-12-11). Not authorised for implementation.**
No code, migration or configuration for C7 exists. Nothing in this plan is implemented or
applied before the owner approves it, including the decisions in section 9.

## 1. The requirement (owner, 2026-12-11)

- Every published work stays visible in the public catalogue, whatever its access level.
- Two published access levels:
  - **public:** anyone reads without an account;
  - **protected:** reading needs a signed-in, email-verified account **and** the work's own
    access key.
- Drafts stay private to the administrator. There are no unlisted works and no members-only
  level.
- **The administrator:**
  - chooses public or protected for each work;
  - sets a unique key per protected work;
  - changes or revokes it, and switches between the levels;
  - invalidates earlier access when the key changes.
- **Readers:**
  - protected works are discoverable by title, cover and the administrator's own description;
  - a visitor is asked to sign in or register;
  - a signed-in reader enters the key;
  - success grants access to that work;
  - reading, comments and reactions on a protected work all need valid access.
- Protection is enforced in the database and on the server, never by a client-side screen only.

## 2. What the current system does (facts that shape the design)

| Area | Today | Consequence for C7 |
|---|---|---|
| Work text | `works.published_doc` sits in the same row as the catalogue fields; RLS is per row, and `anon` may read every column of a published work | Row policies alone cannot show the catalogue fields of a protected work while hiding its text: the text needs column-level control (section 3.3) |
| Chapters and manga | `work_sections` and `manga_pages` are visible when `private.is_work_public` / `is_section_public` hold | These helpers gain the access check |
| Catalogue | Without an excerpt, the catalogue shows **opening lines taken from the text** (`openingLines(published_doc, excerpt)`) | Protected works must show only the author's own description; the catalogue must stop reading `published_doc` for them |
| Search | `works.search_tsv` is built from title, excerpt **and the full text**. No public search page exists yet | A protected work's search vector must exclude the text |
| Media | `/media/<id>` authorises every request with the visitor's own rights (media row under RLS, then Storage RLS), `private, no-cache`, no service role; downloads need `pdf_download_allowed` | Protected media can reuse this path: the visibility rule gains the access check, so database and Storage both enforce it |
| Public pages | Cached as `anon` (`"use cache"`, tags per work); comments and reaction totals are cached per work | Protected text, comments and totals must never enter a shared cache entry |
| SEO | Descriptions are the author's excerpt or subtitle, never text from the work; JSON-LD has no body; the site is `noindex` until launch | Already safe; the rules become tested requirements |
| Limiter | `private.take_rate(action, per_minute, per_day)` (migration 13) | Reused for key attempts |
| Hashing | `pgcrypto` is installed on the hosted project (`extensions` schema) | bcrypt in the database; no new dependency |

## 3. Proposed design

### 3.1 Data (one new migration, written and CI-tested, applied by the owner)

- `works.access_level` enum `public | protected`, default `public`. Changed only through an
  aal2 administrator function, so it is audited.
- `private.work_access_keys`:
  - columns `work_id` (PK, cascade), `key_hash` (bcrypt), `key_version` (integer), `set_at`,
    `set_by`;
  - in `private`, so it is never reachable through the API;
  - **no plaintext column anywhere**.
- `private.work_access_grants`:
  - columns `user_id`, `work_id` (PK pair; cascade on account deletion and on work deletion),
    `key_version`, `granted_at`, `expires_at` (null = no expiry; see D1);
  - readers do not read this table directly; the account page shows their own grants through
    an invoker function.

### 3.2 One access rule, used everywhere

`private.can_read_work(work_id)` (definer, `search_path=''`) is true when the work is published,
not in Trash and released, **and** one of these holds:
- it is public;
- the caller is the aal2 administrator;
- the caller is signed in, has a confirmed email, and has a grant whose `key_version` equals
  the work's current version and which has not expired.

It is used by:
- the work-text function;
- the `work_sections`, `manga_pages` and media visibility rules;
- the comments and reactions policies and triggers;
- `work_served_media`.

The check runs **on every request** in the database, so revocation takes effect at the next
request, not when a token expires.

### 3.3 Separating the catalogue from the text

**Recommended:**
- revoke `select (published_doc, search_tsv)` on `works` from `anon` and `authenticated`, keeping
  the catalogue columns;
- add `public.work_text(p_work_id)` (definer; returns the text only when `can_read_work`);
- reading pages and the catalogue use it;
- data stays where it is, so existing works are not rewritten.

Alternative: move the text into its own table with a row policy. It is cleaner in principle but
needs a data move of every existing work.

Chapters (`work_sections`) and manga pages are content in their own rows, so their row policies
gain `can_read_work`. Without access, a protected work's chapter list is hidden (D5).

### 3.4 Access keys

- **Set by the administrator** (aal2) through `set_work_access_key(work, key)`:
  - NFC-normalised;
  - case-sensitive;
  - **12–72 bytes** (bcrypt's limit; a Nepali character takes 3 bytes, so about 24 Devanagari
    characters at most);
  - hashed in the database with `crypt(key, gen_salt('bf', 12))`;
  - the key is never stored, returned, displayed again, logged or audited;
  - the administrator gives it to readers outside the site.
- **Unique:** at set time the new key is compared with every other protected work's hash, and a
  match is refused. This is a slow comparison, acceptable for a few dozen works.
- **Change:** a new hash and `key_version + 1`. Every earlier grant stops working immediately.
- **Revoke:** the hash is removed and the version increased. The work stays protected and
  listed, but nobody new can unlock it until a new key is set; existing grants end.
- **Switch protected → public:** the version increases (grants are not needed while public).
  **Switch public → protected:** a key must be set in the same action; nobody has access until
  they enter it.
- **Audited** (`work.access_level_changed`, `work.access_key_set`, `work.access_key_changed`,
  `work.access_key_revoked`): who and when, never the key.
- **Logs:** PostgREST sends the key as a bound parameter. Postgres does not log parameters on
  error by default (`log_parameter_max_length_on_error = 0`); the review re-checks this on the
  hosted project. No error message contains the key.

### 3.5 Redeeming a key, and brute-force prevention

`public.redeem_work_key(work, key)` (definer) runs with the reader's own session:
1. **Refuses** visitors, unconfirmed accounts and administrators (who need no key).
2. **Limits** through `take_rate('work_key', 5 per minute, 20 per day)` per account. Successful
   attempts count too.
3. **Per-work ceiling:** more than 50 failed attempts in an hour, from all accounts together,
   locks key entry for that work for an hour and writes `work.access_key_locked` to the audit
   log, so the administrator can rotate the key.
4. **Same work for every outcome:**
   - one bcrypt comparison is always made, against a dummy hash when the work has no key, is
     not protected or does not exist;
   - every failure gives the same answer, so a work's existence or key state cannot be probed;
   - the reader sees "That key did not work" and, at the limit, a "try again later" message.
5. **On success:** a grant with the current `key_version` (an upsert, so a reader can renew it
   after a key change), audited as `work.access_granted` with the reader id.

Sign-up is already limited by Auth and needs email confirmation, which bounds attacks that
spread over many accounts. If abuse appears, Turnstile (under its own review) can be added to
the key form.

### 3.6 Delivery and caching

- **Public landing page for a protected work:**
  - cached, identical for everyone;
  - shows the title, cover, the author's own description, form, language, reading time and a
    lock notice;
  - **no** text, chapter titles or opening lines;
  - the "Read" action leads to sign-in, or to the key form.
- **Protected reading:** text, chapters, manga pages and the PDF viewer are rendered **per
  request** from the reader's own session, in a dynamic segment with `Cache-Control: private,
  no-store`, and never in a `"use cache"` entry. Public works keep their cached pages unchanged.
- **Media:**
  - the existing route already sends `private, no-cache` and authorises every request twice
    (database and Storage) with the visitor's rights;
  - the visibility rule gains `can_read_work`, so a direct Storage request without access is
    refused as well;
  - **PDF downloads** need both access and the existing `pdf_download_allowed`, enforced
    independently: access never implies download.
- **Invalidation:** any level or key change expires the work's tags (work, catalogue,
  engagement, sitemap) in the same action, as publishing does today.
- **Limit:** copies taken while a work was public (by browsers, archives or readers) cannot be
  recalled. Protecting a work before its first publication avoids this.

### 3.7 Comments and reactions

- Policies and triggers for comments, replies, reports and reactions require `can_read_work`.
  Readers without access can neither read nor write them, even through the API.
- The cached per-work comment list and reaction totals stay for public works only. For a
  protected work they are read per request with the reader's session (D4).

### 3.8 Metadata, search, feeds and exports

- Page metadata and JSON-LD use only the title and the author's description. JSON-LD carries
  `isAccessibleForFree: false` and never `articleBody`.
- The sitemap lists the landing page only. Reading routes are `noindex`.
- The OG image is the site image (no text from the work).
- The search vector of a protected work is built from the title and description only.
- Future feeds (RSS, "Later") list title and description only. This is recorded as a
  requirement now.
- **Reader data export:** includes the reader's own grants (work title and date) and their own
  comments; never keys or hashes.
- The administrator's export is unchanged (admin only). Backups contain only hashes, and the
  backups are encrypted.

### 3.9 Administrator controls

On the work's page:
- an access-level choice;
- a key field (entered twice, never shown again);
- change, revoke and switch actions;
- the number of current grants, a "revoke all access" action (rotation), and a per-reader
  grant list with individual revocation.

All of these use aal2 functions and are audited.

### 3.10 Account deletion

Grants cascade with the account, which `delete_own_account` (migration 13) already handles.

## 4. Verification (part of C7, then included in C6)

- **pgTAP**, positive and negative for every new policy and function:
  - `anon` cannot select `published_doc`;
  - a reader without a grant gets no protected text, chapters, manga pages, media rows,
    comments or reactions, and cannot insert comments or reactions;
  - a grant with an old `key_version` is dead;
  - expiry is honoured;
  - limits and the per-work lock hold;
  - the dummy hash runs when there is no key;
  - administrators are refused by `redeem_work_key`;
  - no plaintext key column exists;
  - audit entries carry no key.
- **E2E:**
  - visitor → sign-in → key → reading;
  - wrong key, then limited;
  - key change ends access on the next request;
  - direct REST and Storage requests without access are refused;
  - protected pages are `private, no-store`;
  - landing-page HTML, metadata, JSON-LD and sitemap contain none of the placeholder text;
  - the catalogue shows no opening lines for protected works;
  - PDF download is refused without access, and refused with access when downloads are off.
- **Performance:** public pages unchanged and within the V1 limits; protected reading pages
  measured; they are slower to first byte (rendered per request), which is expected.

## 5. Sequence and effort

1. The owner approves this plan and the decisions in section 9.
2. Migration (section 3.1 to 3.7, database part), pgTAP, security review, CI, then a
   pre-migration backup and owner application, as for migration 13.
3. Application: landing page, key form, dynamic reading, the catalogue change, admin controls,
   E2E.
4. C6 then verifies Phase 5 as a whole, C7 included.

Estimate: about 1.5–2 weeks of focused work, the largest Phase 5 milestone. The text separation
(3.3) touches every reading query.

## 6. Security properties claimed (to be tested, not assumed)

1. No protected text, chapter, manga page, media byte, comment or reaction total leaves the
   database for a caller without `can_read_work`, whatever the route (pages, Server Actions,
   REST, RPC, Storage).
2. A key is never stored, logged, audited or returned; only a bcrypt hash exists.
3. Guessing is bounded per account and per work, and every failure looks the same.
4. Changing or revoking a key ends earlier access on the next request.
5. Shared caches never hold protected content or per-reader state.
6. Public catalogue metadata stays available and is limited to what the author wrote for it.

## 7. Limits to accept

- A key is a shared secret: anyone who has it, and an account, can read. Rotation is the
  remedy. The audit log shows unusual spread (many accounts redeeming a key).
- An authorised reader can copy what they read. No technical measure prevents that, and DRM is
  out of scope.
- Content that was public before protection cannot be recalled from copies already made.

## 8. Effect on other plans

- No new dependency, service or account.
- Turnstile is not needed for C7 itself.
- NFR-11 is unaffected: there are no third-party requests.
- The public pages' performance limits apply unchanged.

## 9. Decisions for the owner (recommendations first)

| # | Question | Recommendation | Alternatives |
|---|---|---|---|
| D1 | **Grant duration** | Valid until the key changes or is revoked, or the administrator revokes that reader's access; no time limit | A fixed lifetime (e.g. 90 days, then the key again); a per-work choice |
| D2 | **Session behaviour** | The grant belongs to the account, not the browser: signing in on another device gives access without the key again; signing out ends access in that browser; every request checks the signed-in session and the grant | Bind grants to one session (the key again after every sign-in) |
| D3 | **Revocation semantics** | Any key change, key revocation or level change invalidates all grants at once (the next request); per-reader revocation as well; nothing can revive an old grant | Keep grants when switching protected → public → protected with the same key |
| D4 | **Engagement on protected works** | Comments and reaction totals visible only with access (the catalogue shows neither) | Totals public, comments with access only |
| D5 | **Chapter list without access** | Hidden (chapter titles can reveal content); the landing page shows the number of chapters and the reading time | Show chapter titles |
| D6 | **Key rules** | 12–72 bytes, case-sensitive, NFC; unique across works; entered twice | A shorter minimum (weaker against guessing) |
| D7 | **Limits** | 5 attempts per minute and 20 per day per account; a one-hour lock after 50 failures per work per hour, with an audit entry | Stricter or looser figures |
| D8 | **Text separation** | Column-level revoke plus a definer `work_text()` (no data move) | A separate text table (moves existing data) |
| D9 | **Administrator** | Always has access (aal2); never enters keys | — |
| D10 | **Work switched from public to protected** | Allowed, with the warning that earlier copies cannot be recalled | Protected only before first publication |
