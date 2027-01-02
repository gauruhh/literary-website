# Database

> Status (reconciled 2026-12-13): **all 16 migration files (numbered 1–15; 10a and 10b are
> separate files) applied to the development project by the owner** and each verified
> read-only by Claude (runbooks in `docs/runbooks/apply-*.md`). The last is migration 15
> (visitor analytics), applied 2026-12-13. Production does not exist yet. Supabase MCP stays
> read-only; only the owner applies migrations. Section 1 records the project as found before
> the first apply.

## 1. State of the development project before the apply (read-only inspection, 2026-12-02)

| Item | Finding |
|---|---|
| Postgres | 17.12 |
| `public` schema | Empty: no tables, views or functions |
| Migrations | None recorded |
| Storage buckets | None |
| Installed extensions | `pgcrypto`, `uuid-ossp`, `pg_stat_statements`, `supabase_vault`, `plpgsql` |
| Available, used by Phase 2 | `moddatetime`, `pg_trgm` (installed into `extensions` by migration 1); `pgtap` (tests only) |
| Text-search configs | `nepali` and `english` present |
| Advisors | 0 security, 0 performance lints |

## 2. Conventions
- **RLS is the security boundary.** Every table in `public` has RLS enabled and explicit
  policies; a pgTAP guard fails the build if a table lacks either.
- **Privileges are explicit.** Each migration revokes everything from `anon` and `authenticated`,
  then grants exactly what is needed, down to the column where it matters (comments, profiles,
  reactions). RLS then decides which rows.
- **One permissive policy per role and command** (avoids the multiple-permissive-policies lint and
  keeps each rule readable). Admin access is ORed into the same policy.
- **Helpers live in the `private` schema**, which the Data API does not expose, so SECURITY
  DEFINER helpers can't be called as RPCs. Every definer function pins `search_path = ''` and is
  fully schema-qualified (tested).
- Auth calls in policies are wrapped as `(select auth.uid())` / `(select private.is_admin_aal2())`
  so they're evaluated once per statement.
- **Every `UPDATE` and `DELETE` in a function has its own `WHERE`**, also for a table with one row. Supabase loads
  `safeupdate` for requests through its API and refuses the others; psql and pgTAP do not show it (tested,
  `tests/unit/safe-updates.test.ts`).
- **Every foreign key is indexed** (tested).
- **Text is stored exactly as written**, NFC-normalised by the app; check constraints reject
  non-NFC titles, names and comments. Nothing trims or reflows verse (tested with indented,
  tab and blank-line placeholder verse).
- UUID primary keys (`gen_random_uuid()`), `timestamptz`, `updated_at` via `moddatetime`.
- Migrations: `supabase/migrations/YYYYMMDDHHMMSS_name.sql`, forward-only.

## 3. Schema (implemented in `supabase/migrations/`)

