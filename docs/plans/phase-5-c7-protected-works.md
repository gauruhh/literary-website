# Phase 5 C7: Protected literary works — technical plan and security design

Status: **approved by the owner 2026-12-12, with amendments; final architecture and security
decisions 2026-12-12 (incorporated below). Migration 14 applied by the owner and hosted-verified
2026-12-12; the application merged into `develop` (PR #8). Evidence:
`docs/runbooks/apply-migration-14.md` section 4.**
- D1–D10 approved (section 9). **D8: option R (row-level protection with an allow-listed
  catalogue function) approved; it supersedes the column-level approach.** D7: the revised
  work-level design approved. D6: no cross-work uniqueness check; administrator guidance only.
- One migration (14, `20261212120000_protected_works.sql`), written, pgTAP-tested, security-
  reviewed and CI-tested here, then applied by the owner, never by Claude (section 5). ADR-029
  (ARCHITECTURE.md) records the architecture.
- Implemented on branch `feat/c7-protected-works` (draft PR #8), merged into `develop` only after
  the owner applies migration 14. Protected publishing cannot happen before then: the level can
  only be set by migration 14's functions, which exist only once it is applied.

## 1. The requirement (owner, 2026-12-11; amended 2026-12-12)

- **Catalogue:** every published work stays visible in the public catalogue, whatever its access
  level.
- **Two published access levels, and no others:**
  - **public:** anyone reads without registration;
  - **protected:** reading needs a signed-in, email-verified account **and** a valid grant
    obtained with the work's own key.
- **No unlisted level and no members-only level.** Drafts stay private to the administrator.
- **The catalogue may show only approved catalogue information:**
  - the title (and subtitle);
  - the designated catalogue cover (`works.cover_media_id`);
  - the owner-written description (the work's `excerpt` field, written by the owner; for a
    protected work the editor labels it as public).
- **Catalogue covers stay reachable without a key.**
- **Need valid access:**
  - protected text and chapter content (titles included, D5);
  - internal illustrations, manga pages, PDFs and part or chapter covers;
  - comments and reactions, and their totals.
- Original uploads keep the existing private-media rules: never served to readers.
- **No public excerpt is ever generated from protected text:** no opening lines, no search
  snippet, no metadata or feed text.
- **PDF download permission stays independent:** downloading needs access **and**
  `pdf_download_allowed`. Access never implies download.
- **The administrator:**
  - chooses the level per work;
  - sets, changes and revokes the key;
  - revokes individual readers' grants;
  - switches levels, with an explicit warning when making a public work protected.
- Protection is enforced in the database and on the server, never by a client-side screen alone.

## 2. What the current system does (facts that shape the design)

| Area | Today | Consequence for C7 |
|---|---|---|
| Visibility | One helper, `private.is_work_public`, means both "listed" and "readable"; it gates works, chapters (`is_section_public`), parts, media, collection items, comments, reactions and `work_served_media` | Split into two rules (section 3.2) |
| Work text | `works.published_doc` and `search_tsv` sit in the catalogue row; `anon` may read every column of a published work | Column-level control (section 3.3) |
| Chapters | `work_sections` rows carry their own text and manga editions | Their row policy gains the access rule; hidden without access (D5) |
| Catalogue | Without an excerpt, cards show **opening lines from the text** | Protected works: owner-written description only, never opening lines |
| Search | `search_tsv` is built from title, excerpt **and the full text**; no public search page exists | Protected works: title and description only |
| Media | `/media/<id>` authorises each request with the visitor's own rights (media row under RLS, then Storage RLS), `private, no-cache`, no service role | The media rule distinguishes the catalogue cover from everything else |
| Caching | Public pages cached as `anon` (`"use cache"`, tags per work), comments and totals cached per work | Protected content and engagement never enter a shared entry |
| Limiter | `private.take_rate(action, per_minute, per_day)` (migration 13), per account, attempts recorded in its own table | Reused for key attempts |
| Hashing | `pgcrypto` installed (`extensions` schema) | bcrypt in the database; no new dependency |
| Statement timeout | Supabase's API roles have statement timeouts (`authenticated` 8 s by default) | Shapes the uniqueness check (section 3.4.3) |

## 3. Design

### 3.1 Data

- `works.access_level`:
  - enum `public | protected`, default `public` (every existing work stays public);
  - changed only through an aal2 administrator function, audited.
- `private.work_access_keys`:
  - columns `work_id` (PK, cascade), `key_hash` (bcrypt, nullable when revoked), `key_version`
    (integer, only ever increases), `set_at`, `set_by`;
  - in `private`, unreachable through the API;
  - **no plaintext column anywhere.**
- `private.work_access_grants`:
  - columns `user_id`, `work_id` (PK pair), `key_version`, `granted_at`;
  - cascades on account deletion (`auth.users`) and on work deletion;
  - **no time limit (D1).**
  - Readers never read it directly. Their own grants are shown and exported through an invoker
    function, and the administrator lists and revokes grants through aal2 functions.

### 3.2 Listing versus reading: two rules

- **`private.is_work_public(work)` keeps its meaning of "listed":** published, not in Trash, and
  released. It still gates only catalogue rows: `works` (catalogue columns), collection items
  and the catalogue cover.
- **`private.can_read_work(work)` (new; definer, `search_path = ''`)** is true when the work is
  listed **and** one of these holds:
  - it is public;
  - the caller is the aal2 administrator (D9);
  - the caller is signed in with a confirmed email and holds a grant whose `key_version`
    equals the work's current version (D1–D3).

It is evaluated in the database **on every request**, so revocation takes effect at the next
request (D3). Mapping of every current consumer:

| Consumer | Rule after C7 |
|---|---|
| `works` row (every column, future ones included) | public: listed; protected: `can_read_work` (option R) |
| Catalogue (title, subtitle, cover, owner-written excerpt, form, language, date) | listed, through `public.catalogue_works()` only |
| `search_tsv` of a protected work | built without the body text (trigger), and in a row only readers with access can select |
| `work_sections` rows, `is_section_public`, `is_part_public` (chapter list, chapter text, manga editions, part covers) | `can_read_work` |
| Media: work cover (`works.cover_media_id`), collection covers | listed (catalogue cover, no key) |
| Media: PDF, chapter and part covers, manga pages, illustrations | `can_read_work` |
| Storage objects (`is_media_object_public`) | follows the media rule, so direct Storage requests are refused too |
| `work_served_media` | listed for the cover only; everything else `can_read_work` |
| `collection_items` | listed (the catalogue) |
| Comments, replies, reports, reactions, `work_engagement` totals, public profile visibility through comments | `can_read_work` (D4) |
| PDF download | `can_read_work` **and** `pdf_download_allowed`, checked separately |

### 3.3 Separating the catalogue from the text (D8)

**Decision (owner, 2026-12-12): option R, row-level protection (3.3.1), as implemented in
migration 14.** It supersedes the column-level design below, kept for the record:
- the `works` policy admits a protected work's row only with `can_read_work` (or aal2 admin);
  sections, media, comments, reactions, totals, profiles of commenters and search follow the
  same function, so no dependent query can bypass it;
- `public.catalogue_works(p_ids, p_slugs)` (SECURITY INVOKER wrapper over a definer function,
  allow-listed for `anon` in `010_schema_guards`) returns an explicit column list for every
  listed work: id, slug, kind, lang, translation group, title, subtitle, the owner-written
  excerpt, published date, featured rank, access level, and, **for public works only**, the
  opening-lines source and chapter count (null for protected works). Never `select *`;
- every future column of `works` is hidden for protected rows by default (a whole-row rule);
- administrator functions are unchanged: verified by pgTAP (publish, unpublish, Trash, restore,
  chapter creation on protected works) and by the Admin auth suite running the existing
  application against migration 14 (run 48874834471: 119/119 (Chromium 108; WebKit 11, reader journeys only); Firefox
  only the known C2 failure, finding 7).

*Superseded column-level design:*
- Revoke `select (published_doc, search_tsv)` on `works` from `anon` and `authenticated` (the
  administrator included); keep the catalogue columns.
- `public.work_text(p_work_id)` (definer) returns `published_doc` only when `can_read_work`.
  Reading pages, the catalogue's opening lines for **public** works, and the administrator's
  pages use it.
- No data moves.
- **Tests:**
  - column privileges by role;
  - `work_text()` for each caller type;
  - the absence of any other path (views, functions, embeds) that returns `published_doc` to
    a caller without access.

**3.3.1 Rollout finding (2026-12-12): the column revoke also breaks administrator functions.**
The administrator uses the same database role as readers (`authenticated`). About ten
administrator functions run with the caller's rights and read whole `works` rows, so after
the revoke they fail with "permission denied", for the administrator too:
- `select * into v_work … for update`, `returning * into v_work` or `returns public.works` in
  `publish_work`, `unpublish_work`, `trash_work`, `restore_work`, `create_section`,
  `save_manga_draft` and `set_work_reading_direction` (several redefined in the M6 hardening
  migration).

| Option | What it takes | Assessment |
|---|---|---|
| **C: column-level, as approved** | Rewrite those functions to name their columns or return narrower types (drop and recreate, with the app adjusted), or make them definer functions; two migrations (expand, then contract) | Works. A large change to audited publishing code. The protection depends on a column grant that any later `grant select on public.works` or new text column would silently undo |
| **R: row-level (recommended)** | A protected work's **row** is readable only with access: the `works` policy becomes "listed and `can_read_work`, or admin". The public catalogue reads every listed work through one definer function that returns only the approved catalogue columns, plus the opening-lines source for **public** works only. Administrator functions are unchanged | Text, search vector and every future column of a protected work are hidden together. No grant to keep in step and no publishing code touched. One migration suffices: public works behave exactly as now, and no protected work can exist before the application ships. pgTAP tests every role against the rows and the function |

Both satisfy the amendments. **Decided 2026-12-12: R** (section 3.3 and ADR-029); section 5
is one migration (14) with no contract step.

### 3.4 Access keys (D6)

**3.4.1 Rules: characters and bytes.** A key is checked after NFC normalisation, in the database
(authoritative) and in the form (for messages):

| Rule | Limit | Why |
|---|---|---|
| Minimum length | **12 characters** (Unicode code points after NFC) | Resistance to guessing |
| Maximum length | **72 bytes** in UTF-8 | bcrypt reads only the first 72 bytes; longer keys are **refused, never silently truncated** |
| Variety | At least **5 different characters**, and at least **two kinds** among letters (any script), digits and other characters | Rejects `aaaaaaaaaaaa`, `123456789012`, `abcabcabcabc` |
| Not derived from the work | Must not contain the work's slug or title (case-insensitive) | Rejects the most obvious guesses |
| Case | **Case-sensitive**; no trimming inside the key; leading and trailing spaces refused | `Key` and `key` differ |

- Characters versus bytes: a Latin letter, digit or ASCII symbol is 1 byte; a Devanagari letter
  or sign is 3 bytes. An all-Devanagari key can therefore have **at most 24 characters**, and a
  mixed key counts each character's bytes. The form shows both counts while typing.
- The key is entered twice and is never stored, returned, displayed again, logged or audited.
  It is hashed in the database with `crypt(key, gen_salt('bf', 12))`. The administrator gives
  it to readers outside the site.

**3.4.2 Lifecycle and revocation (D3, D10).**
- **Set or change:** a new hash and `key_version + 1`; every earlier grant stops working at the
  next request.
- **Revoke the key:** the hash is removed and the version increased. The work stays protected
  and listed; nobody can unlock it until a new key is set; existing grants end.
- **Revoke one reader:** that grant is deleted. **A reader who still knows the current key can
  unlock again;** to exclude someone for good, change the key (the editor says so).
- **Level changes:**
  - protected → public: the version increases;
  - public → protected: a key must be set in the same action, after the explicit warning that
    copies obtained while it was public cannot be recalled (D10).
- **Audited** (`work.access_level_changed`, `work.access_key_set`, `work.access_key_revoked`,
  `work.access_grant_revoked`, `work.access_granted`): who and when, never the key.
- **Concurrency:**
  - a redemption reads the hash and the version in one statement and stores that version;
  - if a rotation commits in between, the new grant carries the old version and is dead on
    arrival;
  - key changes lock the key row (`for update`), so two rotations serialise.
  - Tested.
- **Logs:** the key travels only as a bound RPC parameter; no error message contains it; the
  review re-checks the hosted logging settings.

**3.4.3 Cross-work uniqueness: security and performance review.**
- **Why:** uniqueness stops accidental reuse, which would let one leaked key open several works.
  It does not strengthen any single key.
- **The cost:** no plaintext exists, so the only check is a bcrypt comparison of the candidate
  with every other work's current hash. That is about 0.2–0.4 s each at cost 12, linear in the
  number of protected works. One statement would hit the 8 s timeout at roughly 20–30 keys.
- **Options:**
  1. **Batched comparison (recommended).** The administrator's action calls an aal2-only
     function that compares the candidate with at most 8 other hashes per call, repeated until
     all are checked. With 50 protected works this takes about 10–20 s, once per key change,
     behind a progress message.
     - Security: the function answers only "used by another work, yes or no", only to the
       aal2 administrator, who can set keys anyway.
     - No new secret, no weaker hash.
  2. A keyed fingerprint (HMAC with a server-held secret) with a unique index: constant time,
     but a new secret to manage. A fast-hash value in the database and backups would allow
     fast offline guessing if the secret ever leaked with them. This is an architectural
     addition, so it is not recommended.
  3. No check (the administrator's discipline only).
- Lowering the bcrypt cost to speed the check is rejected: it weakens every key against
  offline guessing.
- **Decision (owner, 2026-12-12): no uniqueness enforcement.** Each work has its own,
  independently managed key and independently scoped grants (a grant names one work and its
  key version). The administrator's form recommends a different key for each work. No new
  secret, weaker hash or dependency is introduced; no cross-work comparisons are made.

### 3.5 Redeeming a key and brute-force prevention (D7)

`public.redeem_work_key(work, key)` (definer) runs with the reader's own session:
1. **Refuses** visitors, unconfirmed accounts and administrators (who need no key).
2. **Limits** (3.5.1).
3. **Same work for every outcome:**
   - exactly one bcrypt comparison, against a dummy hash when the work has no key, is not
     protected, is not listed or does not exist;
   - every failure gives the same answer, so a work's existence or key state cannot be probed;
   - the reader sees "That key did not work", and at the limit "Too many attempts; try again
     later".
4. **On success:** an upsert of the grant with the version read in the same statement, so a
   reader can renew it after a key change. Audited with the reader's id.

**3.5.1 Per account (approved; implemented):** `take_rate('work_key', 5 per minute, 20 per day)`
across all works. Successful attempts count too. The limiter's own table means
delete-and-retry cannot reset it, and deleting the account removes its events.

**3.5.2 Work-level protection: approved by the owner 2026-12-12 and implemented** (migration
14: `private.note_key_failure`, `set_work_unlock_paused`; the admin panel's alert and pause).
- **The problem with the original proposal:** a one-hour lock after 50 failures per work, from
  all accounts together, would let anyone holding a few verified accounts lock legitimate
  readers out of a work on purpose.
- **The revised design has no automatic lockout:**
  1. **Detect, do not block.** Failed attempts per work are counted in the limiter's table
     (no key material, only work id, account id and time). When failures for one work exceed
     50 in an hour **from at least 3 accounts**, the database writes one
     `work.access_key_attack_suspected` audit entry, at most one per work per hour. The
     administrator's dashboard and the work's page then show a warning.
  2. **The administrator decides.** The remedies are:
     - change the key (ends all grants; the new key is shared again with the intended
       readers);
     - or **pause new unlocks** for that work: a manual, audited, reversible switch. Existing
       grants keep working, and redemption gives the same "try again later" answer to
       everyone.
  3. **Readers who already hold a grant are never affected** by attacks or pauses.
  4. **Why this suffices:**
     - each account is limited to 20 attempts a day across all works, and accounts need a
       confirmed email (Auth limits sign-ups);
     - with 100 accounts an attacker gets about 2,000 guesses a day;
     - a key under the 3.4.1 rules has far more possibilities than an attacker could try in
       many lifetimes at that rate.
     - The key rules do the work; the alert catches bulk attempts.
- **Approved figures:** more than 50 failures in an hour from at least 3 accounts; one
  deduplicated alert per work per hour; no automatic lockout; audited pause; existing grants
  unaffected.
- **Enforcement at the database boundary:** the limits are taken inside `redeem_work_key`
  itself, so direct Data API calls are limited exactly like the site's form. The limiter takes
  a per-account advisory transaction lock, so concurrent attempts are serialised and counted.
  A wrong key is an answer (`'invalid'`), not an error: the transaction commits, so the
  attempt and the failure are recorded. Unexpected errors after the limiter are caught inside
  the function (an inner block that rolls back only its own work) and reported as `'invalid'`,
  so the counted attempt still commits. Over the limit, the attempt is refused before any key
  comparison.

### 3.6 Delivery and caching

- **The landing page of a protected work:**
  - cached and identical for everyone;
  - shows the title, subtitle, catalogue cover, owner-written description, form, language,
    reading time and a lock notice;
  - **no** text, chapter titles, opening lines, comments or totals;
  - "Read" leads to sign-in or registration, or to the key form.
- **Protected reading:**
  - text, chapters, manga pages and the PDF viewer are rendered **per request** with the
    reader's own session;
  - in a dynamic segment with `Cache-Control: private, no-store`;
  - never in a `"use cache"` entry and never with the service role.
  - Public works keep their cached pages unchanged.
- **Media:**
  - the existing route authorises each request twice (database and Storage) with the visitor's
    rights;
  - protected media responses are `private, no-store`;
  - covers stay cacheable as now.
- **Invalidation:** any level or key change, and any grant revocation, expires the work's tags
  (work, catalogue, engagement, sitemap) in the same action. A grant affects no shared entry,
  because protected content is never cached.
- **What cannot be done:** copies already made cannot be recalled. This covers anything viewed,
  copied, downloaded or archived while the reader had access, or while the work was public.
  The site never claims otherwise.

### 3.7 Comments and reactions (D4)

Every policy and trigger for comments, replies, reports, reactions and their totals requires
`can_read_work`. Readers without access can neither read nor write them, even through the API.
For protected works, the comment list and totals are read per request with the reader's session,
never cached; public works are unchanged.

### 3.8 Metadata, search, sitemap, feeds and exports

- **Page metadata and JSON-LD:**
  - title and owner-written description only;
  - JSON-LD carries `isAccessibleForFree: false` and never `articleBody`;
  - the OG image is the site image or the catalogue cover.
- **Sitemap:** lists the landing page only; reading routes are `noindex`.
- **Search vector:** for a protected work it is built from the title, subtitle and description
  only, and rebuilt on level changes.
- **Future feeds:** title and description only (recorded requirement).
- **Reader data export:** the reader's own grants (work title and date) and their own comments;
  never keys or hashes.
- **The administrator's export:** unchanged (admin only).
- **Backups:** contain only hashes, and are encrypted.

### 3.9 Administrator controls (D9)

On the work's page, all through aal2 functions, all audited:
- the access level, with the D10 warning;
- the key field (entered twice, character and byte counts, never shown again);
- change and revoke;
- the number of current grants and "end all access" (rotation);
- per-reader grants with individual revocation, saying that the reader can unlock again with a
  key they still know.

The administrator always reads every work and never enters keys.

### 3.10 Account deletion

Grants and limiter events are removed with the account (cascade, and `delete_own_account` from
migration 13). Tested.

## 4. Verification (part of C7, then in C6 and the Phase 5 security review)

**pgTAP** (positive and negative for every new policy and function):
- **Rows (option R):** a protected work's row is invisible to visitors and to readers without
  a current grant, visible with one and to the aal2 administrator; `catalogue_works` returns
  only its allow-listed fields, with no opening lines or chapter count for protected works.
- **Administrator compatibility:** publish, unpublish, Trash, restore and chapter creation on a
  protected work.
- **A reader without a grant gets none of:**
  - text, chapter rows or titles;
  - manga editions, media rows (except the catalogue cover) or Storage objects;
  - comments, reactions or totals;
  - and cannot insert comments, replies, reports or reactions.
- **Grants:**
  - one with an old `key_version` is dead;
  - after a rotation inside a redemption, the grant is dead on arrival;
  - per-reader revocation ends access, and the reader can redeem again with the current key.
- **Redemption:**
  - limits hold, successes included;
  - the dummy comparison runs for missing, public and unkeyed works;
  - every failure looks the same;
  - unconfirmed accounts and the administrator are refused.
- **Key rules:** each rule refused at the boundary (11 vs 12 characters, 72 vs 73 bytes,
  Devanagari byte counting, NFC), with no truncation.
- **No key material:** no plaintext key column exists, and no audit entry contains a key.
- **Account deletion:** removes grants and limiter events.

**E2E** (Chromium, WebKit, Firefox in CI):
- visitor → sign-in → key → reading;
- a wrong key, then the limit;
- a key change ends access on the next request;
- direct REST and Storage requests without access are refused;
- protected responses are `private, no-store`;
- landing-page HTML, metadata, JSON-LD, sitemap and catalogue contain none of the placeholder
  text;
- the catalogue cover loads without a key;
- PDF download is refused without access, and with access when downloads are off;
- a public → protected switch removes the text from the cached pages at once.

**Performance:** public pages unchanged and within the V1 limits. Protected reading pages are
measured; they are slower to first byte (rendered per request), as expected.

## 5. Sequence: one migration, then the application (option R)

1. **Migration 14** (`20261212120000_protected_works.sql`): `access_level` (every work stays
   public), the key, grant and failure tables, `can_read_work`, the catalogue function,
   redemption, administrator functions, audit, and every policy switched to the two rules.
   For public works every rule gives the same answer as before; the existing application runs
   unchanged against it (Admin auth run 48874834471). Written, pgTAP (`120_protected_works`,
   `010_schema_guards`), security review (`docs/security/phase-5-migration-14-review.md`), CI;
   then a pre-migration backup and the owner's application
   (`docs/runbooks/apply-migration-14.md`).
2. **Application:** the catalogue and the proxy's existence check read `catalogue_works`;
   protected reading pages, the key form and the administrator controls. Developed on
   `feat/c7-protected-works` and CI-tested against migration 14; merged into `develop` only
   after the owner applies it. A work can become protected only through migration 14's
   administrator functions, so protected publishing is impossible before the whole
   access-control implementation is live.
3. **C6** verifies Phase 5 as a whole, C7 included, and the Phase 5 security review covers it.

## 6. Security properties claimed (to be tested, not assumed)

1. No protected text, chapter, manga page, media byte (other than the catalogue cover), comment
   or reaction total leaves the database for a caller without `can_read_work`, whatever the
   route (pages, Server Actions, REST, RPC, Storage).
2. A key is never stored, logged, audited or returned; only a bcrypt hash exists; no key is
   truncated.
3. Guessing is bounded per account, every failure looks the same, and no attacker can lock
   legitimate readers out.
4. Changing or revoking a key, or changing the level, ends earlier access on the next request.
5. Shared caches never hold protected content or per-reader state.
6. Public catalogue information is limited to the title, subtitle, catalogue cover and the
   owner-written description.

## 7. Limits to accept

- A key is a shared secret: anyone who has it and an account can read. Rotation is the remedy;
  revoking one reader does not stop them unlocking again with a key they still know.
- An authorised reader can copy what they read; nothing already viewed, copied or downloaded
  can be erased remotely. DRM is out of scope.
- Content that was public before protection cannot be recalled from copies already made.

## 8. Effect on other plans

- No new dependency, service, account or secret.
- Turnstile is not needed for C7.
- NFR-11 is unaffected: no third-party requests.
- The public pages' performance limits apply unchanged.

## 9. Decisions (owner, 2026-12-12)

| # | Decision |
|---|---|
| D1 | **Approved:** grants persist until revoked or invalidated; no time limit |
| D2 | **Approved:** grants belong to the account, across devices and sessions; every request checks the signed-in session and the grant |
| D3 | **Approved:** revocation on the next request for key changes, key revocation, level changes and individual grants |
| D4 | **Approved:** comments, reactions and totals only with access |
| D5 | **Approved:** chapter titles hidden until access |
| D6 | **Approved:** 12 characters minimum, 72 UTF-8 bytes maximum, case-sensitive, bcrypt, no silent truncation, character and byte counters, weak keys refused (3.4.1). **No cross-work uniqueness enforcement**; guidance to use different keys (3.4.3) |
| D7 | **Approved:** 5 per minute and 20 per day per account, successes counted; alert above 50 failures an hour from at least 3 accounts, deduplicated; no automatic lockout; audited pause; existing grants unaffected (3.5) |
| D8 | **Approved (final, 2026-12-12): option R**, row-level protection with an allow-listed catalogue function; supersedes the column-level approach (3.3) |
| D9 | **Approved:** the administrator reads with verified administrator rights and MFA (aal2) |
| D10 | **Approved:** public → protected allowed, with the explicit warning that earlier copies cannot be recalled |
