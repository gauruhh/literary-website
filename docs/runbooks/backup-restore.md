# Runbook: backup and recovery

Decision D2 (owner, 2026-12-03): encrypted automated backups of the database **and** original
media as GitHub Actions artifacts, plus periodic local copies; integrity verification and a
tested restore. Cloudflare R2 and Backblaze B2 are deferred until more storage is needed.

## 1. What is protected, and how

| Asset | Primary | Automated backup | Kept | RPO |
|---|---|---|---|---|
| Database (works, drafts, revisions, collections, roles, audit) | Supabase Postgres | Nightly logical dump, checksummed and age-encrypted (`.github/workflows/backup.yml`) | 30 days | ≤ 24 h |
| Media files (`media-private/originals/` and `media-private/derived/`, from M5) | Supabase Storage | Weekly byte-for-byte copy of originals **and** derived files (image widths, PDF copies, imported manga page and style files), each checked against `media.sha256`, checksummed and age-encrypted | 15 days (2–3 copies) | ≤ 7 days |
| Why derived files too (M5, 2026-12-07) | – | The page and style files of an imported HTML manga are converted in the browser at import and cannot be rebuilt on the server, and a restore must not depend on re-running the pipeline | – | – |
| Code, migrations, tests | Git (GitHub) | Every clone | – | 0 |
| Everything above, by hand | – | Owner's **local copies** (section 6) | owner | per copy |

The free plan has no downloadable Supabase backups or point-in-time recovery, so these
backups are the safety net.

## 2. How a backup is made (all on the GitHub runner)

1. `scripts/backup/dump-db.sh` writes `roles.sql`, `schema.sql`, `data.sql` (Supabase's
   documented restore format) and `storage-policies.sql` (the policies on `storage.objects`,
   which that format leaves out; added 2026-12-03 after the restore drill found the gap); `fetch-originals.sh` copies every media file (originals and
   derived files) through Storage's S3 endpoint and fails if any file recorded in `public.media`
   is missing or its SHA-256 differs; it also records each file's MIME type for the restore.
2. `seal.sh` writes `SHA256SUMS` for every file, packs and **encrypts with age to the owner's
   public key**, checks that the result is an age file and not a readable archive, then shreds
   the plaintext. Only the `.age` file is uploaded; a final step removes any leftover.
3. `storage-guard.sh` refuses the upload if the repository's artifacts would pass **400 MB**
   (free plan: 500 MB, shared with CI reports and Packages). The run then fails visibly; nothing
   is charged.
4. The job summary records each backup's size, file count and SHA-256.
5. **The list of deletions** (owner, 2026-12-30, decision 13; from migration 29 on): `deletion-list.sh` writes a small
   file of its own, sealed the same way and kept as long (`deletion-list-…`). It holds what readers have deleted as
   numbers and times, and the coded marks of addresses that may not register again: no name, address or text. The
   database backup itself leaves the list out, because after a restore the **newest** list counts.
6. Only when everything was uploaded does the job note the backup in the database. The Studio's dashboard warns when
   the last note is more than two days old, or when there is none (a failed run, a missing secret, a paused schedule).
   GitHub also emails the owner about a failed run.

The private key never touches GitHub, so a GitHub compromise cannot read old backups.

## 3. Cost and limits (GitHub Free, checked 2026-12-03)

| Limit | Allowance | Our use |
|---|---|---|
| Artifact storage | 500 MB (private repos; free for public) | Cap 400 MB. DB backups ≈ 1 MB × 30. Test artifacts: 1 day after success, 3 days after a failure, at most 200 MB (and 300 MB with the backups). Leaves at least 200 MB of the cap for backups |
| Actions minutes | 2,000 min/month for private repos (≈ $12 credit); unlimited for public | ≈ 340 billable min in the first two (setup-heavy) days; backups add ≈ 60 min/month |
| Charges | None without a payment method; with one, only above the allowance unless a budget stops usage | See section 4, step 1 |

When originals approach **≈ 100 MB** (about 200 HTML manga parts, or 20–40 image pages), the
guard will start refusing them: that is the signal to decide on R2 or B2 (each free up to
10 GB, but a new account) or to rely more on local copies.

**CI reports must leave room for backups (owner, 2026-12-17).** The scheduled backup of
2026-12-16 (run 49762036924) was refused: Phase 7 screenshots, then kept 14 days, had taken the
storage to about 1.8 GB. Since then:
- design-review screenshots are kept **2 days**; the findings (`summary.md`, `report.jsonl`,
  under 0.1 MB) 14 days;
- `scripts/ci/artifact-headroom.sh` skips the screenshots and the public E2E report when all
  artifacts together would pass **300 MB**. It prints a warning and never changes a test result;
  every test still runs;
- **accepted evidence is saved before it expires:** download the `design-review` artifact of the
  accepted run, compare its SHA-256 with the digest GitHub shows, open the gallery, and keep the
  zip outside the repository;
- the 400 MB backup limit is unchanged.

**Tightened (owner, 2026-12-25),** when reports had again reached 388 MB:
- the full picture set of a design review (110 to 170 MB) is uploaded only for an acceptance run asked
  for by hand: *Actions → Design review → Run workflow*, tick **pictures**. It still needs room below
  300 MB. Every run takes every picture and runs every check, and uploads the findings and the small batch;
- the Admin auth reports now also stop at 300 MB; the Firefox one is kept 1 day;
- when an Admin auth report does not fit, `scripts/ci/failure-diagnostics.sh` uploads at most 2 MB for
  each job instead: every failure's error details, then pictures, then recordings, smallest first.
  `INDEX.txt` lists what was left out.

**Small by default (owner, 2026-12-27; replaces the retention times and default uploads above).** The storage had
reached 295 MB, 258 MB of it test output, mostly full Firefox reports of older builds. Since then:

