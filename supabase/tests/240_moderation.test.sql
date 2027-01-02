-- Migration 20261228150000_moderation: reports, flags, temporary hiding, the five levels, appeals and
-- what stays after an account is deleted. Clocks are moved by changing the stored times. Made-up
-- accounts and texts only.
begin;
select no_plan();

create function pg_temp.id(p text) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-24000000' || lpad(p, 4, '0'))::uuid; $$;
select tests.create_user(pg_temp.id('a'), 'admin-240@example.test', 'Placeholder Admin');
select tests.make_admin(pg_temp.id('a'));
select tests.create_user(pg_temp.id('100' || n), 'reader-240-' || n || '@example.test', 'Placeholder Reader ' || n)
from generate_series(1, 6) n;
-- Reader 6 registered just now; the others some time ago.
update public.profiles set created_at = now() - interval '30 days' where id <> pg_temp.id('1006');
select tests.create_work(pg_temp.id('b1'), 'placeholder-moderation');
select tests.create_work(pg_temp.id('b2'), 'placeholder-moderation-locked');
update public.works set access_level = 'protected' where id = pg_temp.id('b2');
insert into private.work_access_keys (work_id, key_hash, key_version)
  values (pg_temp.id('b2'), extensions.crypt('placeholder key 1', extensions.gen_salt('bf', 4)), 1);
insert into private.work_access_grants (user_id, work_id, key_version) values (pg_temp.id('1001'), pg_temp.id('b2'), 1);
grant usage on schema private to authenticated, anon;

create function pg_temp.as_reader(n integer) returns void language sql as $$
  select tests.authenticate_as(pg_temp.id('100' || n)); $$;
create function pg_temp.as_author() returns void language sql as $$
  select tests.authenticate_as(pg_temp.id('a'), 'aal2'); $$;
create function pg_temp.say(p_id text, p_body text, p_parent text default null) returns void language sql as $$
  insert into public.comments (id, work_id, body, parent_id)
  values (pg_temp.id(p_id), pg_temp.id('b1'), p_body, case when p_parent is not null then pg_temp.id(p_parent) end); $$;
create function pg_temp.report(p_id text, p_category text, p_serious boolean default false, p_reason text default null)
returns void language sql as $$
  insert into public.comment_reports (comment_id, category, serious, reason)
  values (pg_temp.id(p_id), p_category, p_serious, p_reason); $$;
-- Forgets the limits per minute (they have their own tests).
create function pg_temp.pause() returns void language plpgsql security definer as $$
begin delete from private.rate_events; end $$;
create function pg_temp.flags() returns text language sql security definer as $$
  select coalesce(string_agg(right(user_id::text, 1) || ' ' || kind, ', ' order by user_id, kind), '')
  from private.moderation_flags where closed_at is null; $$;
create function pg_temp.told(p_user text) returns text language sql security definer as $$
  select coalesce(string_agg(kind || coalesce(':' || (detail ->> 'how'), ''), ', ' order by kind, detail::text), '')
  from public.notifications where user_id = pg_temp.id(p_user) and kind <> 'reply'; $$;
create function pg_temp.mails(p_kind text) returns integer language sql security definer as $$
  select count(*)::integer from private.outbox where kind = p_kind; $$;