| # | Migration | Contents |
|---|---|---|
| 1 | `20261202120000_foundation` | Extensions, `private` schema, enums |
| 2 | `20261202120100_identity` | `profiles`, `profile_settings`, `user_roles`, role helpers, new-user trigger, access-token hook |
| 3 | `20261202120200_content` | `media`, `collections`, `works`, `work_drafts`, `work_sections`, `work_section_drafts`, `manga_pages`, `collection_items`, `work_revisions`, visibility predicates |
| 4 | `20261202120300_community` | `comments`, `reactions`, `comment_reports`, `work_engagement` + triggers |
| 5 | `20261202120400_audit` | `audit_log` + audit triggers |
| 6 | `20261202120500_publishing` | `publish_work`, `unpublish_work`, `publish_section`, search vectors |
| 7 | `20261202120600_storage` | Buckets and `storage.objects` policies |
| 8 | `20261203120000_drafts_autosave` (Phase 3 M3; applied to dev by the owner 2026-12-03 and verified read-only, `docs/runbooks/apply-m3-migration.md`) | `save_work_draft`, `restore_work_revision`, wider `work_revisions.reason`, `editor_recovery_keys` |
| 9 | `20261203130000_publishing_workflow` (Phase 3 M4; applied by the owner 2026-12-04 and verified read-only, `docs/runbooks/apply-m4-migration.md`) | `work_sections.deleted_at`; version-checked `publish_work`/`publish_section`; `create_work`; chapter, Trash and collection functions; delete policies limited to Trash; audit of chapters and collections (ADR-027) |
| 10a | `20261204120000_media_enums` (Phase 3 M5; **applied by the owner 2026-12-04, verified read-only; `docs/runbooks/apply-m5-migration-10.md` section 5**) | `media_kind` + `html`, `svg`, `page_tree`; enum `media_role` |
| 10b | `20261204120100_media_manga` (Phase 3 M5; **applied by the owner 2026-12-04, verified read-only; `docs/runbooks/apply-m5-migration-10.md` section 5**; amended AM1–AM9; design and safeguards: `docs/plans/phase-3-m5-migration-10-design.md`) | Media roles, ownership, path rules, OI-22 column privileges; `work_parts`; manga draft/published documents and import confirmation; `manga_pages` dropped; storage path rules and usage; audited moves (OI-30) |
| 11 | `20261207120000_m6_hardening` (Phase 3 M6; applied 2026-12-07, `docs/runbooks/apply-m6-migration-11.md`) | Direct admin writes to publishing columns revoked; audited functions only (OI-33); `move_part` (OI-36); `media-public` private |
| 12 | `20261210120000_public_work_media` (Phase 4; applied 2026-12-10, `docs/runbooks/apply-migration-12.md`) | `work_served_media` (cover and PDF a visitor may load; PDF download permission, FR-11) |
| 13 | `20261211120000_reader_engagement` (Phase 5 C2/C4/C5; applied 2026-12-10, `docs/runbooks/apply-migration-13.md`) | Post-moderated comments, edits and reports; database limiter `private.take_rate` with its own `private.rate_events` table (OI-21); own-account export and deletion; avatars |
| 14 | `20261212120000_protected_works` (Phase 5 C7; applied 2026-12-12, `docs/runbooks/apply-migration-14.md`; ADR-029) | `works.access_level` (`public`, `protected`); row-level protection through `private.can_read_work`; allow-listed `catalogue_works()`; private `work_access_keys` (bcrypt), `work_access_grants`, `work_key_failures`; key redemption with database limits, alert and pause; admin access functions (aal2, audited) |
| 15 | `20261213120000_analytics` (Phase 6; applied 2026-12-13, `docs/runbooks/apply-migration-15.md`; ADR-031) | Six `private` tables: `analytics_salts` and `analytics_visitors` (daily salt and daily identifiers, deleted after 2 days, **excluded from backups**), `analytics_visitor_works`, and the aggregates `analytics_daily`, `analytics_site_daily`, `analytics_referrers_daily` (kept 25 months). `record_visit` (the only function `anon` may call besides the catalogue and served-media functions), six administrator-only reading functions, purge and health checks; no extension, no cron |
| 16 | `20261213180000_figures_translations` (FR-07 and FR-19; applied by the owner 2026-12-14, verified read-only, `docs/runbooks/apply-migration-16.md`; review `docs/security/migration-16-review.md`) | `published_media_ids` on `works` and `work_sections` (written only by the publish functions after the figure check; not writable through the API); `private.figure_media_ids`; `publish_work_apply` and `publish_section_apply` check figures (a valid image alone is publishable, owner 2026-12-14); `is_media_public` serves figure copies while the work or chapter is readable, originals never; `work_figure_media()` (the fourth function `anon` may call); administrator-only, audited `link_translation` and `unlink_translation` on `works.translation_group`; a trigger clears links when a work is purged |
| 17 | `20261216120000_home_favourites` (P7-4, D3; **prepared, not applied**) | `works.featured_rank` and its audited function |
| 18 | `20261217120000_work_completion` (P7-5, D5; **prepared, not applied**; after 17) | `works.completion` and its audited function |
| 19 | `20261227120000_one_reaction` (P7-8 A; **prepared, not applied**; `docs/security/migration-19-20-review.md`) | One reaction per reader and work, kept by the insert trigger with a lock; no existing row changed |
| 20 | `20261227130000_reaction_names` (P7-8 A; **prepared, not applied**; after 19) | `reactions.shown_as`; `work_reactions()` and `reaction_picture()` for signed-in readers with access |

