# Regular jobs: emails that are due, and retention

Prepared 2026-12-28, extended 2026-12-30. **Nothing here is switched on.** It needs migrations 21 to 33, a hosting
place and an email provider, all of which wait for the owner (Phase 8).

## What it does

One address, `POST /api/jobs`, called every minute by a scheduler. Each call:

1. tells readers whose restriction has run out;
2. removes technical leftovers, **always, whatever the switch below says**: fingerprints for limits, used file tickets,
   expired guest links, pictures that never arrived, and the statistics' codes of the days before (they may not
   be kept). None of them is a text, an account or a total;
3. counts what the periods in the table under "Retention" would delete, and deletes **none of that** until the owner switches it on.
   Since migration 32 this includes the daily totals of the statistics, which were deleted after 25 months without the
   switch before (independent review, finding 9);
4. deletes stored pictures whose request is gone;
5. sends the emails that are due (replies five minutes after the first one, decisions, policies, help requests);
6. if a place outside is set up: sends a sealed note about every deletion that is not known to have arrived there, then the
   sealed list of deletions and choices when something changed
   (`docs/runbooks/backup-restore.md`, section 5 E).

Two calls at the same time do each thing once. The answer holds numbers only: no names, addresses or texts.
Without the right secret the address answers 404, like a page that does not exist.

Most emails do not wait for it: the site sends them right after the action that caused them. Without a scheduler,
four things stay undone: a deletion that could not be recorded outside at once stays unrecorded, grouped emails about replies, later attempts for emails the provider refused, and the
notice that a restriction has ended (the restriction itself ends on time by itself).

## Setting it up (Phase 8, by the owner)

1. Make two different values, each with `openssl rand -hex 32`. Put them into the hosting settings as
   `SITE_SERVER_KEY` and `JOBS_SECRET`. Never into the code, never with `NEXT_PUBLIC_` in front.
2. In the Supabase SQL Editor, once: `select private.set_server_key('<the value of SITE_SERVER_KEY>');`
   The database keeps only its fingerprint. Run it again whenever the value changes.
3. Give a scheduler the address `https://<the site>/api/jobs`, the method POST, the header
   `Authorization: Bearer <JOBS_SECRET>` and one call a minute. What fits depends on the hosting plan; some free plans
   allow one scheduled call a day only. Free alternatives are Supabase's own `pg_cron` with `pg_net`, or a scheduled
   GitHub Actions workflow (every five minutes at best, and not punctual). The choice is an owner decision.
4. The email provider: `docs/runbooks/gauruh-email-setup.md`.

**Is it running?** The Studio's dashboard says when the jobs last ran and warns after a day without them, as it does for
backups.

**Its answer:** 200: all is well. 401: the wrong secret. 503: something is wrong, also when only the place outside is meant to know the
deletions and does not (`backup-restore.md`, section 5 E). The rest of the work of that minute is done all the same, so the scheduler must keep
calling after a 503, and tell the owner after several in a row.

If a value is missing, the site keeps working: help requests say that they cannot be sent yet, and no email leaves.

## Retention

| What | Kept | Counted from |
|---|---|---|
| Security records (audit log) | 90 days | the entry |
| Registrations whose address was never confirmed (migration 31) | 30 days | registering; a day longer if a new link was just sent |
| Words of a comment the author hid or removed | 90 days | hiding or removing; longer while the account has a running restriction or an open case or appeal, also about something else |
| Automatic flags | 90 days | the flag; not while a case about the account is open |
| Daily totals of the statistics | 25 months | the day |
| Marks of addresses that may not register again | 12 months | deletion of the account |
| The list of deletions | 90 days | the deletion; longer while an older backup of your own is recorded, or while none is recorded |
| Help requests with messages and pictures | 12 months | the final closure: 14 days after they were resolved, or the later closure if they were reopened. A restored copy takes the very days from the list |
| Guests' requests that were never confirmed | 2 days | sending |
| Notices in the account | 90 days | the notice; a running restriction and an open appeal stay visible |
| Resolved reports; kept words of reported comments | 90 days | resolving; the words not while a case about the account is open |
| Anonymous case records of deleted accounts | 90 days | deletion |
| Finished rows of the email queue (no address, no content) | 30 days | sending |

**Open help requests never end by themselves** (owner, 2026-12-29). Without a new message the Studio's Support page points
them out: after 30 days a reminder, after 60 days for review, after 90 days first in the list, for the administrator to
decide about closing. "Keep it open" is quiet for 30 days. "Close it" (from 90 days on) tells the sender, who can write
back for 14 days. Privacy, safety, copyright and appeal requests carry a note that each one is looked at individually.
The reminders are counted when the page is opened, so they need no scheduler; no email is sent for them.

**About privacy the days are shorter** (owner, 2026-12-30, decision 15): 7 days after the request arrived a reminder, 14
days high priority, 21 days urgent. They count from the arrival (or the last reopening), also when messages went back
and forth. A law may set an earlier date; the reminders never replace it.

Decisions and appeals stay while the account exists. A **confirmed** account is never deleted because nobody used
it (decision 20). A registration whose email address was never confirmed ends after 30 days (owner, 2026-12-30, E1): only
accounts without a confirmed address, without any sign-in and without a role.

The numbers live in `private.kept_for()` (migration 31, before that 30) and in `src/config/policy-values.ts`; a test compares both with
the policies in both languages (`docs/legal/keeping-policies-true.md`).

## Addresses that may not register again (decisions 14 and 19)

**Off until the owner's professional advice** (question 14 in `docs/plans/policy-corrections.md`). When the account of a
permanently suspended reader is deleted, the database can keep a coded mark of its email address for 12 months. The mark
cannot be turned back into the address without a secret key, and nothing about the device or the network is kept.

Switch on, once, in the SQL Editor:

```sql
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'email_mark_key');
```

Then read it once and keep it in your password manager, apart from the backups (no backup holds it):

```sql
select decrypted_secret from vault.decrypted_secrets where name = 'email_mark_key';
```

Off again: delete that secret in the dashboard (Vault). Existing marks are then ignored and end after 12 months.
After a restore put the **same** value back: `select vault.create_secret('<the kept value>', 'email_mark_key');`

Studio → Moderation → Restrictions says how many addresses are kept back and allows one again (after a successful
appeal by email, for example). A changed plus-address (`name+1@…`) counts as another address.

Look first, always, in the SQL Editor:

```sql
select * from private.retention_due();
```

Switch on only after a successful Backup, and only when these numbers look right. **This deletes for good.** After a restore the switch is
off: first read "Before periods end again" in `docs/runbooks/backup-restore.md`, section 5 E.

```sql
update private.site_settings set retention_enabled = true;
```

Off again: the same line with `false`. At most 500 rows of each kind go in one call, so a first run is spread out (the daily
totals of the statistics go at once; what belongs to a deleted row goes with it).

Server logs belong to the hosting provider and are set there (90 days at most). Backups are separate:
`docs/runbooks/backup-restore.md`.