-- ── 1. Reporting ──────────────────────────────────────────────────────────────────────────
select pg_temp.as_reader(1);
select pg_temp.say('c1', 'Placeholder first comment');
select pg_temp.say('c2', 'Placeholder second comment');
select pg_temp.say('c3', 'Placeholder third comment');
select throws_ok($$ select pg_temp.report('c1', 'spam') $$, '42501', null, 'nobody reports their own comment');
select pg_temp.as_reader(2);
select pg_temp.say('d1', 'Placeholder reply', 'c1');
select throws_ok($$ select pg_temp.report('c1', 'rudeness') $$, '23514', null, 'only the nine categories');
select throws_ok($$ select pg_temp.report('c1', 'other') $$, '23514', null, '"other" needs an explanation');
select lives_ok($$ select pg_temp.report('c1', 'spam') $$, 'the rest do not');
select throws_ok($$ select pg_temp.report('c1', 'hate') $$, '23505', null, 'one report per reader and comment');
select throws_ok($$ select seen_text from public.comment_reports $$, '42501', null, 'the kept words are not for readers');
select is((select count(*)::integer from public.comment_reports), 1, 'a reader sees their own report');
select is((select count(*)::integer from public.comments where id = pg_temp.id('c1')), 1, 'an ordinary report changes nothing');
select is(pg_temp.flags(), '', 'and raises nothing');
select pg_temp.as_reader(1);
select is((select count(*)::integer from public.comment_reports), 0, 'the reported reader learns nothing');
select tests.as_anon();
select throws_ok($$ select * from public.comment_reports $$, '42501', null, 'nor does a guest');

-- ── 2. Flags ──────────────────────────────────────────────────────────────────────────────
select pg_temp.as_reader(3);
select pg_temp.report('c2', 'spoilers');
select is(pg_temp.flags(), '', 'two readers: nothing yet');
select pg_temp.report('c3', 'spam');
select is(pg_temp.flags(), '', 'the same two again: still nothing');
select pg_temp.as_reader(4);
select pg_temp.report('c3', 'harassment');
select is(pg_temp.flags(), '1 three_reporters', 'three different readers within 24 hours: a flag');
select pg_temp.as_reader(5);
select pg_temp.report('c3', 'harassment');
select is(pg_temp.flags(), '1 three_reporters', 'a fourth does not raise a second one');
select tests.as_owner();
select is(private.restriction(pg_temp.id('1001')), null, 'and nobody is restricted by reports');
select pg_temp.as_author();
select public.close_flag((select (l ->> 'id')::uuid from public.moderation_list('flags') l));
select tests.as_owner();
delete from public.comment_reports where reporter_id = pg_temp.id('1005');
select pg_temp.as_reader(5);
select pg_temp.report('c3', 'harassment');
select is(pg_temp.flags(), '', 'a closed flag is not raised again by the same incident');
select tests.as_owner();
update private.report_events set created_at = now() - interval '25 hours';
update private.moderation_flags set closed_at = closed_at - interval '26 hours';
delete from public.comment_reports;
select pg_temp.as_reader(2);
select pg_temp.report('c3', 'spam');
select pg_temp.as_reader(3);
select pg_temp.report('c3', 'spam');
select is(pg_temp.flags(), '', 'reports older than 24 hours do not count');
select pg_temp.as_reader(4);
select pg_temp.report('c3', 'threats');
select is(pg_temp.flags(), '1 serious_report, 1 three_reporters', 'a threat is flagged by itself, and the three readers');
select is((select count(*)::integer from public.comments where id = pg_temp.id('c3')), 1, 'but not hidden without being called urgent');

-- Many reports by one reader.
select tests.as_owner();
insert into public.comments (id, work_id, user_id, body, status)
select pg_temp.id('e' || lpad(n::text, 2, '0')), pg_temp.id('b1'), pg_temp.id('1005'), 'Placeholder row ' || n, 'approved'
from generate_series(1, 12) n;
select tests.as_owner();
delete from private.moderation_flags;
delete from private.comment_attempts;
select pg_temp.as_reader(2);
select pg_temp.pause();
select pg_temp.report('e' || lpad(n::text, 2, '0'), 'spam') from generate_series(1, 5) n;
select throws_ok($$ select pg_temp.report('e06', 'spam') $$, 'PT429', null, 'five reports a minute');
select pg_temp.pause();
select pg_temp.report('e' || lpad(n::text, 2, '0'), 'spam') from generate_series(6, 8) n;
select is(pg_temp.flags(), '', 'nine reports in a day: nothing');
select pg_temp.report('e09', 'spam');
select is(pg_temp.flags(), '2 many_reports', 'the tenth: a flag about the reporter');
select tests.as_owner();
delete from private.moderation_flags;
delete from public.comment_reports;
delete from private.report_events;
delete from public.comments where user_id = pg_temp.id('1005');