### Enums
`app_role (admin)` · `work_kind (poem, story, essay, manga, illustrated, pdf)` ·
`work_status (draft, scheduled, published, archived)` · `publish_state (draft, published)` ·
`collection_kind (collection, series)` · `content_lang (ne, en, mixed)` · `media_kind (image, pdf; + html, svg, page_tree in 10a)` · `media_role (original, variant, page_tree)` (10a) ·
`reaction_kind (loved, heartbreaking, thought_provoking, beautiful, emotional)` ·
`comment_status (pending, approved, hidden, spam)` · `access_level (public, protected)` (14)

### Identity
| Table | Columns | Notes |
|---|---|---|
| `profiles` | `id → auth.users`, `display_name` (1–60, NFC, no surrounding spaces, no control, zero-width-space or bidi-override characters; ZWJ/ZWNJ allowed), `avatar_path` (must be `{id}/avatar.{jpg,png,webp}`), timestamps | Created by `on_auth_user_created`. Public only once the reader has an approved comment. |
| `profile_settings` | `user_id`, `preferred_locale` (`ne` default), `preferred_theme` | Private to the reader. |
| `user_roles` | `user_id`, `role`, `granted_at` | Not writable through the API, even by the admin. The owner grants it with SQL (runbook); changes are audited. |

### Literature: draft/published separation (ADR-020)
`works` and `work_sections` hold catalogue metadata plus the **published snapshot**. Draft text
lives in **separate admin-only tables** (`work_drafts`, `work_section_drafts`). Readers therefore
cannot reach a draft by any column, view or join: RLS on the draft tables admits only an aal2
administrator. Editing a published work's draft changes nothing public until `publish_work` runs
(tested).

| Table | Key columns | Notes |
|---|---|---|
| `works` | `kind`, `status`, `slug` (unique), `lang`, `translation_group`; snapshot: `title`, `subtitle`, `excerpt`, `published_doc`, `published_version`, `search_tsv`, `word_count`, `reading_minutes`, `published_at`; live: `cover_media_id`, `pdf_media_id`, `pdf_download_allowed` (default **false**, per work, ADR-019), `comments_enabled`, `featured_rank`, `scheduled_for`, `deleted_at` | `published` requires a complete snapshot (check). |
| `work_drafts` | `work_id`, `title`, `subtitle`, `excerpt`, `doc`, `version` | `version` supports optimistic concurrency in the editor (Phase 3). |
| `work_sections` | `work_id`, `position` (unique, deferrable), `slug`, `status`, `title`, `published_doc`, `published_at` | Chapters / manga chapter groups. |
| `work_section_drafts` | `section_id`, `title`, `doc`, `version` | Admin only. |
| `manga_pages` | dropped in migration 10b | Pages live in the chapter's manga document (draft and published copies) |
| `work_parts` (10b) | `work_id`, `position`, `slug`, `title`, `cover_media_id` | Optional. Chapters join only parts of their own work (composite key). Visible only while it holds a public chapter |
| `collections` | `kind` (collection/series), `status`, `slug`, `lang`, `title`, `description`, `cover_media_id`, `published_at` | Series order is `collection_items.position`. |
| `collection_items` | `collection_id`, `work_id`, `position` | Public only if both sides are public. |
| `work_revisions` | `work_id`, `section_id`, `title`, `doc`, `reason`, `created_by` | Admin only. Reasons: `publish` (every publish), `autosave` (checkpoint at most every 10 min while autosaving; newest 200 kept per work), `manual` (Save, or keeping this window's text after a conflict), `before_restore` (the draft just before a restore), `replaced` (the saved draft just before it was overwritten after a conflict), `unsaved_copy` (a window's unsaved text when the author took the saved version instead), `restore` (Phase 2 value, unused). Nothing but surplus `autosave` checkpoints is ever deleted. |
| `editor_recovery_keys` (M3) | `user_id` (PK → `auth.users`), `key` (32 random bytes, generated by the database), `created_at` | Key for the editor's encrypted local recovery copies (ADR-026). RLS: its own **aal2 admin** may SELECT, INSERT (only `user_id`; the key can't be chosen) and DELETE (done at sign-out); nobody else sees it. |
| `media` | `kind`, `role` (10b), `original_id` (10b), `work_id` (10b, owner; null = shared image), `filename` (10b), `private_path` (10b: `originals/<id>.<ext>` or `derived/<id>.<ext>`), `public_path` (dropped in 10b, AM1), `mime` (allow-list), `bytes`, `width`, `height`, `pages`, `sha256`, `variants`, alt texts | From 10b: originals are never public; public copies have hashed names and are visible only while something public uses them; `private_path`, `filename`, `sha256`, `original_id`, `work_id` not selectable by `anon`/`authenticated` (OI-22). |
| `work_sections` / `work_section_drafts` (10b) | + `part_id`, `cover_media_id`, `published_manga_doc` / + `manga_doc`, `import_confirmed_version`, `import_confirmed_sha256`, `import_warnings_acknowledged` | Manga pages: draft and published copies are separate; publishing needs a confirmation bound to the draft version and content hash |

