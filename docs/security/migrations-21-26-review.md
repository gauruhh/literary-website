# Migrations 21 to 26 security review: messages, policies, moderation, support, retention

**Date:** 2026-12-28, 25 and 26 again on 2026-12-29 · **Phase:** 7, P7-8 B (batches 2 to 4) · **Status:** prepared and reviewed; **not applied** to any
hosted project. Design: `docs/plans/four-batches-design.md`. This is my own review of my own work; an independent one is
recommended before the owner applies them.

| | File | SHA-256 | Tests |
|---|---|---|---|
| 21 | `20261228120000_reader_messages.sql` | `153f1c868db61021e27f897896b751299cfa045ff35baac510228a06f96e63a9` | `210_reader_messages` |
| 22 | `20261228130000_policies_terms.sql` | `1b964902b8671026b8cc60516d6c1e256a7c085e44c49b22b4ddf8dc85070f8a` | `220_policies_terms` |
| 23 | `20261228140000_analytics_audience.sql` | `f5551e8db3a422e4629c1ee37aee0e5cad4fc1e230c2472c96567c2cc916aae9` | `230_analytics_audience` |
| 24 | `20261228150000_moderation.sql` | `941b642cec17b7896145f879f928cd3be01c3119be05f65bdd18b18364c7d6cb` | `240_moderation` |
| 25 | `20261228160000_support.sql` | `b9eb600df060b8b493f37f920c4f70e274ee6f59b7b2356e1eafd09da02f0bea` | `250_support` |
| 26 | `20261228170000_retention.sql` | `05c60e40404e5fbeb19a56479531b68684e0e9f085c37385760c9a19c132dd71` | `260_retention` |

In the browser: `e2e-auth/community.spec.ts`, `help-requests.spec.ts`, `zy-terms.spec.ts`.

## Who may do what

| Who | May |
|---|---|
| Visitors | Read published policy versions; see that a comment is hidden (never its words or its author) |
| A guest with their request's link | That one request, its messages and pictures, for 30 days at most and not after it has closed |
| A signed-in reader | Their own notices, decisions, appeals, acceptances and requests; nothing about who reported them |
| The site's server | With `SITE_SERVER_KEY`: collect emails that are due, open a guest's request, run the jobs. Nothing else |
| The administrator, with the second factor | Decisions, answers, policies, everything in the Studio's new pages |

- Every function checks for itself; the `public` ones are INVOKER wrappers, the `private` ones DEFINER with
  `search_path = ''` and qualified names. Tables have row security and explicit privileges (`010_schema_guards`).
- The service-role key is not used. The server key is compared as SHA-256; without it, or with a wrong one, the same
  functions refuse. If it leaks: guests' addresses and texts could be asked for only together with a request's own link;
  emails that are due (addresses included) could be collected. Remedy: `private.set_server_key()` with a new value.

## What was looked at

| Check | Verdict |
|---|---|
| Restrictions and waiting Terms | Enforced by triggers and policies, so also for direct requests; the page only explains. An open session is no way around them |
| Anonymity of reports | No reader-visible table, notice, email or export names a reporter. The administrator sees the name |
| Reports as a weapon | A report restricts nobody. Hiding by a serious report is limited (account older than a day, three comments a day, not after two dismissed ones), and a comment the author restored is not hidden again |
| Hidden comments | The public page gets a placeholder without words and name; readers' exports keep their own words |
| Emails | Never contain a reply, a message or a comment; links lead to pages that check again. Unsubscribing needs a press, so a scanner that opens links changes nothing |
| Guests' links | 32 random bytes, kept as a hash only, moved from the address into an HttpOnly cookie at once, renewed with every email |
| Reference numbers | Open nothing; they can be guessed by design and are only for talking about a request |
| Pictures | Recognised by content, drawn anew (no camera, place or text data), private bucket, one ticket per file and minute, `nosniff`, no caching |
| Terms | Only the version in force can be accepted; the record holds account, version and time |
| Deleting an account | Decisions, notices, appeals and acceptances go; requests stay closed without a sender; an anonymous case record (level, category, dates) for 90 days |
| Retention | Counts only until the owner switches it on; at most 500 rows of each kind in a run |
| Volume | Reports, requests, messages, notices and attempts all have limits; lists are read in pages |

## Findings

None blocking.

- **N1.** Comments that a direct request to the database has refused are not counted for the "ten in a minute" flag (the
  refusal undoes the count). The website's own attempts are counted. The refusal itself always holds.
- **N2.** A permanent suspension ends with the account. Someone can register again with the same or another address; the
  site keeps nothing that would recognise them, on purpose (privacy). Owner decision if this is ever misused.
- **N3.** A suspended reader can still change their name and picture. Nothing new of theirs is shown elsewhere except next
  to comments that are already public.
- **N4.** *Settled by the owner, 2026-12-29:* open help requests are never closed because of time alone. Migration 25 has the
  columns `closed_at` and `reviewed_at` and one new function, `support_review(request, close)`: administrator with the second
  factor only, refused for a request that is not without news, closing refused before 90 days, every use in the audit log.
  Migration 26 counts the 12 months from the final closure. Tested in `250_support` (section 9) and `260_retention`.
- **N5.** `/api/jobs` and the server key are only as safe as the hosting settings that hold them.
- **N6.** The first call from an email to a guest carries the link's key in the address (`/help/request/open?key=…`), and
  so does the unsubscribe link its code. The site moves the key into a cookie at once, but a hosting log could keep the
  address. The link ends after 30 days at most. **Before launch:** make sure that the hosting's log leaves out queries of
  `/help/request/open`, `/reply-emails` and `/auth/confirm`, or is kept briefly (part of the open access-log review).

## Order and Backups (owner)

1. A successful Backup, with originals if any were added since the last one.
2. 17, 18, 19, 20 as reviewed before, then 21 to 26 in order. 21 to 26 do not depend on 17 to 20.
3. `private.set_server_key('…')` in the SQL Editor (`docs/runbooks/regular-jobs.md`).
4. A Backup afterwards. Retention stays off.

Until then the website works as before; the new pages say that they are not available yet.