-- Attempts to comment, counting the refused ones.
delete from private.comment_attempts;
select pg_temp.as_reader(3);
select pg_temp.pause();
select pg_temp.say('f1', 'Placeholder same words');
select throws_ok($$ select pg_temp.say('f2', 'Placeholder same words') $$, '23514', null, 'the same words are refused as before');
select public.refused_comment('Placeholder same words');
select is(pg_temp.flags(), '', 'twice: nothing');
select public.refused_comment('  placeholder  SAME words ');
select is(pg_temp.flags(), '3 same_comments', 'three times within five minutes: a flag');
select public.refused_comment('Placeholder other ' || n) from generate_series(1, 6) n;
select is(pg_temp.flags(), '3 same_comments', 'nine attempts: nothing more');
select public.refused_comment('Placeholder other 7');
select is(pg_temp.flags(), '3 fast_comments, 3 same_comments', 'ten within a minute: a flag');
select public.refused_comment('Placeholder other 8');
select tests.as_owner();
select is((select times from private.moderation_flags where kind = 'fast_comments'), 2, 'more of it counts up the same flag');
update private.comment_attempts set created_at = now() - interval '6 minutes';
delete from private.moderation_flags;
select pg_temp.as_reader(3);
select public.refused_comment('Placeholder same words');
select is(pg_temp.flags(), '', 'older attempts do not count');
select pg_temp.as_author();
select public.refused_comment('Placeholder author') from generate_series(1, 12);
select is(pg_temp.flags(), '', 'the author is not flagged');

-- ── 3. Hidden for now ─────────────────────────────────────────────────────────────────────
select pg_temp.as_reader(6);
select pg_temp.report('c1', 'threats', true);
select is((select count(*)::integer from public.comments where id = pg_temp.id('c1')), 1, 'an account made today cannot hide anything');
select is(pg_temp.flags(), '1 serious_report', 'but the author is told');
select pg_temp.as_reader(2);
select pg_temp.report('c1', 'spam', true);
select is((select count(*)::integer from public.comments where id = pg_temp.id('c1')), 1, 'nor does "urgent" spam');
select pg_temp.as_reader(3);
select pg_temp.report('c1', 'privacy', true, 'Placeholder explanation');
select is((select count(*)::integer from public.comments where id = pg_temp.id('c1')), 0, 'an urgent, serious report hides the comment');
select is((select count(*)::integer from public.comments where id = pg_temp.id('d1')), 1, 'its reply stays');
select results_eq($$ select id, parent_id from public.comment_placeholders(pg_temp.id('b1')) $$,
  $$ values (pg_temp.id('c1'), null::uuid) $$, 'readers learn that something is hidden there');
select tests.as_anon();
select is((select count(*)::integer from public.comment_placeholders(pg_temp.id('b1'))), 1, 'guests too');
select is((select count(*)::integer from public.comment_placeholders(pg_temp.id('b2'))), 0, 'never for a work one may not read');
select throws_ok($$ select review_since from public.comments $$, '42501', null, 'the mark itself is not readable');
select pg_temp.as_reader(2);
select throws_ok($$ select pg_temp.say('d2', 'Placeholder new reply', 'c1') $$, '23514', null, 'no new reply below it');
select pg_temp.as_reader(1);
select is((select count(*)::integer from public.my_notifications() where kind = 'reply'), 1, 'the notice of the reply stays');
update public.comments set body = 'Placeholder changed' where id = pg_temp.id('c1');
select is((select body from public.comments where id = pg_temp.id('c1')), 'Placeholder first comment', 'its writer cannot change it now');
select tests.as_owner();
select is((select moderated_by from public.comments where id = pg_temp.id('c1')), null, 'who caused it is not kept with the comment');
select is((select count(*)::integer from public.audit_log where action = 'comment.hidden_for_review' and actor_id is null), 1, 'recorded without a name');
select is((select comments from public.work_engagement where work_id = pg_temp.id('b1')),
  (select count(*)::integer from public.comments where work_id = pg_temp.id('b1') and status = 'approved'), 'and the count follows');

