# Keeping the policies true

The Privacy Policy, the Terms of Use, the cookie texts and the account pages describe what the site really does. This
page says where each number lives, what is checked by itself, and what to go through **before** a change is published.
It is not legal advice, and following it does not certify anything.

## Where the numbers live

| What | Written here | Used by |
|---|---|---|
| Every period, limit and age the policies promise | `src/config/policy-values.ts` | Pages, the Studio, reminders, tests |
| How long the database keeps things | `private.kept_for()` in migration 31 (a later migration replaces the function as a whole) | The regular jobs |
| Fixed numbers inside database rules (appeal 90 days, reopening 14 days, notice of new policies 14 days, reminders) | Migrations 22, 24, 25, 30, 31 | The database |
| The texts | `src/features/legal/texts/{privacy,terms}-{en,ne}.ts` | The policy pages; the Studio stores each published version unchanged |
| Backups on GitHub | `retention-days` in `.github/workflows/backup.yml` | GitHub |
| Limits for uploads | `src/config/media.ts`, `src/features/support/`, `src/features/reader-auth/profile-schema.ts` | Forms and the server |

`tests/unit/policy-values.test.ts` reads all of them and **fails** when the site, the migrations, the interface texts, the
backup job or either language says something else. It cannot judge sentences without a number; that is the list below.

## Before a change is published

Go through this whenever a change touches one of these. If any answer is yes, the texts in **both** languages change
in the same commit, and the list of changes (`docs/plans/policy-corrections.md` or its successor) gets a line.

- [ ] **Personal information.** Does the site ask for, receive or keep something new, or use something for a new purpose?
- [ ] **Who can see it.** Does anything become visible to visitors, other readers, or a new page of the Studio?
- [ ] **Signing in.** Does registration, the session, a cookie or the age question change?
- [ ] **Statistics.** Is anything new counted? Does it still wait for "Accept all", and does refusing still stop it?
- [ ] **The browser.** Is a new cookie or stored item written? (Section 1 of the Privacy Policy, the cookie choices.)
- [ ] **How long.** Does a period change? Change `policy-values.ts`, a **new** migration for `private.kept_for()`, and the
      texts. A longer period for information that already exists needs the owner's explicit decision.
- [ ] **Moderation.** New category, level, automatic step or deadline? (Terms section 5, Privacy section 3 and 6.)
- [ ] **Other services.** A new provider, or an old one with a new task or country? Update the owner's private list of
      providers and check section 5 of the Privacy Policy and question 13 for the professional review.
- [ ] **Emails.** A new kind of email, a new default, or one that can no longer be switched off?
- [ ] **Readers' rights.** Download, correction, deletion, appeal: does everything new appear in the download or in its
      list of what is left out? Does deleting the account remove it?
- [ ] **Backups.** Would a restore bring it back after it was deleted? Then it needs a line in `private.deletion_records`.
      A new place where readers delete something also calls `recordDeletion()` (`src/lib/recovery/notes.ts`).
      Would it bring back an old choice? Then `private.deletion_list()` and `recovery_reapply()` need it too.

Then:

1. A change that matters to readers is a **significant** change: at least 14 days' notice, for the Terms the question to
   accept them again. Studio → Policies shows both choices when a version is published.
2. A published version is never edited, only followed by a new one.
   Right after publishing one, start the Backup workflow by hand: then its exact words are kept outside the database, too
   (`docs/runbooks/backup-restore.md`, section 5 E).
3. A sentence the professional review has approved is not rewritten without asking again.
4. Both languages say the same. Nepali is not a summary: same rights, exceptions, numbers and buttons.

## Things people do, not the site

These promises rest on the owner. The Studio reminds about the first three.

| Promise | What to do | How often |
|---|---|---|
| Own backup copies: 90 days, always keeping the newest that works | `docs/runbooks/backup-restore.md`, section 6 | Monthly |
| Privacy requests are answered | Studio → Support; reminders after 7, 14 and 21 days | When they arrive |
| Open requests do not wait for ever | Studio → Support; reminders after 30, 60 and 90 days | When they appear |
| Contact messages: 12 months after they are closed | They lie in the owner's **mailbox** only, where the site deletes nothing. Delete them there after 12 months, or earlier when a reader asks for it. (Emails about help requests hold the number only) | Monthly |
| A guest's request that must be deleted | Studio → the request → *Delete this request* | On request |
| After a restore, deleted things are deleted again | `docs/runbooks/backup-restore.md`, section 5 E | After every restore |
| After a restore, periods end again | The switch is off in a restored copy. Same section, "Before periods end again". Until it is on, things stay longer than the policy says | After every restore, soon |
| The hosting provider's own access logs | Set to 90 days at most in its dashboard, or note the real period in the policy | At launch; when the provider changes |
| The list of providers is current | The owner's private list | Yearly, and with every change |
