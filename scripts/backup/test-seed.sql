-- PLACEHOLDER data for the backup restore test (CI only, local stack). Not literature.
insert into public.works (id, kind, slug, lang)
values ('00000000-0000-4000-8000-0000000000a1', 'poem', 'restore-test-placeholder', 'ne');
insert into public.work_drafts (work_id, title, doc)
values ('00000000-0000-4000-8000-0000000000a1', 'नमुना शीर्षक (placeholder)',
  '{"type":"doc","content":[{"type":"verse","content":[{"type":"text","text":"नमुना पङ्क्ति (placeholder)\n    indented line\ttab"}]}]}');
insert into public.collections (slug, lang, title)
values ('restore-test-collection', 'en', 'Placeholder collection');

-- Phase 6 (A4): placeholder analytics. The daily aggregate must come back after a restore; the
-- day's salt and visitor identifier must not be in the backup at all.
insert into private.analytics_daily (day, page_kind, locale, views)
values (current_date, 'home', 'ne', 7);
insert into private.analytics_salts (day) values (current_date);
insert into private.analytics_visitors (day, visitor, events)
values (current_date, extensions.digest('restore-test placeholder visitor', 'sha256'), 1);

-- What readers delete after the backup must not come back with it (decision 13): fabricated readers,
-- comments, a reaction and a help request. The restore test deletes the ones called "leaving".
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'restore-test-leaving@example.com', '{"display_name":"Placeholder leaving"}', now()),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'restore-test-staying@example.com', '{"display_name":"Placeholder staying"}', now());
insert into public.comments (id, work_id, user_id, body, status) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1', 'Placeholder comment of the leaving reader', 'approved'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b2', 'Placeholder comment, deleted later', 'approved'),
  ('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b2', 'Placeholder comment that stays', 'approved');