-- The author: keep.
select pg_temp.as_reader(1);
select throws_ok($$ select public.moderate_comment(pg_temp.id('c1'), 'keep') $$, '42501', null, 'readers decide nothing');
select tests.authenticate_as(pg_temp.id('a'), 'aal1');
select throws_ok($$ select public.moderate_comment(pg_temp.id('c1'), 'keep') $$, '42501', null, 'nor the author without the second factor');
select pg_temp.as_author();
select is((select (l ->> 'id')::uuid from public.moderation_list('reports') l limit 1), pg_temp.id('c1'), 'the serious one is first in the list');
select results_eq($$ select reports, flags, urgent from public.moderation_counts() $$, $$ values (1, 2, 1) $$, 'and counted (the flag about three reporters too)');
select public.moderate_comment(pg_temp.id('c1'), 'keep');
select results_eq($$ select reports, flags, urgent from public.moderation_counts() $$, $$ values (0, 1, 0) $$, 'only the flag about the account still waits');
select is(pg_temp.told('1003'), 'report_reviewed', 'who reported is told');
select is(pg_temp.mails('report_reviewed'), 0, 'on the site only');
select tests.as_owner();
select is((select detail from public.notifications where user_id = pg_temp.id('1003') and kind = 'report_reviewed'), '{"acted": false}'::jsonb, 'whether something was done, and nothing else');
select pg_temp.as_reader(4);
select pg_temp.report('c1', 'threats', true);
select is((select count(*)::integer from public.comments where id = pg_temp.id('c1')), 1, 'the same words are not hidden a second time');
select pg_temp.as_reader(1);
update public.comments set body = 'Placeholder other words' where id = pg_temp.id('c1');
select pg_temp.as_reader(5);
select pg_temp.report('c1', 'hate', true);
select is((select count(*)::integer from public.comments where id = pg_temp.id('c1')), 0, 'other words can be');
select pg_temp.as_author();
select is((select l -> 'reports' -> 0 ->> 'words' from public.moderation_list('reports') l), 'Placeholder first comment', 'the author sees what had been reported');
select public.moderate_comment(pg_temp.id('c1'), 'keep');

-- Repeated wrong reports, and too many.
select tests.as_owner();
insert into public.comment_reports (comment_id, reporter_id, category, serious) values
  (pg_temp.id('c2'), pg_temp.id('1002'), 'threats', true), (pg_temp.id('c3'), pg_temp.id('1002'), 'threats', true);
update public.comments set status = 'approved' where id in (pg_temp.id('c2'), pg_temp.id('c3'));
update public.comment_reports set outcome = 'dismissed', resolved_at = now() where reporter_id = pg_temp.id('1002');
select pg_temp.as_reader(4);
select pg_temp.say('f4', 'Placeholder fourth reader');
select pg_temp.as_reader(2);
select pg_temp.pause();
select pg_temp.report('f4', 'threats', true);
select is((select count(*)::integer from public.comments where id = pg_temp.id('f4')), 1, 'after two wrong urgent reports a third hides nothing');
select tests.as_owner();
delete from public.comment_reports where comment_id in (pg_temp.id('c2'), pg_temp.id('c3'), pg_temp.id('f4'));
insert into private.report_events (about, reporter, hid) select pg_temp.id('1001'), pg_temp.id('1005'), true from generate_series(1, 3);
select pg_temp.as_reader(5);
select pg_temp.pause();
select pg_temp.report('f4', 'threats', true);
select is((select count(*)::integer from public.comments where id = pg_temp.id('f4')), 1, 'nobody hides a fourth comment in a day');

