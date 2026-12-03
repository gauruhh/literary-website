-- FABRICATED data for the restore drill's test mode (CI only, local stack). Not literature, not
-- a real person. The fake administrator account is created through the local auth API first.
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'drill-fabricated-admin@example.com';
insert into public.works (id, kind, slug, lang, status, title, published_doc, published_at, published_version)
values ('00000000-0000-4000-8000-0000000000d1', 'poem', 'drill-published-placeholder', 'ne', 'published',
  'नमुना प्रकाशित (placeholder)',
  '{"type":"doc","content":[{"type":"verse","content":[{"type":"text","text":"नमुना पङ्क्ति (placeholder)\n    indented\ttab"}]}]}',
  now() - interval '1 day', 1);
insert into public.work_drafts (work_id, title, doc)
values ('00000000-0000-4000-8000-0000000000d1', 'नमुना प्रकाशित (placeholder)',
  '{"type":"doc","content":[{"type":"verse","content":[{"type":"text","text":"नमुना पङ्क्ति (placeholder) edited"}]}]}');
insert into public.works (id, kind, slug, lang) values ('00000000-0000-4000-8000-0000000000d2', 'story', 'drill-draft-placeholder', 'en');
insert into public.work_drafts (work_id, title) values ('00000000-0000-4000-8000-0000000000d2', 'Placeholder draft');
insert into public.collections (slug, lang, title) values ('drill-collection-placeholder', 'en', 'Placeholder collection');
