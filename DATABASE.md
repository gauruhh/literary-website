# Database

> Status: **Proposed schema — not applied.** No database modifications have been made.
> Inspected 2026-12-02 via the Supabase MCP (read-only, project-scoped).

## 1. Current state of the development project (read-only inspection)

| Item | Finding |
|---|---|
| Postgres | 17.12 (aarch64) |
| `public` schema | **Empty**: no tables, views or functions |
| Migrations | None recorded |
| Storage buckets | None |
| Edge Functions | None |
| Branches | None (branching is a paid feature; not used) |
| Installed extensions | `pgcrypto`, `uuid-ossp`, `pg_stat_statements`, `supabase_vault`, `plpgsql` (defaults) |
| Available, relevant | `pg_trgm` (fuzzy search), `pgroonga` (multilingual FTS), `pg_cron` (scheduled publishing/purge), `pgtap` (DB tests), `citext`, `moddatetime` |
| Text-search configs | Includes **`nepali`** (Snowball) and `english`; `simple` as fallback |
| Security advisors | 0 lints |
| Performance advisors | 0 lints |

## 2. Conventions

- All tables in `public` have RLS **enabled** and default-deny; policies are explicit per operation.
- Primary keys are `uuid` (`gen_random_uuid()`). Timestamps are `timestamptz` with `created_at` and `updated_at` (via `moddatetime`).
- Helper functions are `security definer`, `set search_path = ''`, and fully schema-qualified. Execute is revoked from `public`/`anon` where it isn't needed.
- RLS predicates wrap auth calls as `(select auth.uid())` / `(select public.is_admin())` so they're evaluated once per statement (Supabase performance guidance).
- Every FK used in a policy or join is indexed.
- Text is stored NFC-normalised (normalised in the app before write; a check constraint verifies `normalize(x, NFC) = x` on titles).
- Migrations: `supabase/migrations/YYYYMMDDHHMMSS_name.sql`, forward-only, reviewed in PRs, applied by the owner.

## 3. Proposed schema (v1)

### Enums
```sql
create type public.app_role       as enum ('admin');
create type public.work_kind      as enum ('poem','story','essay','manga','illustrated','pdf');
create type public.work_status    as enum ('draft','scheduled','published','archived');
create type public.content_lang   as enum ('ne','en','mixed');
create type public.reaction_kind  as enum ('loved','heartbreaking','thought_provoking','beautiful','emotional'); -- owner decision 2026-12-02
create type public.comment_status as enum ('pending','approved','hidden','spam');
```

### Identity
| Table | Key columns | Notes |
|---|---|---|
| `profiles` | `id uuid pk → auth.users`, `display_name`, `avatar_path`, `preferred_locale`, `preferred_theme`, `created_at` | Created by trigger on `auth.users` insert. Readers update their own row only. |
| `user_roles` | `user_id pk → auth.users`, `role app_role` | No RLS access for `anon`/`authenticated`; read only by `supabase_auth_admin` (hook) and `is_admin()`. |

### Literature
| Table | Key columns | Notes |
|---|---|---|
| `works` | `id`, `kind`, `status`, `slug unique`, `lang`, `title`, `subtitle`, `excerpt`, `cover_media_id`, `series_id`, `series_position`, `translation_group uuid`, `draft_doc jsonb`, `draft_version int`, `published_doc jsonb`, `published_at`, `scheduled_for`, `reading_minutes`, `word_count`, `featured_rank int null`, `comments_enabled bool`, `pdf_download_allowed bool`, `search_tsv tsvector`, `deleted_at` | `published_*` columns are only written by the publish function. Single-page works keep their body here; multi-chapter works use `work_sections`. |
| `work_sections` | `id`, `work_id`, `position`, `title`, `slug`, `draft_doc`, `published_doc`, `status`, `reading_minutes` | Chapters, or the pages of a manga chapter group. Unique `(work_id, position)`. |
| `manga_pages` | `id`, `section_id`, `position`, `media_id`, `alt_text`, `alt_text_ne` | Ordered images for sequential reading. |
| `collections` | `id`, `slug`, `title`, `title_ne`, `description_doc`, `cover_media_id`, `status`, `published_at` | Curated groups (e.g. a poetry book). |
| `collection_items` | `collection_id`, `work_id`, `position` | PK `(collection_id, work_id)`. |
| `series` | `id`, `slug`, `title`, `title_ne`, `description_doc`, `status` | Ordered sequence; order lives in `works.series_position`. |
| `work_revisions` | `id`, `work_id`, `section_id null`, `doc jsonb`, `created_at`, `reason` | Admin-only; pruned to the last 50 per work. |
| `tags` / `work_tags` | | Optional (Should). |

### Media
| Table | Key columns | Notes |
|---|---|---|
| `media` | `id`, `kind ('image','pdf')`, `private_path`, `public_path null`, `mime`, `bytes`, `width`, `height`, `pages`, `sha256`, `variants jsonb`, `alt_text`, `alt_text_ne`, `owner_work_id`, `created_at` | `public_path` is set only while a referencing work is published. |

### Community
| Table | Key columns | Notes |
|---|---|---|
| `reactions` | `work_id`, `user_id`, `kind`, `created_at` | PK `(work_id, user_id, kind)`. Readers insert/delete their own rows, on published works only. |
| `comments` | `id`, `work_id`, `section_id null`, `user_id`, `parent_id null` (one level), `body text check (char_length between 1 and 4000)`, `status`, `created_at`, `edited_at`, `ip_hash null` (rate limiting only, purged after 7 days) | Plain text only. |
| `comment_reports` | `comment_id`, `reporter_id`, `reason`, `created_at` | Should. |