-- ── 4. Removed ────────────────────────────────────────────────────────────────────────────
select pg_temp.as_reader(3);
select pg_temp.pause();
select pg_temp.say('d3', 'Placeholder second reply', 'c1');
select pg_temp.as_author();
select public.moderate_comment(pg_temp.id('d3'), 'remove');
select tests.as_owner();
select is((select count(*)::integer from public.comments where id in (pg_temp.id('c1'), pg_temp.id('d1'))), 2, 'removing a reply removes only it');
select pg_temp.as_reader(3);
select pg_temp.report('d1', 'spam');
select pg_temp.as_author();
select public.moderate_comment(pg_temp.id('c1'), 'remove');
select tests.as_owner();
select is((select count(*)::integer from public.comments where id in (pg_temp.id('c1'), pg_temp.id('d1'))), 0, 'removing a comment removes its replies');
select is((select count(*)::integer from public.notifications where kind = 'reply' and user_id = pg_temp.id('1001')), 0, 'and their notices');
select is((select count(*)::integer from public.comment_placeholders(pg_temp.id('b1'))), 0, 'without a sign');
select is((select body from private.moderation_evidence where comment_id = pg_temp.id('c1')), 'Placeholder other words', 'the author keeps what it said');
select is((select comments from public.work_engagement where work_id = pg_temp.id('b1')),
  (select count(*)::integer from public.comments where work_id = pg_temp.id('b1') and status = 'approved'), 'the count is right');
select pg_temp.as_reader(2);
select throws_ok($$ select * from private.moderation_evidence $$, '42501', null, 'which readers cannot read');
-- A reader's own deletion leaves the replies, as promised.
select pg_temp.as_reader(1);
select pg_temp.pause();
select pg_temp.say('c4', 'Placeholder fourth comment');
select pg_temp.as_reader(2);
select pg_temp.say('d4', 'Placeholder reply to the fourth', 'c4');
select pg_temp.report('c4', 'harassment');
select pg_temp.as_reader(1);
delete from public.comments where id = pg_temp.id('c4');
select tests.as_owner();
select is((select parent_id is null from public.comments where id = pg_temp.id('d4')), true, 'deleting one''s own comment leaves the reply');
select is((select what from private.moderation_evidence where comment_id = pg_temp.id('c4')), 'withdrawn', 'and a reported one stays with the case');

-- ── 5. The levels ─────────────────────────────────────────────────────────────────────────
delete from public.notifications;
delete from private.outbox;
select pg_temp.as_reader(2);
select throws_ok($$ select public.decide_account(pg_temp.id('1001'), 2, 'spam', 'Placeholder') $$, '42501', null, 'readers cannot decide');
select throws_ok($$ select * from public.moderation_counts() $$, '42501', null, 'or see the numbers');
select throws_ok($$ select * from public.moderation_list('reports') $$, '42501', null, 'or the lists');
select throws_ok($$ select public.moderation_reader(pg_temp.id('1001')) $$, '42501', null, 'or a reader');
select throws_ok($$ insert into public.account_decisions (user_id, level, category, reason) values (pg_temp.id('1001'), 1, 'spam', 'x') $$, '42501', null, 'or write a decision');
select pg_temp.as_author();
select throws_ok($$ select public.decide_account(pg_temp.id('a'), 1, 'spam', 'Placeholder') $$, '42501', null, 'the author cannot be restricted');
select throws_ok($$ select public.decide_account(pg_temp.id('1001'), 6, 'spam', 'Placeholder') $$, '23514', null, 'five levels');
select throws_ok($$ select public.decide_account(pg_temp.id('1001'), 1, 'spam', ' ') $$, '23514', null, 'always with a reason');