### Community
| Table | Notes |
|---|---|
| `comments` | Plain text, 1–4000 chars, NFC. Readers can insert only `id, work_id, section_id, parent_id, body`; a trigger forces `pending` and the author, and caps comments at **10 per minute** (`PT429`). One reply level, only to approved comments. If a parent is deleted, its replies become top-level. **Phase 5 change (owner 2026-12-10, ADR-018 revised; planned migration, not yet applied):** post-moderation, so an email-verified reader's comment is stored `approved` (public) after the database checks; readers may edit the text of their own `approved` comments only (an edit sets `edited_at` and is rate-limited); `hidden`, `spam` and legacy `pending` rows are never editable by readers and never published automatically. |
| `reactions` | PK `(work_id, user_id, kind)`; at most 30 per minute. Migration 19 (not applied): a new reaction replaces the reader's other one on that work. Who reacted is private; migration 20 (not applied) lets signed-in readers with access list names through `work_reactions()`, only for rows with a `shown_as` number (null on every earlier row). |
| `comment_reports` | A reader may report a visible approved comment once; the admin reads and resolves. |
| `work_engagement` | Public totals per work (five reactions + approved comments), kept by triggers. No identities. |

### Messages, policies, moderation, support, retention (migrations 21 to 26, prepared, not applied)

Design and reasons: `docs/plans/four-batches-design.md`. Review: `docs/security/migrations-21-26-review.md`. Applied in
order, by the owner, after 17 to 20 (21 to 26 need 5, 14 and 15; they do not need 17 to 20).

