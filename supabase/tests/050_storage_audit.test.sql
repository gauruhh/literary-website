-- Storage buckets and object policies (ST-07), and the audit log.
begin;
select no_plan();

select tests.create_user('11111111-1111-1111-1111-111111111111', 'reader1@example.test');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'reader2@example.test');
select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin@example.test');
select tests.make_admin('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

-- ── Buckets ─────────────────────────────────────────────────────────────────────────────
select results_eq(
  $$ select id, public, file_size_limit from storage.buckets
     where id in ('avatars', 'media-private', 'media-public') order by id $$,
  $$ values ('avatars'::text, true, 1048576::bigint),
            ('media-private'::text, false, 52428800::bigint),
            ('media-public'::text, false, 52428800::bigint) $$,
  'buckets exist with the intended visibility and size limits (media-public private since M6, OI-34 N4)');
select ok(
  (select not ('image/svg+xml' = any (allowed_mime_types)) and not ('text/html' = any (allowed_mime_types))
   from storage.buckets where id = 'media-public'),
  'SVG and HTML are not accepted by the media buckets');

insert into storage.objects (bucket_id, name)
values ('media-private', 'originals/placeholder.png'),
       ('media-public', 'placeholder.webp'),
       ('avatars', '22222222-2222-2222-2222-222222222222/avatar.webp');

-- ── ST-07: anonymous visitors ───────────────────────────────────────────────────────────
select tests.as_anon();
select is_empty($$ select name from storage.objects where bucket_id = 'media-private' $$,
  'ST-07: anon cannot list or read private media');
select is_empty($$ select name from storage.objects $$,
  'anon cannot list any bucket through the API');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('media-public', 'anon.webp') $$,
  '42501', null, 'anon cannot upload');

-- ── Readers ─────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('11111111-1111-1111-1111-111111111111', 'aal2');
select is_empty($$ select name from storage.objects where bucket_id like 'media-%' $$,
  'a reader cannot see media objects');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('media-private', 'reader.png') $$,
  '42501', null, 'a reader cannot upload media');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '11111111-1111-1111-1111-111111111111/avatar.webp') $$,
  'a reader uploads an avatar into their own folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '22222222-2222-2222-2222-222222222222/evil.webp') $$,
  '42501', null, 'a reader cannot upload into another reader''s folder');
-- Security review 2026-12-02: one avatar object per reader, so no reader can fill the quota.
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '11111111-1111-1111-1111-111111111111/extra-1.webp') $$,
  '42501', null, 'a reader cannot store extra files in their avatar folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '11111111-1111-1111-1111-111111111111/sub/avatar.webp') $$,
  '42501', null, 'a reader cannot create sub-folders in the avatars bucket');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '11111111-1111-1111-1111-111111111111/avatar.svg') $$,
  '42501', null, 'an avatar must be named avatar.jpg, avatar.png or avatar.webp');
select throws_ok(
  $$ update storage.objects set name = '11111111-1111-1111-1111-111111111111/hoard.webp'
     where name = '11111111-1111-1111-1111-111111111111/avatar.webp' $$,
  '42501', null, 'a reader cannot rename their avatar to another name');
select is_empty(
  $$ update storage.objects set name = '11111111-1111-1111-1111-111111111111/taken.webp'
     where name = '22222222-2222-2222-2222-222222222222/avatar.webp' returning name $$,
  'a reader cannot touch another reader''s avatar');

-- ── Administrator ───────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal1');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('media-private', 'aal1.png') $$,
  '42501', null, 'an aal1 admin cannot upload media');
select is_empty($$ select name from storage.objects where bucket_id = 'media-private' $$,
  'an aal1 admin cannot list private media');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('media-private', 'originals/00000000-0000-0000-0000-0000000000a1.png') $$,
  'the aal2 admin uploads to private media');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('media-public', 'derived/00000000-0000-0000-0000-0000000000a2.webp') $$,
  '42501', null, 'migration 10 (AM1): not even the aal2 admin can upload to the unused public bucket');
select results_eq(
  $$ select count(*) from storage.objects where bucket_id = 'media-private' $$,
  array[2::bigint], 'the aal2 admin lists private media');

-- ── Audit log ───────────────────────────────────────────────────────────────────────────
select tests.as_owner();
select results_eq(
  $$ select action from public.audit_log where entity = 'user_roles' $$,
  array['role.insert'], 'granting the admin role is audited');

select tests.authenticate_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aal2');
-- M6 (OI-33): works are created through create_work (direct inserts are refused).
select lives_ok($$ select public.create_work('essay', 'en', 'placeholder-essay', 'Placeholder Essay') $$,
  'the admin creates a work');
select lives_ok($$
  update public.work_drafts set doc = tests.doc()
  where work_id = (select id from public.works where slug = 'placeholder-essay')
$$, 'the admin writes its draft');
select lives_ok($$ select public.publish_work((select id from public.works where slug = 'placeholder-essay'), 1) $$,
  'the admin publishes it');
select results_eq(
  $$ select action, actor_id from public.audit_log
     where entity = 'works' and entity_id = (select id from public.works where slug = 'placeholder-essay')
     order by id $$,
  $$ values ('work.created'::text, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
            ('work.status'::text, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid) $$,
  'creating and publishing a work are audited with the acting admin');
select throws_ok($$ delete from public.audit_log $$, '42501', null,
  'even the admin cannot delete audit entries');
select throws_ok($$ update public.audit_log set action = 'x' $$, '42501', null,
  'even the admin cannot rewrite audit entries');

select tests.authenticate_as('11111111-1111-1111-1111-111111111111', 'aal2');
select is_empty($$ select id from public.audit_log $$, 'readers cannot read the audit log');
select tests.as_anon();
select throws_ok($$ select id from public.audit_log $$, '42501', null,
  'anon cannot read the audit log');

select * from finish();
rollback;