-- 1: a warning.
create temp table made (n integer primary key, id uuid);
grant all on made to authenticated;
insert into made select 1, public.decide_account(pg_temp.id('1001'), 1, 'spam', 'Placeholder warning');
select is(public.decide_account(pg_temp.id('1001'), 1, 'spam', 'Placeholder warning'), (select id from made where n = 1), 'pressed twice: one decision');
select pg_temp.as_reader(1);
select pg_temp.pause();
select is((select restriction from public.reader_state()), null, 'a warning restricts nothing');
select lives_ok($$ select pg_temp.say('c5', 'Placeholder fifth comment') $$, 'comments go on');
select is((select count(*)::integer from public.account_decisions), 1, 'the reader can read it');
select is(pg_temp.told('1001'), 'decision', 'is told once');
select is(pg_temp.mails('decision'), 1, 'and by one email');

-- 2 and 3: comments paused.
select pg_temp.as_author();
insert into made select 2, public.decide_account(pg_temp.id('1001'), 2, 'spam', 'Placeholder pause');
select pg_temp.as_reader(1);
select is((select ends_at - made_at from public.account_decisions where level = 2), interval '24 hours', 'level 2 lasts 24 hours');
select is((select restriction from public.reader_state()), 2::smallint, 'it holds');
select throws_ok($$ select pg_temp.say('c6', 'Placeholder sixth comment') $$, 'PT423', null, 'no comment');
select throws_ok($$ select pg_temp.say('c6', 'Placeholder reply', 'd4') $$, 'PT423', null, 'no reply');
select throws_ok($$ update public.comments set body = 'Placeholder edited' where id = pg_temp.id('c5') $$, 'PT423', null, 'no change of an earlier one');
select lives_ok($$ insert into public.reactions (work_id, kind) values (pg_temp.id('b1'), 'loved') $$, 'reactions go on');
select is(private.can_read_work(pg_temp.id('b2')), true, 'and protected reading');
select tests.as_owner();
update public.account_decisions set made_at = made_at - interval '24 hours', ends_at = ends_at - interval '24 hours' where level = 2;
select pg_temp.as_reader(1);
select is((select restriction from public.reader_state()), null, 'after its time it is over by itself');
select pg_temp.pause();
select lives_ok($$ select pg_temp.say('c6', 'Placeholder sixth comment') $$, 'and comments are back, before any job has run');
select tests.as_owner();
select is(private.tell_ended(), 1, 'the job tells the reader');
select is(private.tell_ended(), 0, 'once');
select is(pg_temp.mails('decision_over'), 1, 'by one email');
select pg_temp.as_author();
insert into made select 3, public.decide_account(pg_temp.id('1001'), 3, 'harassment', 'Placeholder week');
select tests.as_owner();
select is((select ends_at - made_at from public.account_decisions where level = 3), interval '7 days', 'level 3 lasts 7 days');

-- 4: suspended.
select pg_temp.as_author();
insert into made select 4, public.decide_account(pg_temp.id('1001'), 4, 'harassment', 'Placeholder month');
select tests.as_owner();
select is((select over_how from public.account_decisions where level = 3), 'replaced', 'a new restriction takes the place of the earlier one');
select is((select ends_at - made_at from public.account_decisions where level = 4), interval '30 days', 'level 4 lasts 30 days');
select pg_temp.as_reader(1);
select throws_ok($$ select pg_temp.say('c7', 'Placeholder') $$, 'PT403', null, 'suspended: no comment');
select throws_ok($$ insert into public.reactions (work_id, kind) values (pg_temp.id('b1'), 'beautiful') $$, 'PT403', null, 'no reaction');
select throws_ok($$ select pg_temp.report('d4', 'spam') $$, 'PT403', null, 'no report');
select throws_ok($$ select public.redeem_work_key(pg_temp.id('b2'), 'placeholder key 1') $$, 'PT403', null, 'no unlocking');
select is(private.can_read_work(pg_temp.id('b2')), false, 'no protected reading');
select is(private.can_read_work(pg_temp.id('b1')), true, 'public works stay open');
select lives_ok($$ delete from public.comments where id = pg_temp.id('c6') $$, 'one''s own comments can be deleted');
select lives_ok($$ select * from public.my_notifications() $$, 'notices can be read');
select lives_ok($$ update public.profile_settings set reply_emails = false where user_id = auth.uid() $$, 'and preferences changed');