| Migration | Adds |
|---|---|
| 21 `reader_messages` | `public.notifications`, `private.outbox`, `private.site_settings` (one row: the server key's fingerprint, the retention switch), `profile_settings.reply_emails`; `my_notifications`, `mark_notifications`, `unread_notifications`, `stop_reply_emails`, `claim_mail`, `finish_mail` |
| 22 `policies_terms` | `public.policy_versions` (never changed after publishing), `public.terms_acceptances` (account, version, time); `publish_policy`, `withdraw_policy`, `accept_terms`, `reader_state` |
| 23 `analytics_audience` | Country and kind of device per visit, added up by day; `record_visit` with two more values |
| 24 `moderation` | `public.account_decisions`, `public.appeals`, `private.moderation_flags`, evidence and archive; report categories; `decide_account`, `change_decision`, `appeal_decision`, `answer_appeal`, `reopen_appeal`, `moderate_comment`, `comment_placeholders` |
| 25 `support` | `private.support_requests`, `_messages`, `_files`, `_keys`, `_numbers`; the private bucket `support`; the `support_*` functions |
| 26 `retention` | `private.retention_due()`, `run_jobs()`; counts only until `retention_enabled` is switched on |

- `private.part_allowed()` and `private.restriction()` are asked by the policies of comments, reactions and protected
  access, so a restriction and waiting Terms hold for direct requests too. Refusals: `PT403` suspended, `PT423` comments
  paused, `PT428` Terms waiting, `PT409` changed meanwhile or closed, `PT429` limit.
- What only the site's own server may do (`claim_mail`, `support_open`, `run_jobs`, …) needs a request header with the
  server key; the database compares SHA-256 values. The service-role key is not used anywhere.
- Website and database can be updated separately: before these migrations the new pages say "not available yet", and
  comments, reports, reactions and analytics work as before.

### Age, left threads, barred addresses, recovery, periods (migrations 27 to 31, prepared, not applied)

Reviews: `docs/security/migrations-27-30-review.md`, `migration-31-review.md`. Applied in order, by the owner, after 26 (29 also needs 20).

| Migration | Adds |
|---|---|
| 27 `age_and_left_threads` | `profile_settings.age_declared`, `age_declared_at`; `private.comment_gaps` and `comments.gap_id`: a deleted comment leaves its place while another reader's reply is there; `comment_placeholders` returns those places as well |
| 28 `barred_emails` | `private.barred_emails` (a keyed mark, 12 months), `barred_accounts`; `refuse_registration`, `allow_email`, `barred_state`. Off without the Vault secret `email_mark_key` |
| 29 `recovery` | `private.deletion_records` (kind, number, time), `backup_log`; `deletion_list`, `recovery_close`, `recovery_reapply`, `recovery_open` for the database's owner; `backup_state`, `note_copy`, `copy_gone` for the Studio |
| 30 `periods` | `private.kept_for()` (every period), `retention_names()`; reminders for privacy requests after 7, 14 and 21 days; `my_records()` for the download |
| 31 `final_corrections` | `kept_for('unconfirmed')`: registrations nobody confirmed, 30 days; `profile_settings.age_due`, `declare_age()`, `PT412` until the age is declared; `deletion_list()` version 2 with choices and decisions, `recovery_close('source')`, `recovery_open(true)`, `recovery_files_lost()`; `recovery_copy()` and `recovery_copied()` for the site's server |
| 32 `review_corrections` | The independent review: `reactions.recovery_id` (every reaction can be on the list; the public number stays empty for old ones); each deleted request is recorded; statistics are only deleted by `retention_step`; Terms at registration only for the shown version; `deletion_list()` version 3 (`histories`, `seq`, works, chapters, collections, policies), `list_sum()`, `list_fault()`, `recovery_reapply(list, source_lost)`, `recovery_copied(database, seq, sha256)` (answers whether it counted). Second review: `began`, `confirmed`, `waiting` on the list, `recovery_doubts` (what no period may end after a restore), `policies_put_back()`; retention is off in a restored copy. Third review: `held`, `requests`, `cases` on the list; `closed_usage`, `usage_unknown`, `recovery_usage()`. Fourth review: `list_value()` (a rule for every field, each thing once), `settle_doubts()` |
| 33 `recovery_notes` | RECOVER-03: `deletion_records.number`, `first_list`, `noted_at`; `site_settings.numbered`, `copy_checked_at`; `recovery_note()` and `recovery_noted(database, numbers)` for the site's server only (its key is checked; a receipt for another database does nothing); notes say `began` and `lists`; lists say `numbered`; `backup_state()` also answers `checked` and `waiting`. Numbers begin anew in a restored copy |

- Deleting an account, comment, reaction or help request writes one line into `deletion_records`. The database
  backup leaves that table out; it has a sealed file of its own, and a restored database stays closed until the newest
  one was applied (`docs/runbooks/backup-restore.md`, section 5 E).
- A comment the administrator removes takes its replies with it; a comment its writer deletes does not.

### Audit
`audit_log` is append-only: written only by SECURITY DEFINER triggers (`work.created`,
`work.status`, `work.republished`, `work.deleted/restored/purged`, `role.*`,
`comment.moderated`), readable by the aal2 admin, never updatable or deletable through the API.

### Deferred to later phases
Tags (Should), scheduled publishing (after V1, owner), **translation links between works
(`works.translation_group` exists since migration 3 but nothing sets or reads it: FR-19 reopened
by the 2026-12-13 audit)** and revision pruning (not scheduled). **No automatic purge:** works and chapters stay in
Trash until the administrator deletes them permanently with an explicit confirmation (owner,
M4). Avatar upload shipped in Phase 5 (C2b).

## 4. Functions

| Function | Kind | Purpose |
|---|---|---|
| `private.is_admin()` | definer | Caller holds `admin` in `user_roles` |
| `private.is_admin_aal2()` | invoker | `is_admin()` **and** JWT `aal = aal2`. Used by every admin policy (rule 4) |
| `private.is_work_public(id)` / `is_section_public` / `is_collection_public` | definer | The single definition of "publicly visible" (published, not deleted, `published_at <= now()`) |
| `private.can_comment_on(id)` | definer | Readable (`can_read_work`) and `comments_enabled` (14) |
| `private.can_read_work(id)` (14) | definer | Listed **and** (public, or aal2 admin, or a confirmed-email reader whose grant matches the work's current key version). The single rule for a work's content, chapters, media, comments, reactions and totals |
| `public.catalogue_works(ids, slugs)` (14) | invoker over a definer | Every listed work's allow-listed catalogue fields (13 columns); opening lines and chapter count null for protected works. Executable by `anon` |
| `public.redeem_work_key(work, key)` (14) | invoker over a definer | Reader unlock: per-account limits (5/min, 20/day, successes counted), one bcrypt comparison, `granted`/`invalid`/`unavailable` |
| `public.custom_access_token_hook(event)` | definer | Adds `user_role` (or strips a forged one). Executable only by `supabase_auth_admin` |
| `public.publish_work(id, expected_version)` / `publish_section(id, expected_version)` (M4; replace the one-argument versions of migration 6) | invoker | Copy draft → snapshot atomically, build `search_tsv` (Nepali/English), write a revision. Refused with `PT409` if the draft is newer than the previewed version, `22023` if there is no text, `P0002` in Trash |
| `public.unpublish_work(id)` | invoker | Hide again; snapshot kept |
| `public.save_work_draft(work, expected_version, title, doc, mode)` (M3) | invoker | aal2 admin only. Saves if `expected_version` is still current (`version` + 1), else returns `conflict` and the stored version without writing. `mode`: `autosave` / `manual` / `overwrite` (keeps the replaced text as a `replaced` revision first). Unchanged text keeps the version. Writes the checkpoints described above |
| `public.restore_work_revision(work, revision, expected_version)` (M3) | invoker | aal2 admin only. Same conflict check; keeps the current draft as `before_restore`, then copies the revision's title and document into the draft |
| `public.create_work(kind, lang, slug, title)` (M4) | invoker | Work and draft in one transaction |
| `public.create_section` · `save_section_draft` · `restore_section_revision` · `unpublish_section` · `move_section` (M4) | invoker | Chapters of stories and essays: same version/revision rules as M3; new chapters at the end; move up/down swaps with the nearest chapter not in Trash, under row locks |
| `public.trash_work` / `restore_work` / `purge_work(id, slug)` · `trash_section` / `restore_section` / `purge_section(id, slug)` (M4) | invoker | Trash hides and unpublishes (snapshot kept); restore returns a draft (a chapter goes to the end); permanent deletion only from Trash with the web address repeated |
| `public.publish_collection` / `unpublish_collection` · `add_collection_item` / `remove_collection_item` / `move_collection_item` (M4) | invoker | Collections and series; entries appended, removed with renumbering, moved by swapping with the nearest neighbour; collection row locked |
| `public.save_manga_draft` · `confirm_manga_import` · `move_manga_page` · `admin_media_details` · `media_storage_usage` (10b) | invoker | aal2 admin only. Manga drafts (version-checked), import confirmation, audited page moves, private media details, storage use per bucket. From 10b, `move_section` and `move_collection_item` call private definer helpers that swap and write the audit entry together (OI-30) |
| `public.record_visit(...)` (15) | invoker over a definer | Visitor beacon intake from `/v`: validated fields and an HMAC pre-hash only (no address or user agent); daily salt and identifier in `private`; protected reads only with `can_read_work`. Executable by `anon` and `authenticated` |
| `public.analytics_days` · `analytics_works` · `analytics_work_days` · `analytics_pages` · `analytics_referrers` · `analytics_health` (15) | invoker over definers | aal2 administrator only (visitors and readers get 42501); aggregates for the dashboard and CSV; opening the dashboard also runs the purge (D6) |
| triggers | | new user → profile; comment/reaction guards; engagement counters; audit |

## 5. RLS policy matrix (as implemented and tested)

| Table | anon | reader (authenticated) | admin aal1 | admin **aal2** |
|---|---|---|---|---|
| `works`, `work_sections`, `work_parts` (10b), `collections`, `collection_items` | SELECT public (works and chapters: readable, i.e. public works only, 14) | SELECT public, plus protected works with a valid grant (14) | SELECT public | ALL, except DELETE: works and chapters only in Trash, collections only unpublished (M4) |
| `work_drafts`, `work_section_drafts`, `work_revisions` | no grant | 0 rows | 0 rows | ALL |
| `editor_recovery_keys` (M3) | no grant | 0 rows | 0 rows | own row: SELECT, INSERT (`user_id` only), DELETE |
| `media` | SELECT (10b, AM1): derived files only, while used by something public; public columns only (`public_path` dropped) | same | same | ALL (10b: private columns through `admin_media_details`) |
| `profiles` | SELECT name/avatar of approved commenters | + own row; UPDATE own name/avatar | as reader | SELECT/UPDATE all |
| `profile_settings` | no grant | own row | own row | own row |
| `user_roles` | no grant | 0 rows | 0 rows | SELECT (no writes) |
| `comments` | SELECT approved on readable works | + own; INSERT `approved` on open readable works after the database checks and limits (13); UPDATE own public body only (13); DELETE own | as reader | ALL (moderation) |
| `reactions` | no grant | own; INSERT on readable works (limited, 13); DELETE own | as reader | SELECT all |
| `comment_reports` | no grant | own; INSERT on visible approved comments | as reader | SELECT, DELETE |
| `work_engagement` | SELECT for readable works | same | same | SELECT all |
| `private.*` tables (`rate_events`, `work_access_keys`, `work_access_grants`, `work_key_failures`; the six `analytics_*` tables, 15) | not exposed (schema not in the Data API), RLS on, no grants | same | same | only through definer functions |
| `audit_log` | no grant | 0 rows | 0 rows | SELECT only |

## 6. Storage (migration 7)

| Bucket | Public URL | Limit | Types | Policies |
|---|---|---|---|---|
| `media-private` | no | 50 MiB | jpeg, png, webp, avif, pdf | aal2 admin only (read/write); served via signed URLs |
| `media-public` | **no** since migration 11 (was yes) | 50 MiB | jpeg, png, webp, avif, pdf | Unused and empty: made private and unwritable in migration 11 (OI-34 N4); nothing is promoted to it (ADR-008 superseded) |
| `avatars` | yes | 1 MiB | jpeg, png, webp | One object per reader, `avatars/{own id}/avatar.{jpg,png,webp}` (caps each reader's storage use) |

SVG and HTML are not accepted (XSS via uploads); the server also sniffs bytes (ST-09, Phase 3).
**From migration 10b (amended, AM1):** all work media lives in `media-private`: originals as `originals/<media id>.<jpg|png|webp|avif|pdf|html|svg>`, derived files as `derived/<media id>.<jpg|png|webp|avif|pdf|json>` (HTML and SVG never derived). `anon` and readers can read an object only if it is derived, its media row is used by something public right now, and its stored MIME type equals the row's (`private.is_media_object_public`); originals only the aal2 admin. `media-public` stays empty and unused: no API role can write to it. Column privileges (Tier 1) keep media identity, chapter/part ownership, the published manga edition and the import confirmation out of direct API writes. Details: `docs/security/m5-migration-10-review.md` section 9.
`anon` has no policy on `storage.objects`, so it cannot list any bucket or read private objects (ST-07).

## 7. Search
**V1 search does not use the database (ADR-030):** `/search` matches catalogue fields in server
TypeScript, from the cached catalogue (`catalogue_works()`) and published collections. Visitors'
queries never reach SQL.

Prepared for body-text search after V1 (not used yet): `publish_work` builds `search_tsv`, the
weighted title (A) and excerpt (B) plus body text, extracted from the ProseMirror JSON
(`$.**.text`) with the `nepali` config, `english`, or both for `mixed`. GIN index on `search_tsv`;
trigram index on `title`. Protected works' text must never be matched (FR-29).

## 8. Environments, testing, types and backups

| Env | Where | Notes |
|---|---|---|
| CI (ephemeral) | `npx supabase@3.5.0 start` on the GitHub runner | Applies all migrations from scratch, runs pgTAP (`supabase/tests/`), lints functions, generates types. No secrets. |
| development | existing project | MCP read-only for Claude; owner applies migrations |
| production | separate free project (owner, later) | never shares keys with dev |

**Tests:** `supabase/tests/000_setup.test.sql` installs helpers (`tests.authenticate_as(uid, aal)`,
`tests.as_anon()`, …) into the CI database only. Each other file runs in a transaction that rolls
back. **Never** run `supabase test db --linked`.

**Types:** generated from the applied dev schema (MCP, read-only) into
`src/lib/supabase/database.types.ts` after the owner applies the migrations. From then on, CI
fails if the committed file differs from types generated from the migrations.

**Backups and recovery:** see `docs/runbooks/backup-restore.md`. In short: a nightly encrypted
(`age`) logical dump via `.github/workflows/backup.yml` (**active**: secrets configured by the
owner; first verified run 47082795361, 2026-12-03), kept as artifacts for **30 days**, RPO ≤ 24 h;
a **weekly** encrypted copy of media (originals and derived files, each checked against
`media.sha256`), kept **15 days**, RPO ≤ 7 days; an on-demand run with originals before and after
every migration; the owner keeps downloaded copies locally beyond artifact expiry; the full
hosted restoration rehearsal (Option B) is mandatory before launch and before valuable originals
are uploaded; `work_revisions` for
content mistakes, and soft delete for works.

## 9. Administrator bootstrap
No API path can create an administrator. The owner signs up (dashboard → Add user), then runs
the one-off SQL in the runbook to insert their `user_roles` row (audited). Admin rights in the
database require an **aal2** (MFA) session; TOTP enrolment UI arrives in Phase 3.

## 10. Known limitations
| ID | Limitation | Plan |
|---|---|---|
| L-1 | Collection titles/descriptions have no separate draft copy (edits are live) | Acceptable: metadata only; revisit if needed |
| L-2 | ~~Manga page order and images are live metadata of a section (no draft copy)~~ | Resolved by migration 10b once applied: separate draft and published manga documents |
| L-3 | ~~Rate limits count rows in the same table~~ | Resolved by migration 13: attempts counted in `private.rate_events` (per account, per minute and per day). Anonymous endpoints are still not covered: the Phase 6 beacon needs its own limit |
| L-4 | `nepali` Snowball stemming quality unverified on real text | Evaluate with owner-supplied sample text in Phase 4; `pgroonga` fallback |
| L-5 | Hosted Auth settings must be mirrored by hand from `config.jsonc` | Runbook step 3; re-checked by Claude via MCP |
| L-6 | Comments check only that the **work** is readable; a comment attached to an unpublished or trashed chapter of a readable work stays visible (and new ones can be added). **Still open (re-checked 2026-12-12):** the application never sets `section_id` (comments are per work), so this is reachable only through a direct API request that names the chapter's id, and it reveals no chapter content | Phase 8 security review: check `is_section_public` when `section_id` is set, or drop the column |
