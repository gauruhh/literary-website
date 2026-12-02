-- Phase 2 · 1/7 · Foundation: extensions, the private helper schema, enums.
-- Forward-only. Applied by the owner after review (CLAUDE.md rule 7).

create extension if not exists moddatetime with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Helpers used by RLS policies and triggers live in `private`, which the Data API does not
-- expose, so security-definer helpers cannot be called as RPCs.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
comment on schema private is
  'Internal helpers for RLS policies and triggers. Not exposed through the Data API.';

-- Functions are executable by PUBLIC by default; every function in this project grants
-- execute explicitly instead.
alter default privileges in schema private revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from public;

create type public.app_role as enum ('admin');
create type public.work_kind as enum ('poem', 'story', 'essay', 'manga', 'illustrated', 'pdf');
create type public.work_status as enum ('draft', 'scheduled', 'published', 'archived');
create type public.publish_state as enum ('draft', 'published');
create type public.collection_kind as enum ('collection', 'series');
create type public.content_lang as enum ('ne', 'en', 'mixed');
create type public.media_kind as enum ('image', 'pdf');
-- Owner decision 2026-12-02 (ADR-019).
create type public.reaction_kind as enum
  ('loved', 'heartbreaking', 'thought_provoking', 'beautiful', 'emotional');
-- Every reader comment starts as `pending` (ADR-018).
create type public.comment_status as enum ('pending', 'approved', 'hidden', 'spam');