| What | Uploaded | Kept |
|---|---|---|
| Suite that passes | Nothing but the coverage figures, the generated types and the design findings (under 0.1 MB) | 1 day |
| Suite that fails | One bundle: each failure's details, picture and recording, first attempt only. At most 5 MB; 2 MB for Firefox, for the design review, and when storage is short | 3 days |
| Full test report, placeholder pictures | Only on request: *Run workflow*, tick **full_reports** (CI, Admin auth) | 1 or 3 days |
| Design pictures | Only on request: *Run workflow*, **pictures** = batch or full | 1 or 3 days |
| Database and originals Backups | As before | 30 and 15 days, unchanged |

- No test, browser, check or picture taken in a run was removed. Only uploads changed.
- `artifact-headroom.sh` now has two limits: 300 MB in total (unchanged) and **200 MB for test artifacts alone**.
  Backups stop at 400 MB (unchanged), so test output can never leave them less than 200 MB.
- `scripts/ci/push-check.sh` reads the real storage, adds the most a push can bring (24 MB) and checks the last
  Backup. Run it before every push.
- Open a recording with `npx playwright show-trace <trace.zip>`.

**Before a push (owner, 2026-12-25; replaces waiting for the next scheduled Backup):**
- a successful Backup less than 24 hours old, scheduled or started by hand;
- all artifacts together below 300 MB;
- originals uploaded since the last originals Backup are not covered by a nightly database Backup:
  run *Backup* by hand with **originals** ticked first.

A full picture set is deleted only after its copy on the laptop is verified, and only with the owner's
approval. Backups are never deleted to make room.

## 4. One-time setup (owner)

### Step 1. Make the repository private, without surprises
1. **Billing guard first.** github.com → your profile picture → *Settings* → *Billing and
   licensing*. If *Payment information* has no payment method, GitHub cannot charge you: at
   the limit, Actions and uploads simply stop until the next month. If a payment method is
   saved, open *Budgets and alerts* → *New budget* → product **Actions** → amount **$0** →
   tick **Stop usage when budget limit is reached**; repeat for **Packages** (artifact storage
   is billed with it).
2. Repository → *Settings* → *General* → *Danger Zone* → **Change repository visibility** →
   **Make private** → confirm with the repository name.
3. Nothing else changes: the remote URL, your clone, `git push`, `gh`, and Claude's access
   (it acts as you) keep working. CI keeps running on pushes to `develop`.
4. What you lose on the free plan: GitHub secret scanning and push protection for private
   repositories. `.github/workflows/guard.yml` replaces them for this project (blocks
   backups, dumps, keys, env files and common secret formats on every push).

Checked before switching (2026-12-03): the repository had 0 forks, 0 stars, 0 watchers; the
full history (55 commits) contains no secrets, no dumps, no backups and no key files; workflow
artifacts held only placeholder test reports and generated types. While public, those were
downloadable by any GitHub user; none contained secrets or literature.

### Step 2. Create the backup key (offline) and keep two encrypted copies
1. Install age 1.3 or later (`winget install FiloSottile.age`; open source, BSD-3-Clause).
   Backups use **post-quantum** keys only (age's advice since v1.4.0); the runners install a
   pinned, checksum-verified age v1.4.0 (`scripts/backup/install-age.sh`).
2. In `C:\BackupKey` (outside the project and outside synced folders), offline:
   `age-keygen -o backup-key.txt` (post-quantum by default in v1.4.0; add `-pq` on 1.3.x).
   The public key starts `age1pq1…` (about 2,000 characters, safe to share); the private key
   line starts `AGE-SECRET-KEY-PQ-1…`: anyone holding it can read every backup, and without
   it no backup can ever be read.
3. Owner's arrangement (2026-12-03): two **passphrase-encrypted** copies,
   `age -p -o backup-key.txt.age backup-key.txt`:
   - a local copy in `C:\BackupKey`;
   - a copy in the owner's personal cloud storage (uploaded through the browser).
   The passphrase is stored apart from both copies (on paper in a safe place, and/or a
   password manager). Both copies are tested by decrypting a test file before the plain
   key is deleted. When a USB drive is available, add an offline third copy.
4. Never paste the private key or the passphrase into GitHub, Claude, chat, email or the
   project. Claude never needs them.

### Step 3. Add the repository secrets
Repository → *Settings* → *Secrets and variables* → *Actions* → **New repository secret**:

| Name | Value | Where to find it |
|---|---|---|
| `BACKUP_AGE_RECIPIENT` | the `age1pq1…` public key (one long line) | step 2 |
| `SUPABASE_DB_URL` | the Session pooler connection string, with the database password | Supabase dashboard → *Connect* → *Session pooler* (dev project now; production at launch) |
| `SUPABASE_S3_ENDPOINT` | e.g. `https://<ref>.storage.supabase.co/storage/v1/s3` | Dashboard → *Project Settings* → *Storage* → *S3 Connection* |
| `SUPABASE_S3_REGION` | the region shown there | same |
| `SUPABASE_S3_ACCESS_KEY_ID` / `SUPABASE_S3_SECRET_ACCESS_KEY` | a new access key | same → *New access key* (name it `github-backup`) |

The S3 secrets can wait until M5 stores originals; until then only the database is backed up.
Both the database URL and the S3 key give **full access** to their service, which is why they
live only in GitHub's encrypted secrets, are used only by the backup workflow (scheduled or
started by you, never by pull requests), and are never printed. If one may have leaked: reset
the database password or revoke the S3 key in the dashboard, update the secret, and check
`audit_log`.

### Step 4. First run
*Actions* → **Backup** → *Run workflow* (tick "Also back up original media" once the S3
secrets exist). Expect artifacts `db-backup-<time>.tar.gz.age` (and `media-backup-…`), and
the sizes and SHA-256 in the run summary. Then do the restore check (section 5, B).

## 5. Restore