### Analytics & audit
| Table | Key columns | Notes |
|---|---|---|
| `analytics_daily` | `day date`, `work_id null`, `path`, `views`, `uniques`, `reads` | PK `(day, path)`. Written only by a security-definer RPC called from the beacon route. |
| `audit_log` | `id`, `actor_id`, `action`, `entity`, `entity_id`, `meta jsonb`, `created_at` | Insert via triggers/RPC only; admin-read; never updated. |
| `rate_limits` | `key text`, `window_start`, `count` | Used by `public.check_rate_limit(key, max, window)`. |

### Views (public read model)
- `published_works`: a security-invoker view exposing only `status='published' and deleted_at is null` with `published_*` columns. **Never** exposes `draft_doc`.
- `work_reaction_counts`, `work_comment_counts`: aggregate views.

## 4. Key functions

| Function | Purpose |
|---|---|
| `public.is_admin() returns boolean` | `exists(select 1 from public.user_roles where user_id = auth.uid() and role='admin')`; security definer. |
| `public.is_admin_aal2()` | `is_admin() and (auth.jwt()->>'aal') = 'aal2'`; used for all admin **write** policies. |
| `public.custom_access_token_hook(event jsonb)` | Adds the `user_role` claim (optimistic routing only). |
| `public.publish_work(work_id)` | Atomically copies draft → published, computes `search_tsv`, sets timestamps, writes `audit_log`. Admin-aal2 only. |
| `public.unpublish_work(work_id)` / `soft_delete_work` / `purge_deleted_works()` | Lifecycle (`pg_cron` purges after 30 days). |
| `public.check_rate_limit(key, max, window)` | Fixed-window counter; used by comment/reaction actions. |
| `public.record_view(...)` | Upserts into `analytics_daily`. |
| `handle_new_user()` trigger | Creates the `profiles` row. |

## 5. RLS policy matrix

| Table | anon | authenticated reader | admin (aal2) |
|---|---|---|---|
| `works`, `work_sections`, `manga_pages`, `collections`, `series` | SELECT published & not deleted (prefer the view) | same | ALL |
| `work_revisions`, `audit_log`, `rate_limits`, `user_roles` | — | — | SELECT (revisions: ALL; audit: SELECT only) |
| `media` | SELECT where `public_path is not null` | same | ALL |
| `profiles` | SELECT public fields of commenters | SELECT; UPDATE own row | ALL |
| `reactions` | SELECT | INSERT/DELETE own, on published works only | ALL |
| `comments` | SELECT `approved` | SELECT approved + own; INSERT own (status **always** forced to `pending` by trigger; ADR-018); UPDATE own body only while `pending` (an edit after approval is not allowed, so approved text can't be changed silently); DELETE own | ALL (moderation) |
| `analytics_daily` | — (writes via RPC) | — | SELECT |

**Column protection:** readers must not be able to set `comments.status`, `user_id`, `work_id` (on update), etc. This is enforced with `before insert/update` triggers that overwrite protected columns, plus column-level `grant update (display_name, avatar_path, preferred_locale, preferred_theme)`.

## 6. Storage

| Bucket | Public | Policies |
|---|---|---|
| `media-private` | No | Admin-aal2 ALL; nobody else. Served to the admin via short-lived signed URLs. |
| `media-public` | Yes (CDN-cacheable, immutable filenames by content hash) | Read: everyone. Write/delete: admin-aal2 only (server performs promotion). |
| `avatars` | Yes | Readers write only `avatars/{uid}/…`; size ≤ 1 MB, images only. |

Allowed types: `image/jpeg`, `image/png`, `image/webp`, `image/avif`, `application/pdf`. Bucket-level `file_size_limit` is set (images 15 MB raw, PDFs 50 MB), and the server re-validates.

## 7. Search
- `works.search_tsv` is built at publish time: `setweight(to_tsvector(cfg, title),'A') || setweight(to_tsvector(cfg, excerpt),'B') || to_tsvector(cfg, body_text)`, where `cfg` is `nepali` for `ne`, `english` for `en`, and both concatenated for `mixed`.
- GIN index on `search_tsv`, plus a `pg_trgm` index on `title` for fuzzy matching. Evaluate `pgroonga` only if Nepali stemming quality is poor in tests.

## 8. Environments, migrations & backups

| Env | Supabase project | Notes |
|---|---|---|
| CI (ephemeral) | `npx supabase start` on the GitHub Actions runner (Docker is preinstalled there) | Applies all migrations from scratch + runs pgTAP on every relevant PR (ADR-016). No Docker on the dev machine. |
| development | Existing project (inspected above) | MCP read-only for Claude |
| production | Separate free project, created by the owner later | Never shares keys with dev |

**Migration workflow:** write the migration and pgTAP tests, open a PR, and let CI apply it to the ephemeral stack and run the tests. After review, the owner runs `npx supabase db push` against dev, checks the advisors, then runs it against prod.
**Type generation:** `npx supabase gen types typescript` into `src/lib/supabase/database.types.ts` (committed).

**Backups (free plan has none downloadable):**
1. Nightly GitHub Action: `supabase db dump --data-only` and `--schema-only`, encrypted with `age` (key held by the owner), uploaded as a 30-day-retention workflow artifact or to a private location the owner chooses.
2. Weekly storage export of `media-private` (the originals are the source of truth).
3. Restore drill into a scratch project before launch and quarterly afterwards. The procedure goes in `docs/runbooks/restore.md`.
