# RECOVER-03: a deleted comment can come back after a complete loss

**Status: OPEN, blocks the launch** (owner, 2026-12-30). A proposal for the owner's review; nothing here is built,
bought or switched on, and no real backup was touched.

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
   other's.
2. **The deletion itself is never refused.** If the place outside does not answer within 2 seconds, the comment is
   still deleted. The number stays marked "not yet copied", the regular job tries again every minute, and the answer to
   the reader is true: *"Deleted. It may take a few minutes until this is also certain in our backups."* (words for the
   owner's approval).
3. **The complete list every minute stays**, as it is built. It also carries decisions, hidden comments, access, Terms
   and email choices. After a complete loss the newest list **and** all notes newer than it are applied together.
4. **The Studio warns** when a deletion has not been copied for 15 minutes, or no list has arrived for an hour (now: 26
   hours).
5. **Old notes end after 30 days**, like the lists: a rule of the place outside, not a right of the website.

**What is left then:** only a deletion that was answered with the second sentence, and only if the database is lost
before the next successful try. No design makes the loss of both places at the same time harmless, so the runbook keeps
its advice to tell readers after such a restore. *Nothing here should be described as a guarantee.*

## The independent private storage

| It must | Because |
|---|---|
| belong to another provider and another account than the database and GitHub | one lost or locked account may not take both |
| be private, with a key that can only **add** files, not read or delete them | a stolen server key could otherwise delete the evidence |
| delete files itself after 30 days | nothing collects, and the policy's 30 days hold |
| let the owner read with a second key, kept apart from the server | recovery must work when the server is lost |
| lie in a known region | the Privacy Policy and question 13 for the professional |

It needs almost no room: a note is under 1 KB, a list some KB.

| Choice | Cost | For | Against |
|---|---|---|---|
| **A. Object storage at another provider** (Backblaze B2 or Cloudflare R2) — **recommended** | Both have a free tier of 10 GB, far more than needed; a new account, and possibly a payment card | Truly independent | A small part of the code must sign its requests in another way (no new package). Whether a key can be limited to adding, and the 30-day rule, still have to be **checked at the provider** before choosing |
| B. A second Supabase project | Free plan, if a project is still available | Works with the code as it is | Same provider: a locked account or a failure there takes both. A recovery also needs a free project |
| C. Point-in-Time Recovery of Supabase | About 100 USD a month for 7 days, plus the Pro plan | At most about two minutes of **everything** are lost, not only deletions | The highest price; the same provider. Deleting the project deletes its backups too. It makes A less urgent, it does not replace it |
| D. Only the hourly list on GitHub | None | Built | Leaves an hour or more. A bridge, **not enough to close this issue** |

Prices as published by the providers on 2026-12-30:
[Supabase](https://supabase.com/docs/guides/platform/backups),
[Backblaze](https://www.backblaze.com/cloud-storage/pricing),
[Cloudflare](https://developers.cloudflare.com/r2/pricing/).

## Work and order

1. **Owner:** choose A, B or C. Nothing is bought or opened before that.
2. **Claude, after approval:** a prepared migration (marks "not yet copied"), the notes, the way of signing, the second
   sentence, the Studio's warnings, `reconcile-deletions.sh` for list and notes together. Text-reading pages get no script.
3. **Tests with fabricated data**, on the laptop and in `backup-restore-test.yml`:
   - deleted and noted, then the database is destroyed at once: the comment does not come back;
   - the place outside is unreachable: the comment is deleted, the second sentence is shown, the job catches up;
   - two deletions at the same moment: both notes are there;
   - a changed, foreign or missing note: refused, and the database stays closed;
   - the server's key can neither read nor delete.
4. **Phase 8:** migrations, the place and its keys, one rehearsal on a hosted project, then a measured first week.

## The issue is closed only when

- [ ] the place outside is chosen, set up and paid for if necessary, by the owner;
- [ ] all tests of step 3 pass, in GitHub as well;
- [ ] a hosted rehearsal with a **lost** source has passed with a deletion made seconds before the loss;
- [ ] the Privacy Policy, the deletion page and the runbook say what is really true;
- [ ] somebody other than Claude has reviewed it.