-- ── 6. Changing a decision ────────────────────────────────────────────────────────────────
select throws_ok($$ select public.change_decision((select id from made where n = 4), 'end') $$, '42501', null, 'not by the reader');
select pg_temp.as_author();
select throws_ok($$ select public.change_decision((select id from made where n = 4), 'reduce', 5) $$, '22023', null, 'reducing goes down');
select public.change_decision((select id from made where n = 4), 'reduce', 3);
select tests.as_owner();
select is((select ends_at - made_at from public.account_decisions where id = (select id from made where n = 4)), interval '7 days', 'counted from the beginning');
select pg_temp.as_reader(1);
select is(private.can_read_work(pg_temp.id('b2')), true, 'protected reading is back');
select throws_ok($$ select pg_temp.say('c7', 'Placeholder') $$, 'PT423', null, 'comments are not');
select pg_temp.as_author();
select public.change_decision((select id from made where n = 4), 'end');
select throws_ok($$ select public.change_decision((select id from made where n = 4), 'end') $$, 'PT409', null, 'once');
select pg_temp.as_reader(1);
select is((select restriction from public.reader_state()), null, 'ended early');
select matches(pg_temp.told('1001'), 'decision_changed:ended_early, decision_changed:reduced', 'the reader hears of both');

-- 5: without an end.
select pg_temp.as_author();
insert into made select 5, public.decide_account(pg_temp.id('1001'), 5, 'threats', 'Placeholder for good');
select tests.as_owner();
update public.account_decisions set made_at = made_at - interval '10 years' where level = 5;
select is(private.restriction(pg_temp.id('1001')), 5::smallint, 'level 5 does not end by itself');

