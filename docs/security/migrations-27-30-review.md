# Migrations 27 to 30 security review: the 20 decisions of 2026-12-30

**Date:** 2026-12-30 · **Phase:** 7, P7-8 B · **Status:** prepared and reviewed; **not applied** to any hosted project.
This is my own review of my own work; an independent one is recommended before the owner applies them.

| | File | SHA-256 | Tests |
|---|---|---|---|
| 27 | `20261230120000_age_and_left_threads.sql` | `28d4b5211127f9e7ae925695388275a6e88a6255a3f0ce53c784876acfdc0da9` | `270_age_and_left_threads` |
| 28 | `20261230130000_barred_emails.sql` | `7f3294130133d36d4c1606b58c21e43ce335a4db4f1ae3ba1140ca8f4f70dd00` | `280_barred_emails` |
| 29 | `20261230140000_recovery.sql` | `183719e88c7301821beabcc0cd5fd95401c9995c90ff717b0e9d881c7e73025d` | `290_recovery` |
| 30 | `20261230150000_periods.sql` | `a2a540611176d8cf46e705c678902ba7dd26c4ba89a8387ce0ca704a84d8b3f3` | `300_periods` |

In the browser: `e2e-auth/left-threads.spec.ts`, `barred-emails.spec.ts`, `help-requests.spec.ts`,
`reader-account.spec.ts`. Backups: `.github/workflows/backup-restore-test.yml`.

## What each one does, and what it needs

| | Decisions | Adds | Depends on |
|---|---|---|---|
| 27 | 12, 16, 18 | The age a reader confirmed (13, with the time) in `profile_settings`; `private.comment_gaps`: the place of a deleted comment while a reply of somebody else is there | 2, 13, 24, 26 |
| 28 | 14, 19 | Marks of addresses of permanently suspended, then deleted accounts. **Off until a secret key exists** | 24, 27, Supabase Vault |
| 29 | 5, 13 | The list of deletions, closing and opening a restored database, the log of backups | 20, 25, 26, 28 |
| 30 | 4, 6, 8, 9, 10, 15, 19 | Every period in one function; earlier reminders for privacy requests; the rest of the download | 15, 23 to 29 |

No existing row is changed by any of them. Nobody gets an age confirmation they never gave.

## Who may do what

| Who | New |
|---|---|
| Visitors | See that a comment is no longer available, only where a reply is left. No name, time of deletion or number |
| A signed-in reader | `my_records()`: their own records, nothing about who reported them or about flags |
| The site's server | With the server key: `refuse_registration`: told whether an address is refused, so it can answer everybody the same |
| The administrator, with the second factor | Backups noted and copies recorded; allow an address again; how many are kept back, never which |
| The database's owner only (SQL Editor, the backup job) | `deletion_list`, `recovery_close/left/reapply/open`, `note_backup` |

## What was looked at

| Check | Verdict |
|---|---|
| What a gap reveals | A random number of its own, the work, the time of the old comment (for the order only, not in the public answer), no account |
| Who may fill `gap_id` | Nobody: the trigger overwrites it on insert, and readers have no privilege to change it |
| Finding out whether an address is barred | Same answer, a random delay of the same length, no message in the page. The mailbox itself is told once a day at most |
| Registering around the site | Such an account is suspended from its first second; changing an existing account's address to a barred one is refused |
| A stolen backup | Holds the marks but not the key; the backup job stops if any other secret is in Vault, and never writes this one |
| A stolen list of deletions | Random numbers, times and marks. No name, address or text (checked in the restore test) |
| Running the recovery on the live site by mistake | `reconcile-deletions.sh` refuses an open database; `recovery_reapply` does too |
| An old or damaged list | Refused, nothing changed, the database stays closed |
| Repeating it | Changes nothing. A suspended account that hangs on a mark stays suspended (found and corrected in this review) |
| Closing | `USAGE` on the schema `public` is taken from visitors and readers, so every table and function is refused at once |
| Retention | Still counts only. An open case about the account keeps flags and kept words; nothing keeps them without end |
| The switch-off of the Studio's deletion warning | The newest own copy can never be marked as deleted |

## Findings

None blocking.

- **N1.** While a restored database is closed, the sign-in service of that project still answers by itself. Nothing can
  be read with such a session. The runbook says not to publish the address before the end.
- **N2.** If a project is lost completely, deletions since the last nightly list are unknown (at most a day).
- **N3.** Marks do not treat `name+1@example.com` as `name@example.com`. On purpose: guessing would hit other people.
- **N4.** A gap keeps the time of the deleted comment as long as somebody's reply stays there. The Privacy Policy says so.
- **N5.** Kept words of a removed comment can end a few days before the time to appeal does, when a restriction has
  already run out. While a restriction runs or an appeal is open they stay.
- **N6.** `reaction_picture()` (migration 20) gives a signed-in reader who may open the work a storage path that contains
  the other reader's account number. The website never shows it. The number opens nothing.
- **N7.** The age is what the sign-up form sent. A direct request to the sign-in service can leave it out; then no
  confirmation is recorded, and that is visible.

## Order and Backups (owner)

After 21 to 26 (and 17 to 20 before them): 27, 28, 29, 30, in this order, between two successful Backups. Nothing is
switched on by applying them: the deletion of old records, the marks and the regular job each need their own step
(`docs/runbooks/regular-jobs.md`).
