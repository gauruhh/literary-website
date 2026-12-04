-- Phase 3 M5 · migration 10a · Media enum values.
--
-- Postgres cannot use a new enum value in the transaction that adds it, so these come in their
-- own migration, before 20261204120100_media_manga.sql (10b) uses them. Applied by the owner.
--
-- Recovery: this file only adds enum values and one enum type. If 10b later fails, 10a can stay
-- applied (nothing uses the values yet); enum values cannot be dropped, so recovery is always
-- forward (fix 10b and apply it again).

alter type public.media_kind add value if not exists 'html';
alter type public.media_kind add value if not exists 'svg';
alter type public.media_kind add value if not exists 'page_tree';

-- original:  the uploaded file, byte for byte (private, never public).
-- variant:   a processed copy made by the server (re-encoded image, PDF copy), public when used.
-- page_tree: a validated, content-addressed JSON page imported from an HTML manga.
create type public.media_role as enum ('original', 'variant', 'page_tree');
