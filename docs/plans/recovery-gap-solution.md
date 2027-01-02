# RECOVER-03: a deleted comment can come back after a complete loss

**Status: OPEN, blocks the launch.** Built and tested on 2026-12-31 with made-up data and a stand-in for the place outside
(owner's approval of the same day: Backblaze B2, EU, for development and tests only). **No account exists, nothing is bought, no
migration is applied, nothing is switched on, and no real backup was touched.** What is left is for Phase 8: "What Phase 8 has to confirm".

## What is wrong

If the whole database is lost, the site starts again from the newest backup, and a separate list says what readers had
deleted since. **What was deleted after the newest list that survived comes back.** Readers were told that it is gone.
It applies to comments, reactions, help requests and accounts, and in the same way to a withdrawn access or a hidden
comment. The rehearsal of 2026-12-30 showed it: one comment, deleted after the last copy, was there again.

If the old database still answers, there is no gap: it writes its last list first.

| Where the newest list is | What is unknown after a complete loss | State today |
|---|---|---|
| With the nightly backup | up to a day, more if a backup is late | The only one that will work after migration 29 |
| `deletion-list.yml`, hourly | about an hour; GitHub may start late or leave one out | Built, off |
| The site's own sealed copy, every minute | about a minute | Built and tested, off: **needs a place outside** |

Until migrations 29 and 31 are applied there is no list at all on the real project.

**After the independent review (2026-12-30)** the parts that exist are more reliable (migration 32): copies are never written
over, each has a number that only goes up, an unclear answer stops a recovery, and works that were withdrawn stay closed.
**None of this closes the gap.** It stays open until every box below is ticked. The second review (same day) made the reading
stricter: the copies are compared with the list from GitHub, a missing one and two databases stop it. The third review (2026-12-31)
made a restore repeatable and refuses an incomplete list.

## Why the parts from before did not close it

- The regular job sends the copy **after** the deletion was confirmed to the reader. If the database is lost in that
  minute, or while the copying fails, the promise is broken and nobody knows for whom.
- Only the deletion of an account asks for a copy at once; a comment waits for the job.
- GitHub holds the lists and the backups together. Losing that account loses both.

## The solution, as it is built

**The place outside knows of a deletion before the reader is told that it is done.**

1. **One small sealed note for each deletion.** After the database has deleted a comment, reaction, help request or
   account, the server writes one encrypted note (kind, random number, time) to the place outside, and only then
   answers "deleted". Notes are only added, never written over, so two readers at the same moment cannot replace each
   other's. Each has the number of its deletion, so sending it twice does no harm, and "arrived" is only believed after the place
   has confirmed that very note, not because a request did not fail.
2. **The deletion itself is never refused.** If the place outside does not answer within 2 seconds, the comment is
   still deleted. It stays marked "not yet recorded", the regular job tries again every minute, and the answer to
   the reader is true, in the owner's words: *"Deleted. It may take a few minutes for this change to be recorded in our recovery
   system."* It is shown only after the deletion has really succeeded. The page after a deleted account says the same.
3. **The complete list every minute stays**, as it is built. It also carries decisions, hidden comments, access, Terms
   and email choices. After a complete loss the newest list **and all notes that are still there** are applied together, each number
   once. Not only the notes "newer" than the list: a deletion that began before a list was written can be finished after it, and
   clocks would then leave it out.
4. **The Studio warns** when a deletion has not been copied for 15 minutes, or the list has not been up to date for an hour.
5. **Old notes end**, like the lists, within 30 days, by a rule of the place outside, not by a right of the website (below).

6. **A missing note is noticed.** The database numbers the deletions without gaps, and a list says up to which number it knows them.
   Every note holds all deletions that are not known to have arrived, so a later note makes up for a lost one. If a number is
   nevertheless missing, the reading stops and the database stays closed until the owner decides.

**What is left, and cannot be taken away:**

- A deletion that was answered with the second sentence, if the database is lost before the next successful try.
- If the place outside itself loses exactly the **last** files, nobody can notice: only the lost database knew them.
- Other changes than deletions (the author hides a comment, ends an access, a reader switches emails off) travel with the list only:
  up to about a minute of them.
- The loss of both places at the same time.

So the runbook keeps its advice to tell readers after such a restore. *Nothing here should be described as a guarantee.*

**Where it is:** migration 33, `src/lib/recovery/{place,notes,copy,seal}.ts`, `scripts/backup/open-list-copy.mjs`,
`tests/support/b2.ts` (the stand-in). Text-reading pages got no script for it.

## The independent private storage

**Backblaze B2, a new account in the region "EU Central" (Amsterdam). Expected cost: 0 USD a month.** Checked on the
providers' own pages on 2026-12-31:

| It must | Backblaze B2 | Cloudflare R2 |
|---|---|---|
| belong to another provider and account than the database and GitHub, because one lost account may not take both | Yes | Yes |
| have a key that can only **add** files, so that a stolen server key cannot read or destroy them | **Yes:** a key for one bucket with the single capability `writeFiles`. It can upload and hide, not read, list or delete | **No:** every key that writes can also read; R2 has to be bought before a key can be made |
| delete files itself within the policy's 30 days | Yes, by a rule, applied once a day | Yes |
| let the owner read with a second key kept apart | Yes | Yes |
| lie in a known region | Yes, chosen for the whole account when it is opened and **never changeable** | Yes |
| cost | First 10 GB always free, then 6.95 USD per TB a month; uploads free; no minimum | First 10 GB free, then 0.0185 USD per GB a month |

- **Room needed:** a note is under 1 KB. Even a list of 100 KB written anew every minute for 30 days is about 4 GB.
- **The rule that ends old files:** hide **1** day after upload, delete **27** days after hiding. A file then ends between 28 and
  30 days, and somebody with the stolen key who hides everything brings the end forward by one day only: hidden files can still be
  read with the owner's key.
- **A payment card:** whether one is asked for when the account is opened is not stated on those pages. If the account offers a spending cap, it is set to 0.
- **Not enough by themselves:** a second Supabase project (the same provider as the database); Supabase's Point-in-Time Recovery
  (100 USD a month for 7 days, on top of the Pro plan from 25 USD: up to two minutes are lost, and deleting the project deletes its
  backups too); only the hourly list on GitHub (an hour or more, and the same account as the backups).

Sources: [B2 keys](https://www.backblaze.com/docs/cloud-storage-application-key-capabilities),
[B2 rules](https://www.backblaze.com/docs/en/cloud-storage-lifecycle-rules), [B2 regions](https://www.backblaze.com/docs/cloud-storage-data-regions),
[B2 prices](https://www.backblaze.com/cloud-storage/pricing), [R2 keys](https://developers.cloudflare.com/r2/api/tokens/),
[R2 prices](https://developers.cloudflare.com/r2/pricing/), [Supabase backups](https://supabase.com/docs/guides/platform/backups).

**How long a note has to live.** Every later list contains every deletion of at least the last 90 days, so a note is needed only until a
list written after it has arrived in **both** places. 30 days are far more than that. The Studio's warning (point 4) says when lists stop;
if that lasted for 28 days, the notes would begin to end.

## What the owner sets up (about ten steps, nothing of it done)

1. Open a Backblaze account, **region EU Central**, two-factor sign-in on, a spending cap of 0 if offered.
2. Make one **private** bucket. Nothing else is ever put there.
3. Lifecycle rule for the whole bucket: hide after 1 day, delete 27 days after hiding.
4. Key 1, for this bucket, with **only** the capability `writeFiles`. Backblaze does not say what the button "Write Only" of its console puts
   into a key, and the server refuses a key with anything more, so it is made with Backblaze's command line or API, where the capabilities are
   named one by one. Its keyID and applicationKey go into the hosting's secret settings (`RECOVERY_COPY_TOKEN_ID`, `RECOVERY_COPY_TOKEN`), nowhere
   else. `RECOVERY_COPY_BUCKET` is the bucketId, **copied from the bucket's own page, not from the key**: it notices a key for the wrong bucket. `RECOVERY_COPY_KEY` is a different thing: 32 random bytes
   that seal the files (`openssl rand -hex 32`), kept in the password store as well.
5. Key 2, "Read Only", for this bucket: into the owner's password store and one other place, never on the server.
6. Add the provider to the private list of providers, and to question 13 for the professional review (a company from the USA with
   storage in the Netherlands; it sees only sealed files).
7. When a note and a list have arrived: `RECOVERY_COPY_REQUIRED=yes`. From then on "not set up" is an error that shows, and `/api/jobs` answers 503
   while a deletion or the list has not arrived. Without it, all settings lost at once would look like "never set up".

## What was tested, with made-up data only

| Situation | Result | Where |
|---|---|---|
| Deleted and noted, then the database is lost before another list: a restore with an older backup | The comment does not come back | `tests/db/copy-chain.test.ts`, on a real PostgreSQL |
| The place does not answer: comment, reaction, account | Deleted; the second sentence; caught up by the regular job | the same, `e2e-auth/recovery-notes.spec.ts` in three browsers |
| The answer is lost after the note has arrived; a note twice, late, or in another order | Nothing comes back, nothing is counted twice | `copy-chain`, `copy.test.ts` |
| Two deletions at the same moment; a deletion finished while a list is being written | Each on a note or on the list | `copy.test.ts`, `330_recovery_notes.test.sql` |
| A changed, foreign or missing note; a place that does not name all files; hidden files | Refused, or read; the database stays closed | `copy.test.ts` |
| The server's key can do anything but add (every capability of Backblaze's list, one by one, and an unknown one); another region; two buckets; a working key for the wrong bucket | Not used at all; readers are told "late", the regular job answers 503, the Studio warns | `copy.test.ts`, `route.test.ts` |
| An expired key, a full place, a missing setting, a missing migration | The same; the deletion itself is always kept; works again by itself | the same |
| Two restored databases, or a restored one and the first one, both went on; one or both left only notes and no list | Never put together. It stops and names both; a person chooses with `--database` | `copy.test.ts`, `copy-chain` |
| A newer list was lost on the way, and only a note that was sent again says so, whose deletion an older list knows already | It stops and names the list; with the newest list the withdrawn work stays withdrawn | `copy.test.ts`, `copy-chain` |
| Such a note cannot be read | It stops, names the file, and goes on only when a person accepts it | `copy.test.ts` |
| Lost again and again before the first list was written | Each follows the one before; nothing comes back | `copy-chain` |
| Restore after restore: the numbers begin anew | Yes | `330_…`, `copy-chain` |

The stand-in follows Backblaze's public description. **It is not Backblaze:** what the real service does is known only in Phase 8.

## What Phase 8 has to confirm

1. **Before the account is opened**, on Backblaze's own pages, with the date: the **price** and whether a card is asked for; the
   **permissions** of a "Write Only" and a "Read Only" key; the **region** EU Central; the **privacy** side (a company from the USA,
   storage in the Netherlands, data processing agreement).
2. **With the real bucket and made-up files**, because Backblaze's pages leave it open: that a key with `writeFiles` alone can do what the server needs (its public
   description says so), and that the server refuses a second one with more; the form of the region's address, which the server checks; that a file hidden by the rule
   can still be read by its number; that the rule really deletes.
3. The migrations, the hosted rehearsal with a **lost** source, and a measured first week.

## The issue is closed only when

- [ ] the place outside is chosen, set up and paid for if necessary, by the owner;
- [ ] the tests above pass in GitHub as well, and the points of "What Phase 8 has to confirm" are answered;
- [ ] a hosted rehearsal with a **lost** source has passed with a deletion made seconds before the loss, and once with a list that did not arrive
      and a note that was sent again afterwards (S7-1);
- [ ] the Privacy Policy, the deletion page and the runbook say what is really true;
- [ ] somebody other than Claude has reviewed it (the fifth review, 2027-01-01, found five faults; its corrections have to be looked at).
