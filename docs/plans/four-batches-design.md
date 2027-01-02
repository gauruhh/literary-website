# Four batches: technical design

Date: 2026-12-28 · Working design for the owner's request of the same day (checklist 3.17). The migrations here are
prepared and tested in an isolated local database only. **The owner applies them, after 17 to 20.**

## 1. Rules for everything below

- The database decides; a hidden button is not a rule. Row-level security on every table, functions for every write.
- The site still has no service-role key. What only the site's own server may do (hand out unsent emails, open a guest's
  request, run the regular jobs) asks for a **server key**: a random value in the server's settings (`SITE_SERVER_KEY`),
  sent in the header `x-site-key`; the database keeps only its SHA-256. Without it these functions refuse.
- If the migrations are not applied, the new parts say that they are not available, and everything older works as before.
- Nothing is deleted by a timer until the owner switches it on (`private.site_settings.retention_enabled`, off). Limits in
  time that are rules (a restriction's end, a link's end, 90 days of notices) hold without any timer.

## 2. Migrations, in order

| # | File | What |
|---|---|---|
| 21 | `20261228120000_reader_messages` | Server key, notifications, email queue with leases and retries, preference and unsubscribe |
| 22 | `20261228130000_policies_terms` | Published policy versions, acceptance records, `private.part_allowed()` |
| 23 | `20261228140000_analytics_audience` | Country and device totals |
| 24 | `20261228150000_moderation` | Report categories, flags, temporary hiding, decisions, appeals, anonymous records |
| 25 | `20261228160000_support` | Requests, conversations, pictures, limits, guest links |
| 26 | `20261228170000_retention` | The periods in one place, counting only until switched on |

## 3. Notifications and email

- `public.notifications`: one row per notice, pointing to what it is about; no text and no name is copied. A reply's row
  disappears with the reply (foreign key); a hidden reply is left out when reading.
- `private.outbox`: one row per email, with an address only for guests; readers' addresses are read when sending. A row
  is claimed for five minutes, retried up to six times with growing pauses, and never claimed twice at once.
- Replies: the first reply opens a row due in five minutes; later ones join it. What is in the email is decided when it is
  sent: unread, not deleted, not hidden, still readable for the recipient, preference on. Nothing left: no email.
- Important messages are due at once.
- `POST /api/jobs` (secret `JOBS_SECRET`) runs what is due. After a warning, an answer or a new request the server also
  tries at once. The five-minute rule and the notice of an ended restriction need a scheduler that calls it every minute.

## 4. Policies

- The text in the repository is the next version (now a draft). Publishing copies both languages into
  `public.policy_versions`, which nobody can change afterwards; the pages show the version in force from there.
- A significant change needs 14 days, or a written urgent reason. It gives every reader a notice and an email and shows a
  line at the top of the site. A small correction does neither.
- Terms: from the day a significant version takes effect, `private.part_allowed()` refuses comments, reactions, new and
  used protected access until the reader has accepted it. Reading public works, policies, help, a copy of the data,
  deletion and signing out stay open.

## 5. Moderation

- Five levels in `public.account_decisions`; they end by comparing the time, nothing has to run. Levels 2 and 3 stop
  comments; 4 and 5 everything signed-in except notices, appeals, preferences, data and deletion.
- Reports never restrict anyone. Flags point to an account once per kind until closed.
- The existing limits (5 comments a minute, no identical comment within a day) stay. Attempts they refuse are counted
  too, so ten in a minute and three identical ones in five minutes still raise a flag.
- Temporary hiding needs a serious report by a reader who registered more than a day ago, has not had two serious reports
  dismissed in 90 days, and has not hidden three comments that day; a comment the author has restored is not hidden again.
- Removing a comment as a moderator removes its replies. A reader who deletes their own comment or account leaves other
  readers' replies in place, as promised before.

## 6. Support

- Reference `GAU-2026-00125` for talking about a request. Opening one needs the account, or the guest's link: a random key
  of 32 bytes, kept only as a hash, renewed with every email, valid 30 days (14 days after an answer that resolved it).
- Pictures: at most three of 5 MB; JPEG, PNG and WebP by content; drawn anew without location or camera details; private
  bucket. The server moves a file only with a ticket for that one file, valid for a minute.
- Limits: 5 an hour per account, 3 an hour per guest's address; more than 3 an hour from one network must be confirmed
  through the email link instead of being refused; the same words within ten minutes count once.

## 7. Retention

The periods, their starting points and the switch are in `docs/runbooks/regular-jobs.md`; migration 26 holds them in
one function. Nothing is deleted until the owner switches it on. Decisions still open:

- **Help requests** (decided by the owner, 2026-12-29): the 12 months count from the final closure. Open requests never
  close by themselves; the Studio points them out after 30, 60 and 90 days without news (`docs/runbooks/regular-jobs.md`).
- **Decisions and appeals** stay while the account exists, because repeated violations lead to stricter levels. The
  privacy draft says so.
- **A deleted account's help requests** stay closed, without the account, until their 12 months are over. A reader who
  wants them gone earlier asks for it; the Studio can delete one request at once.
- **A comment's replies:** a comment the author removes takes its replies with it. A reader who deletes their own comment or account does
  not take other readers' replies with them, as the deletion page promises.
