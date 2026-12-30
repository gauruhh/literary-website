# Phase 8: activation checklist

Prepared 2026-12-30 (owner, final corrections, section 9). **Phase 8 has not begun; nothing here is done.** The website
and its policies describe functions that work on the laptop and **wait here for activation**. The order matters: each
step names what must come before it. The policies stay **drafts without a date** until step 9.

Before everything: Phase 7 is accepted, the branch is pushed with permission, GitHub's checks are read, and somebody
other than Claude has looked at the security of migrations 17 to 32. (17 to 31 were reviewed independently on 2026-12-30: ten
findings, corrected by migration 32; a second look the same day found five more, a third one six more, all corrected in the same
migration. **This last version has not been looked at by anybody else.**)

## 1. Migrations 17 to 32

- [ ] A successful Backup **with originals**, less than 24 hours old, and no upload since.
- [ ] Checksums of the files compared with the reviews (`docs/security/migration-18-review.md`, `migration-19-20-review.md`,
      `migrations-21-26-review.md`, `migrations-27-30-review.md`, `migration-31-review.md`, `migration-32-review.md`; 17 in the P7-4 report).
- [ ] The owner applies them one after the other, 17 to 32. None may be left out; each needs the one before it. **29 to 32 on
      the same day, without a stop:** the lists of 29 to 31 are refused later (`backup-restore.md`, section 5 E).
- [ ] The website of the same version goes online with them: the old one does not send the number of a copy or the shown Terms.
- [ ] Read-only check by Claude (tables, rules, rights), then a second Backup.
- [ ] `database.types.ts` made again from the project: no difference.

What each one is for: `docs/plans/requirements-register.md`, "The migrations".
Nothing is switched on by applying them: no email, no deletion, no mark, no statistics.

## 2. Hosting

- [ ] The place is chosen and the owner allowed the deployment (and its cost, if any).
- [ ] Settings from `.env.example`. New since the last hosted check: `SITE_SERVER_KEY`, `JOBS_SECRET`, `RECOVERY_COPY_*`,
      `CONTACT_*`, `SOCIAL_*_URL`, `ANALYTICS_COUNTRY_HEADER`.
- [ ] `select private.set_server_key('…')` once (`docs/runbooks/regular-jobs.md`).
- [ ] **Access logs:** find out what the hosting place writes down (addresses, search words, `/api/` calls) and for how
      long. Set 90 days or less. If that is impossible, the policy (section 6, security logs) must say the real period
      **before** it is published.
- [ ] The database's key logging condition on production (migration 14 review, F3).

## 3. Email

- [ ] Provider, own domain, SPF, DKIM and DMARC (`docs/runbooks/gauruh-email-setup.md`).
- [ ] Supabase Auth sends through it, with the templates from `supabase/templates/` in both languages.
- [ ] One real test each, to the owner's own address: confirm, reset, reply, decision, help request, policy, refusal.
- [ ] Without this step: no confirmation reaches a reader, so **registration cannot open.**

## 4. The regular job

- [ ] A scheduler calls `/api/jobs` every minute. Needs 1 to 3.
- [ ] The Studio's dashboard shows that it runs.

## 5. Deleting after the periods ("retention")

- [ ] `select * from private.retention_due();` looks right to the owner. Look at `unconfirmed` especially: the first run
      also ends old unconfirmed registrations of the development time.
- [ ] A successful Backup on the same day.
- [ ] `update private.site_settings set retention_enabled = true;` A restore switches it off again (`backup-restore.md`, section 5 E).
- [ ] Until this is done, **section 6 of the Privacy Policy is not true yet.** So it comes before step 9.

## 6. Addresses of permanently suspended accounts

- [ ] The professional answered question 14 (`docs/plans/policy-corrections.md`).
- [ ] Yes: create `email_mark_key` and keep a copy of it apart (`docs/runbooks/regular-jobs.md`).
- [ ] No: the sentences about it leave the Privacy Policy (section 6), the Terms (section 6) and the page about deleting
      an account **before** step 9.

## 7. Statistics

- [ ] `ANALYTICS_HASH_KEY`, `ANALYTICS_CLIENT_IP_HEADER`, `ANALYTICS_COUNTRY_HEADER` with headers that the hosting place
      sets itself and visitors cannot forge (Phase 6 review, F2 and A8).
- [ ] Checked on the real site: before "Accept all" nothing is sent; after "Reject all" nothing is sent.
- [ ] Without the settings nothing is counted, and the policy's "if you agree" stays true.

## 8. Backups and recovery

- [ ] The nightly Backup points at the production project and also seals the list of deletions.
- [ ] `DELETION_LIST_HOURLY` = `on` (free, needs nothing new).
- [ ] **Owner's decision:** a private place outside for the site's own copy (`RECOVERY_COPY_*`; recommendation and setup:
      `docs/plans/recovery-gap-solution.md`). Without it up to an hour, or a day, of deletions is not known after
      a total loss. The place has to: be private; let the server's token only **add** files; let another token of yours name and
      read them; **delete each file itself after 30 days** (nothing on the site does, and the policy says 30 days).
- [ ] **Blocks the launch (RECOVER-03, owner, 2026-12-30):** a comment deleted after the last surviving list comes back
      after a complete loss. Every box at the end of `docs/plans/recovery-gap-solution.md` is ticked.
- [ ] The rehearsal with a hosted, separate project repeated, now with the list; also once without the old database.
- [ ] `email_mark_key`, `RECOVERY_COPY_KEY` and the backup key are kept in two places apart from the server.

## 9. Policies

- [ ] The professional review is done (questions in `docs/plans/policy-corrections.md`), changes approved by the owner.
- [ ] Every sentence is true **on the real site**: steps 2 to 8 are done, or the sentence has changed.
- [ ] The owner chooses the date; the Studio publishes Privacy Policy and Terms, both languages, as version 1.0.
- [ ] From then on every change follows `docs/legal/keeping-policies-true.md`.

## 10. Real devices and the last look

- [ ] **Firefox, blocks the launch:** the cause is known (Mozilla bug 2090055, corrected in Firefox 163, planned for 2027-01-08; OI-S27).
      The test tool is updated. Left: the result of `.github/workflows/released-firefox.yml` on GitHub, 163.0 in place of the beta when it
      is out, and the owner's acceptance.
- [ ] A normal Firefox and Safari on an iPhone or a Mac, with the journeys in the final report's list of open failures.
- [ ] Listening with NVDA, TalkBack and VoiceOver.
- [ ] The About page: signature, name, the author's own sentence and the social links. No placeholder is left there; the
      owner says whether that is all it should say.
- [ ] The placeholder works are gone; the owner's originals are checked letter by letter.
- [ ] The owner gives permission to launch.
