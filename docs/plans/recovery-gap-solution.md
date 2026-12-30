# RECOVER-03: a deleted comment can come back after a complete loss

**Status: OPEN, blocks the launch** (owner, 2026-12-30). The final recommendation of 2026-12-31, for the owner's decision; nothing
here is built, bought or switched on, and no real backup was touched.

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
made a restore repeatable and refuses an incomplete list. **What is still
needed for the place outside:** an own record of which numbers have to be there, so that a missing note is noticed at once.

## Why the parts that exist do not close it

- The regular job sends the copy **after** the deletion was confirmed to the reader. If the database is lost in that
  minute, or while the copying fails, the promise is broken and nobody knows for whom.
- Only the deletion of an account asks for a copy at once; a comment waits for the job.
- GitHub holds the lists and the backups together. Losing that account loses both.

## Proposed solution

**The place outside knows of a deletion before the reader is told that it is done.**

1. **One small sealed note for each deletion.** After the database has deleted a comment, reaction, help request or
   account, the server writes one encrypted note (kind, random number, time) to the place outside, and only then
   answers "deleted". Notes are only added, never written over, so two readers at the same moment cannot replace each
   other's. Each has the number of its deletion, so sending it twice does no harm, and "arrived" is only believed after the place
   has confirmed that very note, not because a request did not fail.
2. **The deletion itself is never refused.** If the place outside does not answer within 2 seconds, the comment is
   still deleted. The number stays marked "not yet copied", the regular job tries again every minute, and the answer to
   the reader is true: *"Deleted. It may take a few minutes until this is also certain in our backups."* (words for the
   owner's approval).
3. **The complete list every minute stays**, as it is built. It also carries decisions, hidden comments, access, Terms
   and email choices. After a complete loss the newest list **and all notes that are still there** are applied together, each number
   once. Not only the notes "newer" than the list: a deletion that began before a list was written can be finished after it, and
   clocks would then leave it out.
4. **The Studio warns** when a deletion has not been copied for 15 minutes, or no list has arrived for an hour (now: 26
   hours).
5. **Old notes end**, like the lists, within 30 days, by a rule of the place outside, not by a right of the website (below).

**What is left then:** only a deletion that was answered with the second sentence, and only if the database is lost
before the next successful try. No design makes the loss of both places at the same time harmless, so the runbook keeps
its advice to tell readers after such a restore. *Nothing here should be described as a guarantee.*

## The independent private storage: recommendation

**Backblaze B2, a new account in the region "EU Central" (Amsterdam). Expected cost: 0 USD a month.** Checked on the
providers' own pages on 2026-12-31:

| It must | Backblaze B2 | Cloudflare R2 |
|---|---|---|
| belong to another provider and account than the database and GitHub, because one lost account may not take both | Yes | Yes |
| have a key that can only **add** files, so that a stolen server key cannot read or destroy them | **Yes:** a "Write Only" key for one bucket. It can upload and hide, not read, list or delete | **No:** every key that writes can also read; R2 has to be bought before a key can be made |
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
4. Key 1, "Write Only", for this bucket: into the hosting's secret settings (`RECOVERY_COPY_*`), nowhere else.
5. Key 2, "Read Only", for this bucket: into the owner's password store and one other place, never on the server.
6. Add the provider to the private list of providers, and to question 13 for the professional review (a company from the USA with
   storage in the Netherlands; it sees only sealed files).

## Work and order

1. **Owner:** approves this recommendation and the second sentence for the reader (point 2 above). Nothing is opened before that.
2. **Claude, after approval:** a prepared migration (marks "not yet copied"), the notes, the way to this provider (three requests:
   sign in, ask for an upload address, upload; it answers with the name, bucket and sum of the stored file, which are compared; no
   new package), the second sentence, the Studio's warnings, `reconcile-deletions.sh` for list and notes together, and the reading
   of hidden files. Text-reading pages get no script.
3. **Tests with fabricated data**, on the laptop and in `backup-restore-test.yml`:
   - deleted and noted, then the database is destroyed at once: the comment does not come back;
   - the place outside is unreachable: the comment is deleted, the second sentence is shown, the job catches up;
   - two deletions at the same moment: both notes are there;
   - an answer that is lost after the note has arrived, a note that arrives twice, late or in another order, and a deletion that is
     finished while a list is being written: nothing comes back;
   - a changed, foreign or missing note: refused, and the database stays closed;
   - the server's key can neither read nor delete.
4. **Phase 8:** migrations, the place and its keys, one rehearsal on a hosted project, then a measured first week.

## The issue is closed only when

- [ ] the place outside is chosen, set up and paid for if necessary, by the owner;
- [ ] all tests of step 3 pass, in GitHub as well;
- [ ] a hosted rehearsal with a **lost** source has passed with a deletion made seconds before the loss;
- [ ] the Privacy Policy, the deletion page and the runbook say what is really true;
- [ ] somebody other than Claude has reviewed it.
