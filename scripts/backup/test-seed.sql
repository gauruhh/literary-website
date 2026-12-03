-- PLACEHOLDER data for the backup restore test (CI only, local stack). Not literature.
insert into public.works (id, kind, slug, lang)
values ('00000000-0000-4000-8000-0000000000a1', 'poem', 'restore-test-placeholder', 'ne');
insert into public.work_drafts (work_id, title, doc)
values ('00000000-0000-4000-8000-0000000000a1', 'नमुना शीर्षक (placeholder)',
  '{"type":"doc","content":[{"type":"verse","content":[{"type":"text","text":"नमुना पङ्क्ति (placeholder)\n    indented line\ttab"}]}]}');
insert into public.collections (slug, lang, title)
values ('restore-test-collection', 'en', 'Placeholder collection');