### A. Automated restore test (every week and whenever the backup code changes)
`.github/workflows/backup-restore-test.yml` runs the **same scripts** on placeholder data and
placeholder files in a throwaway local Supabase stack on the GitHub runner, with a throwaway
key: dump → seal → open → restore into a fresh stack (procedure C) → re-upload originals →
compare every table's row count and content hash, the schema, and every original byte for
byte. It also checks that the wrong key and a tampered file are rejected. No secrets, no
hosted project.

### B. Owner's check of a real backup (after setup, then monthly)
1. Download the newest `db-backup-…` artifact from the Backup run (and `media-backup-…`).
   Compare its SHA-256 with the run summary: `Get-FileHash <file>`.
2. Run, with an output folder **outside** the project (age asks for the key's passphrase):
   ```powershell
   .\scripts\backup\Open-Backup.ps1 -Backup <file.tar.gz.age> -Identity C:\BackupKey\backup-key.txt.age `
     -Output $env:USERPROFILE\restore-check
   ```
   Expected: "Verified: N files, every checksum matches." This proves the key, the
   encryption and the integrity of that backup.
3. Delete the output folder when done (it is plaintext).
4. Record the check in the drill log below.

### C. Full restore (disaster recovery, or the drill before launch)
Restore into a **new, empty** project first, never over production.
```bash
scripts/backup/open.sh db-backup-<stamp>.tar.gz.age backup-key.txt restore
scripts/backup/restore-db.sh restore "<new project's session-pooler URL>"
```
Do not load the three files by hand with `psql`: a fresh Supabase project gives `anon`,
`authenticated` and `service_role` ALL privileges on every new table and function in
`public`, and the dump can only add GRANTs, so a plain load would silently undo our
revoke-then-grant privileges. `restore-db.sh` switches those defaults off for the restore,
in the same transaction; the restore test proves the restored privileges equal the source's.
Then put the media back with `scripts/backup/restore-media.sh <opened media backup>` (S3
credentials of the new project in the environment). It checks every file against its recorded
SHA-256 **before** uploading anything, then uploads each file under its own name with the MIME
type recorded in `public.media`: Storage access compares the object's type with the media row,
so a plain `aws s3 cp --recursive` (which guesses types, e.g. none for `.json`) would leave
published manga pages unservable. Compare row counts with the drill log and open a few works in
the app pointed at the new project. Tested end to end with fabricated files (originals, image
widths, a PDF and its copy, a manga page file) in `backup-restore-test.yml`.

**Backups made before 2026-12-03 (including run 47049870031) have no `storage-policies.sql`.**
`restore-db.sh` warns; after such a restore, recreate the four `storage.objects` policies by
running their `create policy` statements from `supabase/migrations/20261202120600_storage.sql`
against the restored project. Without them nobody (not even the administrator) can read or
upload media through the API; data and originals are unaffected.

**Rehearsed 2026-12-13 (Option B):** this path, from a real Backup and the owner's real key into
a new hosted project, ran end to end through `backup-restore-rehearsal.yml`. Session steps:
`docs/runbooks/option-b-rehearsal-session.md`; commands: `docs/plans/option-b-restore-rehearsal.md`
section 9. In a real disaster the source may be gone: the workflow's hosted job compares the
restored copy with the live source, so a real recovery follows the commands above by hand, or a
variant without the source comparison, which is still to be prepared (section 9).

`restore-db.sh` refuses a target that is not empty, that is the source database or project
(when `SOURCE_DB_URL` is set), or, with `RESTORE_TARGET_LOCAL_ONLY=1`, that is not on the
same machine.

### D. Restore drill (option A): a fresh dump restored on a GitHub runner
`.github/workflows/backup-restore-drill.yml`. Two sources:
- **fabricated** (automatic on every change to the backup code): placeholder works and a
  fabricated administrator in a throwaway local stack. Proves the drill itself.
- **hosted-dev** (manual only, owner-approved, `develop` branch, typed confirmation
  `drill-dev-readonly`): reads the hosted **dev** database, read-only.

Either way: catalog and data fingerprints of the source in `READ ONLY` repeatable-read
transactions → a fresh dump (read-only) → the data fingerprint again (the source must be
unchanged during the dump) → sealed with a **throwaway** post-quantum key made in the run →
opened and verified → restored into an **empty local** database on the runner
(`restore-db.sh` with `RESTORE_TARGET_LOCAL_ONLY=1` and the source URL, so it cannot target
the hosted project) → compared: every table's rows and content (incl. `auth.users`,
`auth.identities`, `auth.mfa_factors`, storage buckets and objects), RLS flags, policies,
constraints, indexes, triggers, functions, table/function/schema privileges of each API role,
roles and memberships, default privileges, the schema dump and the roles dump → access probes
on the restored copy (visitors see only published works; readers see no drafts, revisions or
audit log; drafts need the administrator **and** MFA) → credential-hiding tests with fake
values → the work area is shredded and the stack stopped (on success, failure or cancel) →
the run is checked to have uploaded no artifacts. The log shows only counts and pass/fail,
never names, hashes, definitions or data. No caches; permissions `contents: read`,
`actions: read`. Limit: pg_dump's snapshot is consistent within each dump file, and the
before/after fingerprints confirm the data did not change between them.

### E. Before a restored copy opens: what readers deleted and chose still holds (owner, 2026-12-30)

A backup still holds what readers deleted after it was made, and does not know what they chose, or what was decided,
since then. So `restore-db.sh` leaves the restored database **closed**: every visitor, reader and administrator is
refused until the newest list has been applied **and checked**. A second list, not the backup, knows what changed: the
kinds, random numbers, states, times and codes of deletions, decisions, hidden comments, reply emails switched off,
accepted Terms, which works are public, access to protected works, and how far help requests were, with the days their periods
are counted from. No name, title, address or text. Beside every list from GitHub lies `policies.json`: the published versions of the
policies, word for word, which are public anyway.

The closing is part of the same transaction as the restore, **in every mode and for every backup**, however old. What has
to be compared with the source is read inside that transaction, before the closing, so a copy is never there and open:
not for a moment, not when a comparison fails and not when the runner disappears. `close-restored.sh check` then says what is true and
fails (exit 1) if anybody could get in. (Independent review of 2026-12-30, findings 1 and 10. Before that, a
rehearsal's copy was open while it was compared. No real restore was affected.)

**Migrations 29 to 33 belong together: apply them in one go, never 29, 30 or 31 alone** (33 adds the notes below; a list or a
backup without it is still accepted)**.** The lists that 29, 30 and 31 write are
**refused** after migration 32, because they lack what a safe restore needs. A backup from before migration 32 is restored and closed
like any other; `check` then says "closed, but from before migration 32". Then, **while it is closed**: apply the missing
migrations, run `close-restored.sh close "<new URL>"` once more, and go on with the newest list. The
server's key is that of the backup: look at it before it is used. **Retention is always off in a restored copy** ("Before periods
end again", below), from the restore itself on, whatever the backup's age, and also if a step was forgotten: the closing, the migration, the
list and the opening each switch it off. `check` fails if it is on. The old database keeps its own switch. **Do not connect the regular job or the
website to a copy before step 5 below.**

**Who could use the database before it was closed** is written down by the closing itself and given back exactly when it opens, also if
that was nobody. If the rights were already gone when the backup was made (a backup of a *closed* database from before migration 32),
the scripts stop with "nobody wrote down who could use the schema". Nothing is guessed. Look it up in `schema.sql` of an older opened
backup (`grep 'ON SCHEMA "public"' db/schema.sql`), then say it once:
`psql "<new URL>" -c "select private.recovery_usage(array['public', 'anon', 'authenticated']);"`. Those three are what the project has today
(looked up on 2026-12-31).

 A backup from before the site had an administrator cannot be matched to a list and is refused; use a later one.

**Never use a "restore" button of the platform on the live project, and never load a backup by hand.** Both would open
an old state at once. If it has happened, or if migration 29 is not in the backup: apply the missing migrations, then
`select private.recovery_close();` in the SQL Editor before anything else; `close-restored.sh check` says whether it worked.

**First: does the old database still answer?**

| | It answers (a move, a damaged table) | It is lost |
|---|---|---|
| The list | Close it and write its **last** list: `CLOSE_THE_SOURCE=1 scripts/backup/deletion-list.sh "<old URL>" list`. Nobody can use the old database afterwards | The newest copy, from any of the three places below |
| What is known | Everything until that moment | Everything until that copy was made |
| Reply emails | Exactly as each reader chose | **Off for everybody**; a notice tells those who had them on how to switch them on again |
| The command | `scripts/backup/reconcile-deletions.sh list "<new URL>"` | the same, with `--source-lost` at the end |

**Where the newest list is**, from the newest to the oldest:

1. The site's own sealed copies outside the project (below): a list that is normally a minute old, and a note for every deletion since.
   **Open the newest list from GitHub first**
   (2 or 3, into `github-list`): it was written by the running database and does not depend on that place, so it says which
   database was in use and which copies must be there.
   `RECOVERY_COPY_URL=https://api.backblazeb2.com RECOVERY_COPY_BUCKET=… RECOVERY_READ_TOKEN_ID=… RECOVERY_READ_TOKEN=… RECOVERY_COPY_KEY=… node scripts/backup/open-list-copy.mjs list --known github-list/deletions.json`
   (The two `RECOVERY_READ_…` are the "Read Only" key: yours, kept apart from the server, whose own key can only add files.) It writes the newer of the
   two, with every deletion that a later note says, and tells how many those were and when the last note was made. If it stops, it could not be sure, and says why:
   - *a copy had arrived and is not named*: the place did not name all its files. Try again; look at the place itself.
   - *two databases both went on after a restore*: each may know a deletion that the other does not, so **the time decides
     nothing**. Find out which one the website used (its address in the hosting settings), then say so with
     `--database <code>` and check by hand what the other one knew. Only then: when one database clearly followed the others,
     `--database` is refused, because it could only choose an older list.
   - *a copy had arrived and is not named*, of a database that a later one has **followed**: after 30 days that is normal and does not
     stop it. If that list is younger, look in the place why the copy is gone; if it was the 30-day rule, say so with the
     `--expired <code>:<number>` that the message names. It never works for the database in use.
   - *deletions are on no list and in no note, although later ones are*: a note is missing. Look in the place. Only if you accept that
     those can come back: the `--missing-notes <code>:<how many>` that the message names; tell readers.
   - *no list* beside one of the two databases: that one was lost before it had written a list and has left only notes. It counts like the
     other, and `--database <code>` can choose it, too: its deletions are then added to the last list from before it. Notes of the one that
     was not chosen are left out, and it says how many.
   - *One of them comes from the other*: a restored database and the one it was restored from both went on. If you choose the restored one,
     it also gets what the other had noted **before** the list number at which the restored one began, and what it noted until its own next
     list. Of the second group nobody can know whether it was before or after the restore; a reader wanted it gone, so it is taken, and the
     message says how many (*Taken, too*). Notes from after that are left out (*Left out*): check them by hand.
   - *database … began with list number …* or *had given out list number …, and the newest one here is number …*: a list is missing. That a note
     speaks of a list does not put it here (since 2 January 2027; before, an older list could be taken for it).
     Give the newer one from GitHub with `--known`. Only if there is none and you accept that what it said is not known: the
     `--missing-list <code>:<number>` that the message names.
     Since 2 January 2027 (S7-1) the script also takes this from a note whose *deletions* the newest list knows already: a note that was sent
     again may be all that is left of a newer list. **Do not accept it lightly:** whatever was changed after the list that is here, a work
     that was withdrawn for example, would be public again. If you have to, compare the works in the Studio before the site is used.
   - *note(s) … cannot be read*, whose deletions are on the list: nobody can say whether one of them spoke of a newer list. Each is named with the
     reason. Try again first (*Not reachable*, *Refused*); then look at the file in the place. Only if it stays so and you accept that it is not known: the
     `--unread-notes <code>:<how many>` that the message names. What the readable notes say still counts. A note whose deletion is
     **not** on the list is never excused this way.
   - *different things under number …*, or *where it began*: two files of one database contradict each other. That must not happen. Stop, keep all
     files, and find out why before anything is opened. Notes about deletions that a list knows already are compared, too.
   - *not a whole list*: something is missing or was changed. Take the newest list from GitHub (2 or 3) instead.

   It opens every note and the newest copies of each database, and says so. About older copies it says nothing.

   Without any list from GitHub: `--nothing-to-compare`. Then nobody can say whether the place named everything; write that
   down as a decision. **What it cannot notice even with one:** the very last copies and notes, if the place leaves out
   just those, or everything of a database that no list here knows of: only the lost database knew them. Older lists are looked at by
   name only; the newest list of each database and every note are opened.
2. The hourly `deletion-list-…` artifact (`deletion-list.yml`), if that workflow is switched on.
3. The nightly `deletion-list-…` artifact, or the one on the external drive. For 2 and 3:
   `scripts/backup/open.sh deletion-list-<stamp>.tar.gz.age backup-key.txt list`

**Then:**

1. Pictures of readers and of help requests are in no backup (section 10). If their files are gone, run
   `select private.recovery_files_lost();` now, while the database is closed: the site then shows the first letter
   instead of a picture, and the answer lists the numbers of open help requests whose senders you may ask to send the
   picture again.
2. Run the command. It says how much had come back or changed and puts it right, ends every sign-in, drops emails that
   were waiting in the backup, checks that nothing on the list is left, and only then opens the database.
3. It refuses, and the database stays closed, if the database is in use, if the list is damaged, of an earlier version, of
   another project or older than the backup, if it is not the last list and `--source-lost` was not said, or if
   anything on it is still there. Every list has a number that only goes up, and every database knows which one it
   descends from; clocks alone do not decide. Running it twice does no harm.
   **A last list is only the last one while the old database stays closed.** If you opened the old one again, write a new last
   list. If it was lost after that, use the newest copy and say `--source-lost`.
   **It stays closed while a version of the policies is missing** that was published after the backup, or while any word, day, summary
   or urgent reason is not the published one, or one is there that is not on the list. With `policies.json` beside `deletions.json` the
   command puts missing ones back by itself, letter for letter; `open-list-copy.mjs` copies the file from the folder of the GitHub
   list. Nobody is told again and no acceptance is made up. If a version is newer than the newest GitHub list, its words are in no
   file yet: write a `policies.json` of the same form (`policy`, `version`, `summary_en`, `summary_ne`, `text_en`, `text_ne`, `urgent_reason`
   or `null`) from the texts in the project's history at the commit that was on the site, and the summaries readers were shown. In JSON
   every line ending is written out, so nothing is lost on the way. The database compares it with the sum on the list; until it fits,
   the copy stays closed. **To never need this: start the Backup workflow by hand right after publishing a version, before anything else.** It
   keeps `policies.json`: both texts, both summaries, the urgent reason and every line ending, as they were published.
   A version that had been announced and was withdrawn since the backup goes again, with its notices.
   One warning does not stop it, and is yours to follow up before the site is used:
   - *works published again after the backup*: their older text is public. Look at them in the Studio.
   **If the wrong list was applied**, do not try to correct that copy: it now counts as a descendant of the other database. Keep
   the backup file untouched, restore it once more, and begin again with the right list.
4. Set the key for the marks again (`docs/runbooks/regular-jobs.md`, "Addresses that may not register again"); without
   the same key they cannot be recognised.
5. Only now point the site at the new project.

**What is put right, and what is not:**

| | After a restore |
|---|---|
| Deleted accounts, comments, reactions (also those from before names were shown), requests (also those a period ended) | Deleted again |
| Works, chapters and collections that were withdrawn, put in the Trash or protected | The same again. What the backup keeps closed stays closed, also if the list calls it public |
| Works that were to appear by themselves | Drafts. The list does not say when they were due; set the time again |
| A collection that a work was taken out of | The work is in it again. A visitor never sees one there that is not public |
| Works deleted for good | **In the Trash, not deleted:** no manuscript is ever deleted by a restore. What readers wrote there is deleted. Decide in the Studio |
| Accounts and requests that a retention period had ended | Deleted again: they are on the list |
| Other things a period had ended (notices, reports, evidence, email records …) | **Back until you switch the periods on again** (below). A restore makes no new decision to delete |
| Registrations and guests' requests that were confirmed since the backup | Still unconfirmed, and kept: no period ends them. After a complete loss, what was confirmed after the list is unknown; all unconfirmed ones then have their 30 days (requests: 2 days) once more from the restore |
| Help requests | As they stood last: opened again, resolved or closed, with the very days. The 12 months run from the **final** closure, also if the backup knows an earlier one |
| Policies announced and withdrawn since the backup | Withdrawn again, with their notices |
| Policies published since the backup | Put back from `policies.json`, word for word; without it the copy stays closed |
| Suspensions, pauses, warnings; their end or reversal | Put back with level, kind and dates. The **written reason** and the text of an appeal made after the backup are lost; the reader is told so and asked to use Help & Support |
| Comments that were hidden | Hidden again |
| Reply emails | The last list: as chosen. A lost database: off for everybody until each reader switches them on |
| Language and theme in the account | As in the backup. They decide nothing about privacy |
| The answer about statistics | Kept in the reader's browser, never in the database; not affected |
| Accepted Terms | Only acceptances that are really on the list are put back, with their real time. Whoever is missing is asked again |
| Age confirmations | As in the backup. An account made after the backup does not exist any more and registers again |
| Access to protected works | Ended access and withdrawn keys end again. **New** access given since the backup is not made up: unlock again |
| New comments, reactions, accounts, help requests since the backup | Lost. No list can bring them back |

**Before periods end again.** The switch for retention is off in every restored copy, whatever the backup or the old database
says; the command tells you whether it was on. A backup may call something finished or unconfirmed that was not, and a deletion
cannot be taken back. So, after opening:

1. `select * from private.retention_due();` counts what would go. `select * from private.recovery_doubts;` names what is kept back:
   an *account* or a guest's *request* that the list shows as confirmed, or that may have been; a *case*: an account about
   which a report or an appeal was open.
2. Look at each one that has no `until`. A *case* is settled when nothing about that account is open any more; an *account* or a
   *request* when its owner has confirmed it, or when you have decided that it may go. Confirmed: its line goes when the next list is
   written (every minute with the regular job, else with the next Backup; at once with `select private.settle_doubts();`). An
   older backup, where it is still unconfirmed, is protected anew. A *case* never goes by itself, also not when that account
   confirms. For what you have decided yourself:
   `delete from private.recovery_doubts where kind = '…' and id = '…';` Lines with an `until` end by themselves on that day.
   **What is kept back goes with every later list**, so another restore, also of an older backup, keeps it, too. A line you
   have deleted is missing on the next list, and no older backup brings it back.
3. Then switch on as in `docs/runbooks/regular-jobs.md`. Do not leave it for long: until then, things stay whose period is over.

**The one gap that is left (RECOVER-03).** If the database is destroyed, what was deleted or chosen after the newest list is unknown:
about an hour with the hourly workflow (GitHub may run late or leave one out), **up to a day with the nightly list alone, which is all that
exists today.** With the place outside, a deletion is noted there before the reader is told. Then only a deletion can come back
that the reader was told about with "It may take a few minutes …", and only if the database is lost before the next try, a minute later. Other changes (a
comment hidden by the author, ended access, an email choice) are on the list, so up to about a minute of them. Nothing makes it zero. After such a
restore say so on the site and ask readers to tell you when something they deleted appears again.

**The place outside: built and tested with a stand-in, off until the five settings exist in the hosting place:** `RECOVERY_COPY_URL`,
`RECOVERY_COPY_BUCKET`, `RECOVERY_COPY_TOKEN_ID`, `RECOVERY_COPY_TOKEN`, `RECOVERY_COPY_KEY` (`.env.example`). It is written for Backblaze B2 (`src/lib/recovery/place.ts`;
owner, 2026-12-31: for development and tests; the account is opened in Phase 8). Setup, step by step: `docs/plans/recovery-gap-solution.md`.

- **A note for each deletion:** after a comment, reaction or account is deleted, the server writes one sealed note (kind, random number, time)
  and waits at most 2 seconds. The deletion is done before that and is never undone or refused. Each note also holds every earlier
  deletion that is not known to have arrived. The regular job repeats it every minute. Without a regular job nothing is repeated.
- **The list of everything:** when it changed, looked at every minute, and at least once a day.
- Everything is sealed with AES-256-GCM; the place sees only sealed files, their numbers, times and sizes. **Every file is new; none is ever
  written over.** It counts as arrived only when the place names the very file, its bucket and its sum.
- **The server refuses a key that can do anything but add files**, one that is not for exactly the bucket in `RECOVERY_COPY_BUCKET`, and one outside
  the region EU Central. Then nothing is sent and the Studio says so.
- **Something missing is an error, not "off".** With one of the settings, or with `RECOVERY_COPY_REQUIRED=yes`, a missing setting or a missing
  migration means: readers are told "It may take a few minutes", the Studio warns, and `/api/jobs` answers 503. The deletion itself is always done.
- **The place itself has to delete the files within 30 days:** without that rule nothing may be switched on, because the policy says 30 days.
- **Keep `RECOVERY_COPY_KEY` apart from the server and from that place** (password manager): without it nothing can be opened.
- The Studio's backup panel warns when a deletion has not been recorded for 15 minutes, and when the list has not been up to date for an hour.

**The hourly workflow needs nothing new:** set the repository variable `DELETION_LIST_HOURLY` to `on` after migration 29
is applied. It is off until you do.

While the database is closed, the sign-in service and the file storage of the new project still answer. "Closed" is only proven for the
database's own API: do not publish the new address before the last step.

Tested with fabricated readers in `backup-restore-test.yml` (every week, once pushed), in
`supabase/tests/290_recovery.test.sql`, `310_final_corrections.test.sql`, `320_review_corrections.test.sql` and `330_recovery_notes.test.sql`, with a lost database and a stand-in for the place in
`tests/db/copy-chain.test.ts`, and on the laptop with real copies of the
database files, for both columns of the first table, also two and three restores one after the other (2026-12-30).

### Three different checks: do not confuse them
| Check | What it uses | What it proves | Status |
|---|---|---|---|
| Owner's local verification (5 B, "step 6") | an **existing** encrypted backup, the owner's real key, on the owner's PC | the real key decrypts it and its checksums match | Passed 2026-12-03 |
| Restore drill, option A (5 D, "step 7") | a **newly made** dump, a throwaway key, a throwaway local database on a GitHub runner | the backup procedure captures everything and restores it identically, with the same security behaviour | fabricated source passed; hosted-dev source **not run** (see drill log) |
| Full hosted restoration rehearsal, option B (5 C) | an **existing** encrypted backup and the owner's real key, restored into a separate hosted project | the whole disaster-recovery path, including the owner's key and a hosted target | **Passed 2026-12-13** (run 49093492525; drill log, section 8) |

**Gate (owner, 2026-12-03):** valuable original literature is stored only after a real backup
has passed B, and a full restore of a real backup (C) has succeeded once. **Both conditions met
2026-12-13** (B: 2026-12-03 and 2026-12-04; C: Option B rehearsal 49093492525). Media
originals are backed up weekly, so after uploading valuable originals run Backup manually
with originals the same day (section 9).

## 6. Local copies (owner, monthly and after important changes)
- Download the newest backup artifacts to an external drive (they are encrypted; safe to keep
  anywhere). Artifacts expire after 30 or 15 days, so the local drive keeps the history.
- **How long (owner, 2026-12-28 and 2026-12-30, decision 5; the Privacy Policy says the same).** Automatic backups: 30
  days. Your own encrypted copies: 90 days, because they hold readers' data too. **Always keep the newest one that
  opened successfully, even when it is older.** Once a month:
  1. download the newest `db-backup-…`, `media-backup-…` and `deletion-list-…`, and check them (section 5 B);
  2. Studio → Dashboard → **Backups**: enter the day the backup was made, tick that it opened and that every checksum
     matched, and press *Record this copy*;
  3. the list there says which older copies are past 90 days. Delete those files from the external drive yourself, then
     press *I have deleted this copy*. The newest one has no such button.
  The Studio deletes no file. No existing copy has been deleted or shortened for this rule.
- Your literature is not limited to 90 days: manuscripts, artwork and the **Export (ZIP)** files hold none of your
  readers' data. Keep them apart from the database copies, as long as you like.
- After a restore, readers who had deleted their account since that backup would be back: section 5 E deletes them again
  before the site opens.
- Use each work's **Export (ZIP)** for a readable copy of your texts (and, from M5, of your
  original files, byte-for-byte). Keep those on the external drive too.
