# Migration 31 security review: the final corrections of 2026-12-30

**Date:** 2026-12-30 · **Phase:** 7, P7-8 B · **Status:** prepared and reviewed; **not applied** to any hosted project.
This is my own review of my own work; an independent one is recommended before the owner applies it.

`20261230160000_final_corrections.sql`
SHA-256 `e18e518ff90aa67d90ff20f790d3a6d5c4bafd2b4cf72290c94ea0cc0e82b012`
Tests: `supabase/tests/310_final_corrections.test.sql`, and 000, 010, 260, 270, 290 adapted to it. In the browser:
`e2e-auth/age-declaration.spec.ts`, `community.spec.ts`. The copy outside: `src/lib/recovery/copy.test.ts`.
Needs migrations 1 to 30; the order is 17 to 31 between two successful Backups with originals.

## What it does

| Part | Owner's section | Adds |
|---|---|---|
| Registrations nobody confirmed | 1 (E1) | They end 30 days after registering. Counted only, like every period, until the owner switches deletion on |
| The age | 5 | An account made without the declaration may not comment, react, open protected works or change its name or picture until it is given |
| Recovery | 4 | The list also holds decisions, hidden comments, reply emails switched off, accepted Terms and access; the last list; a lost database; the copy outside |
| Files | 7 | `recovery_files_lost()`: shows letters instead of lost pictures and lists open requests to ask again |

**Existing rows.** `profile_settings.age_due` is new and **false for every account that exists**: nobody is asked
afterwards, and no confirmation is made up. No other row changes.

## Who may do what

| Who | New |
|---|---|
| Visitors | Nothing |
| A signed-in reader | `declare_age(13)`: writes their own declaration once, with the database's time; `reader_state()` says whether it is missing. They cannot change `age_due` themselves |
| The site's server | With the server key: `recovery_copy()` (the list, when it changed) and `recovery_copied()` (the note that it arrived). Refused in a browser, also in the administrator's |
| The database's owner only | `recovery_close('source')`, `recovery_open(true)`, `recovery_files_lost()` |

## What was looked at

| Check | Verdict |
|---|---|
| Registering straight at the login service | The account exists, but takes part in nothing until the declaration. Reading, reporting, help, its data, deletion, sign-in and password recovery stay open |
| Accepted Terms of such an account | None is recorded, because nobody showed them; once published Terms apply, it is asked for them after the age |
| Sending `age_declared` in a direct request | Possible: it is a declaration, as the box on the page is. Nothing here checks a person's age, and the policy says so |
| A real reader's unconfirmed registration | Ends only without a confirmed address, without any sign-in, without a role, and not within a day after a new link was sent. The address is free again at once |
| Confirmed accounts nobody uses | Never touched (tested) |
| What the longer list reveals | Random numbers, kinds, times and codes. No name, address, text, reason or key. It does say that account *number* so-and-so was suspended: pseudonymous, so it is sealed, kept 30 days at most and named in the policy |
| Reading the list through the site | `recovery_copy()` needs the server key and gives it only to the server; the site never shows or logs it |
| The place outside | Sees sealed files (AES-256-GCM, a new nonce each time, the time bound to the content). A changed file or another key is refused |
| A wrong list | Refused if damaged, older than the data, or not the last one unless `--source-lost` is said |
| Opening too early | `recovery_open()` checks the list itself, and refuses a list that is not the last one unless told that the old database is lost |
| Accepted Terms after a restore | Only entries of the list, with their own time, for versions the restored database knows |
| Emails after a restore | Off for everybody if the last list is missing; waiting emails of the backup are dropped |
| Decisions after a restore | A lost reason is **named as lost**, never replaced by an invented one |

## Findings

None blocking.

- **O1.** What happens between the newest list and the loss of the database stays unknown: a minute, an hour or a day,
  depending on what is switched on (runbook, section 5 E). It cannot be made zero with this architecture.
- **O2.** The list outside needs a place that the owner has to choose. Until then only the nightly list exists.
- **O3.** A platform restore of the live project (a button in the dashboard) does not pass through `restore-db.sh` and
  opens an old state at once. No code can prevent that; the runbook forbids it.
- **O4.** The sign-in service of a closed project still answers; nothing can be read with such a session (as N1 before).
- **O5.** The age question can be answered untruthfully, like every declaration (question 15 for the professional).
- **O6.** N2 and N7 of the review of migrations 27 to 30 are answered by this migration as far as O1 and O5 allow.
