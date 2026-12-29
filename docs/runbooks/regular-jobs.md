# Regular jobs: emails that are due, and retention

Prepared 2026-12-28 (batches 2 to 4). **Nothing here is switched on.** It needs migrations 21 to 26, a hosting
place and an email provider, all of which wait for the owner (Phase 8).

## What it does

One address, `POST /api/jobs`, called every minute by a scheduler. Each call:

1. tells readers whose restriction has run out;
2. removes technical leftovers (fingerprints for limits, used file tickets, expired guest links, pictures that never
   arrived);
3. counts what the retention periods would delete, and **deletes nothing** until the owner switches it on (below);
4. deletes stored pictures whose request is gone;
5. sends the emails that are due (replies five minutes after the first one, decisions, policies, help requests).

Two calls at the same time do each thing once. The answer holds numbers only: no names, addresses or texts.
Without the right secret the address answers 404, like a page that does not exist.

Most emails do not wait for it: the site sends them right after the action that caused them. Without a scheduler,
three things stay undone: grouped emails about replies, later attempts for emails the provider refused, and the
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

If a value is missing, the site keeps working: help requests say that they cannot be sent yet, and no email leaves.

## Retention

| What | Kept | Counted from |
|---|---|---|
| Security records (audit log) | 90 days | the entry |
| Help requests with messages and pictures | 12 months | the final closure: 14 days after they were resolved, or the later closure if they were reopened |
| Guests' requests that were never confirmed | 2 days | sending |
| Notices in the account | 90 days | the notice; a running restriction and an open appeal stay visible |
| Resolved reports; kept words of reported comments | 90 days | resolving; not while the case is open |
| Anonymous case records of deleted accounts | 90 days | deletion |
| Finished rows of the email queue (no address, no content) | 30 days | sending |

**Open help requests never end by themselves** (owner, 2026-12-29). Without a new message the Studio's Support page points
them out: after 30 days a reminder, after 60 days for review, after 90 days first in the list, for the administrator to
decide about closing. "Keep it open" is quiet for 30 days. "Close it" (from 90 days on) tells the sender, who can write
back for 14 days. Privacy, safety, copyright and appeal requests carry a note that each one is looked at individually.
The reminders are counted when the page is opened, so they need no scheduler; no email is sent for them.

Decisions and appeals stay while the account exists.

Look first, always, in the SQL Editor:

```sql
select * from private.retention_due();
```

Switch on only after a successful Backup, and only when these numbers look right. **This deletes for good.**

```sql
update private.site_settings set retention_enabled = true;
```

Off again: the same line with `false`. At most 500 rows of each kind go in one call, so a first run is spread out.

Server logs belong to the hosting provider and are set there (90 days at most). Backups are separate:
`docs/runbooks/backup-restore.md`.