-- ── 7. Appeals ────────────────────────────────────────────────────────────────────────────
delete from public.notifications;
delete from private.outbox;
select pg_temp.as_reader(2);
select throws_ok($$ select public.appeal_decision((select id from made where n = 5), 'Placeholder') $$, '42501', null, 'not for somebody else');
select is((select count(*)::integer from public.account_decisions), 0, 'whose decision is not even visible');
select pg_temp.as_reader(1);
select public.appeal_decision((select id from made where n = 5), 'Placeholder appeal');
select throws_ok($$ select public.appeal_decision((select id from made where n = 5), 'Placeholder again') $$, '23505', null, 'one appeal per decision');
select throws_ok($$ insert into public.appeals (decision_id, user_id, body) values ((select id from made where n = 4), auth.uid(), 'x') $$, '42501', null, 'only this way');
select is(pg_temp.mails('author_appeal'), 1, 'the author gets an email');
select throws_ok($$ select public.answer_appeal((select id from made where n = 5), 'overturned', 'Placeholder') $$, '42501', null, 'the reader cannot answer it');
select pg_temp.as_reader(2);
select is((select count(*)::integer from public.appeals), 0, 'nobody else sees it');
select pg_temp.as_author();
select is((select l -> 'appeal' ->> 'body' from public.moderation_list('appeals') l), 'Placeholder appeal', 'the author does');
select public.answer_appeal((select id from made where n = 5), 'upheld', 'Placeholder answer');
select throws_ok($$ select public.answer_appeal((select id from made where n = 5), 'upheld', 'Placeholder') $$, 'PT409', null, 'answered once');
select pg_temp.as_reader(1);
select is((select outcome || ' ' || answer from public.appeals), 'upheld Placeholder answer', 'the reader reads the outcome');
select throws_ok($$ select public.appeal_decision((select id from made where n = 5), 'Placeholder again') $$, '23505', null, 'and has no second appeal');
select pg_temp.as_author();
select public.reopen_appeal((select id from made where n = 5), 'Placeholder new evidence');
select is((select appeals from public.moderation_counts()), 1, 'the author can open it again');
select public.answer_appeal((select id from made where n = 5), 'reduced', 'Placeholder second answer', 4);
select tests.as_owner();
select is((select level from public.account_decisions where id = (select id from made where n = 5)), 4::smallint, 'reduced');
select pg_temp.as_author();
select public.reopen_appeal((select id from made where n = 5));
select public.answer_appeal((select id from made where n = 5), 'overturned', 'Placeholder third answer');
select pg_temp.as_reader(1);
select is((select restriction from public.reader_state()), null, 'overturned: the account is restored');
select is(pg_temp.told('1001'), 'appeal_answered:overturned, appeal_answered:reduced, appeal_answered:reopened, appeal_answered:reopened, appeal_answered:upheld', 'each step is told once');
select is(pg_temp.mails('appeal_answered'), 5, 'and sent once');
select tests.as_owner();
select private.set_server_key(repeat('ab', 32));
select set_config('request.headers', json_build_object('x-site-key', repeat('ab', 32))::text, true);
select is((select count(*)::integer from public.claim_mail(50) m where m.kind = 'appeal_answered'
  and m.detail ->> 'reason' = 'Placeholder for good' and m.detail ->> 'answer' = 'Placeholder third answer'), 5,
  'the email gets the reason and the answer when it is collected');
select is((select count(*)::integer from private.outbox where detail::text like '%Placeholder%'), 0, 'the queue itself holds no words');
select ok((select bool_or(note like '%Placeholder answer%') from private.decision_events where what = 'reopened'), 'earlier answers stay in the history');
select ok((select count(*) >= 10 from public.audit_log where action like 'account.%' and actor_id = pg_temp.id('a')), 'every step is recorded');

-- ── 8. After an account is deleted ────────────────────────────────────────────────────────
select pg_temp.as_author();
insert into made select 6, public.decide_account(pg_temp.id('1001'), 2, 'spam', 'Placeholder running');
select tests.as_owner();
delete from auth.users where id = pg_temp.id('1001');
select is((select count(*)::integer from private.moderation_archive), 5, 'five resolved cases stay, not the running one');
select columns_are('private', 'moderation_archive', array['id', 'category', 'level', 'how', 'appeal', 'month', 'expires_at'], 'no account, name, text or day');
select is((select count(*)::integer from private.moderation_archive where expires_at = now() + interval '90 days'), 5, 'for 90 days');
select is((select count(*)::integer from private.moderation_evidence where user_id = pg_temp.id('1001'))
  + (select count(*)::integer from public.account_decisions) + (select count(*)::integer from public.appeals)
  + (select count(*)::integer from private.decision_events), 0, 'everything else is gone');
select pg_temp.as_author();
select is((select count(*)::integer from public.moderation_list('archive')), 5, 'the author can see them');
select tests.as_owner();
update private.moderation_archive set expires_at = now();
select pg_temp.as_author();
select is((select count(*)::integer from public.moderation_list('archive')), 0, 'until they expire');
select throws_ok($$ select * from public.moderation_list('everything') $$, '22023', null, 'only known lists');
select is((select count(*)::integer from public.moderation_list('evidence')) > 0, true, 'evidence about others is still there');
select is(public.moderation_reader(pg_temp.id('1002')) ->> 'name', 'Placeholder Reader 2', 'one reader with their case');
select is(public.moderation_reader(pg_temp.id('1001')), null, 'a deleted one is not there');

select * from finish();
rollback;