- Keep your own manuscripts and the source files of your artwork, as always.

## 7. Recovery scenarios
| Situation | Action |
|---|---|
| A work or draft edited by mistake | History (revisions) in the editor |
| A work moved to Trash | Trash → Restore |
| A work deleted permanently | Restore its rows from the latest dump into a scratch project and copy them back |
| An original file damaged or deleted | Take it from the latest media backup or a local copy; check its SHA-256 against `media.sha256` |
| Project lost or corrupted | New project → restore (C) → the list of deletions (E) → `restore-media.sh` (originals and derived files, recorded types) |
| Leaked database password or S3 key | Reset or revoke it in the dashboard, update the GitHub secret, review `audit_log` |
| Lost backup key | Old backups are unreadable: create a new key at once, update `BACKUP_AGE_RECIPIENT`, run a backup |

## 8. Drill log
| Date | Backup used | Check | Duration | Result / notes |
|---|---|---|---|---|
| 2026-12-03 | `db-backup-20261203T062518Z.tar.gz.age` (run 47049870031) | First real backup: post-quantum encrypted on the runner, 3 files checksummed, 122 KB, kept to 2027-01-02, artifact storage 199 of 400 MB | ~1 min | Succeeded |
| 2026-12-03 | same artifact, downloaded by the owner | Section 5 B: artifact SHA-256 matched the run summary; decrypted with the passphrase-protected post-quantum key via `Open-Backup.ps1`; 3 of 3 checksums matched; plaintext deleted; encrypted copy kept locally | – | **Passed** (owner) |
| 2026-12-03 | fresh dump of **fabricated** data (drill run 47065690451, commit 87a7c2f) | Section 5 D: 23 tables identical; 603 structure and security items identical in 12 categories; schema and roles dumps identical; 3 access probes passed; 7 credential-hiding checks passed; work area removed; no artifacts | ~6 min | **Passed**. Earlier drill runs found a real gap: the 4 `storage.objects` policies were not in any backup. Fixed in `dump-db.sh`/`restore-db.sh` (older backups: see 5 C) |
| 2026-12-03 | hosted-dev source | Section 5 D, hosted-dev mode | – | **Not run, by owner decision (option 3).** The read-only content check found records treated as sensitive (the owner's account, MFA factor and session; 8 works and 21 revisions). The fabricated drill is accepted as the interim recovery verification. No restoration of the actual hosted database has been performed; option B (5 C) is mandatory before launch (ROADMAP Phase 7) |
| 2026-12-03 | `db-backup-20261203T100704Z.tar.gz.age` (run 47082795361, commit `13d132f`) | First backup with the corrected scripts: 4 storage policies saved; encrypted to the post-quantum key on the runner before upload; 4 files checksummed; 122,182 bytes; SHA-256 `f2bf96db76b0df5bd6e439c44280e84bab6c48874da4180c3a4f7ca1a25c67aa`; kept to 2027-01-02; log checked (no credential, user, project reference or SQL; the pooler host appeared, now masked from `823730a`) | ~2 min | Succeeded |
| 2026-12-03 | same artifact (run 47082795361), downloaded by the owner | Section 5 B: SHA-256 matched; decrypted with the passphrase-protected post-quantum key; `Open-Backup.ps1`: "Verified: 4 files, every checksum matches"; plaintext deleted; both encrypted backups kept locally | – | **Passed** (owner). **Backup checkpoint complete.** Still required before launch: option B (5 C) |
| 2026-12-04 | `db-backup-20261204T094430Z.tar.gz.age` (run 47309320969, manual, before migration 10) | 4 files, 126,501 bytes, SHA-256 `018e481a78001e823d12286c42a00ce00a13fc38f02a8d562814ed4aef24d968` (artifact re-hashed by Claude, never decrypted); kept to 2027-01-03; log: project reference printed by the CLI deprecation warning (OI-35) | ~2 min | Succeeded |
| 2026-12-04 | `db-backup-20261204T095252Z.tar.gz.age` (run 47310634239, manual, OI-35 fix) | `--remote=<url>`; 4 files, 126,493 bytes, SHA-256 `a5a80ac9daa2af7f4d23e77efc327191e33aceb03593f58745031145394c2c14` (re-hashed by Claude); log: no project reference, host or credential | ~2 min | Succeeded |
| 2026-12-04 | same artifact as run 47310634239, downloaded by the owner | Section 5 B: SHA-256 comparison `True`; "Verified: 4 files, every checksum matches"; plaintext folder removed (`Test-Path` `False`) | – | **Passed** (owner) |
| 2026-12-04 | `db-backup-20261204T101745Z.tar.gz.age` (run 47314540767, manual, after migration 10) | 4 files, 132,416 bytes, SHA-256 `05c17461e0b4af148445e4030a1b39b2e317284de4072d73f47bbf830b745565` (re-hashed by Claude, never decrypted); log clean | ~2 min | Succeeded |
| 2026-12-13 | `db-backup-20261213T080831Z.tar.gz.age` and `media-backup-20261213T080831Z.tar.gz.age` (Backup run 49085450535, manual, with originals; SHA-256 `868f308a…3e02` and `8f78db9a…291e`, 30 media files matching) | **Section 5 C, Option B hosted rehearsal**, run 49093492525 (`develop` 0f40d2b, protected environment, owner-approved). The owner downloaded both artifacts (hashes `True`) and re-sealed them on the laptop with `Reseal-Backup.ps1` from the real key to a one-time key, writing no plaintext (`81a9c43b…fcf`, `3c892b81…845`). The runner fetched exactly these hashes from the private inbox of the new, empty project `literary-website-restore` (`ap-northeast-1`, Free, no charge), then deleted the inbox; every checksum matched on opening. Data: 30 tables identical to the source, including auth users, identities, MFA factors and Storage records. Structure and security: 12 categories identical (constraints 160, functions 173, function privileges 692, policies 51, RLS 28, table privileges 112, triggers 39…). Schema and roles dumps identical. No analytics salt or identifier. 3 access probes passed. Media: 30 files (9 originals) restored with their types and read back byte-identical. Source unchanged (read-only before and after; MCP counts identical). Log (344 lines): no credential, host, project reference, key, email or content; secrets only as `***`; 0 artifacts | **5 min 9 s** on the runner (fetch and open 8 s, database 172 s, checks and media 129 s); the whole owner session took about 1 to 1.5 hours | **Passed.** Clean-up the same day: the environment and its 6 secrets were deleted by Claude (API: 0 environments; repository secrets unchanged); the owner deleted `C:
ehearsal` (`Test-Path` `False`), the restore project and the saved temporary credentials. Corrected on the way: `-File` in the listings (`gh` saves each artifact in a folder ending in `.age`); distinct PowerShell variable names (names ignore case); the re-seal script runs in a child PowerShell with a per-process execution policy |

## 9. Limitations and future recovery considerations (after Option B, 2026-12-13)

- **Real disaster without a source.** The rehearsal compared the restored copy with the live
  development project. In a real disaster the source may be gone. Recovery then follows section
  5 C by hand, or uses a variant of the hosted job that checks the backup's own manifests,
  probes and media instead of the source. That variant is to be prepared in Phase 8, before
  launch, and proven on fabricated data like the rehearsal.
- **Project configuration is not in any backup.** It must be recreated by hand. Before launch,
  keep a written list (Phase 8) covering:
  - Auth settings: sign-ups, MFA, redirect URLs, SMTP, email templates;
  - the JWT secret and API keys, which are new on a new project: the application's environment
    values must be updated;
  - Storage S3 keys;
  - hosting environment values, including the Phase 6 analytics settings.

  Sessions from a backup are useless on a new project, so readers and the administrator sign in
  again. The administrator's MFA factor is restored.
- **Data loss windows (RPO).**
  - Database: up to a day (nightly at 02:15 Nepal time).
  - What readers deleted and chose: section 5 E (a minute, an hour or a day, depending on what is switched on).
  - Media originals: up to a week (weekly). After uploading valuable originals, run Backup
    manually with originals the same day.
  - Retention: database backups 30 days, media 15 days. The owner's monthly local copies
    (section 6) extend this.
- **Recovery time (RTO).** The runner restore took 5 min 9 s for a 0.16 MB database and 30
  files. The rest of a recovery is owner time, about 1 hour including project setup. Both grow
  with content; repeat the measurement when the library grows.
- **Single key holder.** Only the owner's post-quantum key, with its passphrase, opens the
  backups. Its two encrypted offline copies (section 4, step 2) are the only protection against
  its loss. Check them yearly.
- **Free-plan limits.** 2 active free projects across every organisation where the owner is an
  owner or admin. A recovery project needs a free slot or a paid plan. A free project pauses
  after a week of inactivity.
- **Repeat the rehearsal:**
  - before launch, if the schema or backup scripts change materially;
  - then yearly;
  - after any change to the backup format, the key or the hosting platform.

## 10. Pictures of readers and of help requests (owner, 2026-12-30, final corrections, section 7)

**They are in no backup, on purpose.** Only the works' own files (originals) are backed up. Looked at again:

| | Profile pictures | Pictures in help requests |
|---|---|---|
| What they are | 256 × 256, one for each reader | Up to three with a message: often screenshots of private pages |
| Worth after a loss | Small. The site shows the first letter; the reader uploads one again | Only while the request is open. The **words** of the request are in the database backup |
| Risk of keeping copies | A deleted face stays in copies for up to 90 days | Private screenshots of other people's pages in more places, for longer than the reader was promised |
| Cost | Small | Grows with use; the free backup space (500 MB, limit 400) is needed for the works |

**So:** profile pictures fall back to the letter. For help requests the words are recovered, and the sender of an
**open** request is asked to send the picture again: `private.recovery_files_lost()` lists their numbers
(section 5 E, step 1). Pictures of closed requests are not replaced. The Privacy Policy says that both kinds are not
part of the backups.

**What may be lost:** a picture that was the only evidence in an open safety or copyright case. When such a case matters,
save the picture from the Studio to your own encrypted drive on the day it arrives, note the request's number in your
monthly list, and delete the picture when the request ends. That is a decision for one case, not a second store of everybody's
pictures.

**When to look again:** when open safety or copyright cases are frequent, or a professional asks for evidence to be kept.
Then a private second place with encryption, the same deletion periods and its own cost would be needed; it is not
prepared, because nothing today asks for it.
