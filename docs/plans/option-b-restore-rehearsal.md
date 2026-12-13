# Option B: hosted restoration rehearsal (complete plan for the owner's approval)

Status: **approved in principle by the owner 2026-12-13**; execution planned before Phase 7 and
before any valuable original is uploaded. **Not yet authorised to run:** no second project is
created and no live rehearsal starts until the owner approves the final, security-reviewed
execution instructions. Before that, Claude:
- reviews the GitHub-runner method against the public repository's security model: temporary
  secret and credential isolation; restricted workflow execution and trusted code; no plaintext
  in logs, artifacts or caches; restore-target verification; safe clean-up after success or
  failure; backup scope (authentication and Storage recovery included); protection of the
  permanent encryption key; free-tier capacity and costs;
- proves the rehearsal workflow on fabricated data;
- presents the final execution instructions for separate approval.

**Mandatory before:**
- any valuable original literary file is uploaded;
- launch (owner, 2026-12-03, reconfirmed 2026-12-13).

It does not block development with fabricated content.

## 1. Purpose and what it proves

The rehearsal tests the **real disaster-recovery path** end to end:
1. take an existing encrypted hosted backup (database, plus media with originals);
2. open it with **your real key**;
3. restore it into a **separate, empty hosted project**;
4. verify data, structure, security, access behaviour and every original file;
5. measure the time taken;
6. delete the copy.

**Done so far, none of which is Option B:**
- restore drills of fabricated data on a CI runner (runbook 5 D);
- the weekly automated restore test with fabricated files;
- your own local decryption and checksum check of a real backup (5 B).

No real backup has yet been restored into a hosted database.

## 2. Prerequisites

| # | Prerequisite | State today |
|---|---|---|
| P1 | Your approval of this plan and of a second Supabase project, `literary-website-restore` (same organisation and region as dev) | Needed |
| P2 | A fresh manual **Backup** with originals, run just before, completed and verified (SHA-256 recorded) | Ready to dispatch when you approve (the backup workflow is proven) |
| P3 | Your real age key and passphrase, on your laptop only | You have them (used in 5 B) |
| P4 | Restore tools: `psql` and the AWS CLI | Not on the laptop (measured 2026-12-12); **present on GitHub runners**, hence the runner option |
| P5 | A rehearsal workflow `backup-restore-rehearsal.yml` (manual-only), written by Claude and proven first on fabricated data in CI | To be written after approval (about half a day) |
| P6 | About 50 MB free on the laptop for the opened files | Available (2.7 GB free) |
| P7 | Dependabot #7 (actions v7) settled, so the rehearsal runs on the same action versions as the backup | Done: merged 2026-12-13; Backup 48994253395 and restore test 48994256135 passed on v7 |

## 3. Procedure (recommended: open on the laptop, restore on a runner)

| Step | Who | What | Time |
|---|---|---|---|
| 1 | Claude | Dispatch **Backup**; verify completion, checksums, no plaintext left, clean logs | 10 min |
| 2 | You | Create the project `literary-website-restore` (free) | 3 min |
| 3 | You | In it: **turn off new sign-ups** (Authentication settings), create a private bucket `rehearsal-inbox`, create an S3 access key (Storage settings) | 5 min |
| 4 | You | Download the two backup artifacts; run `Open-Backup.ps1` with your real key (checksums verified, as in 5 B) | 5 min |
| 5 | You | Make a **one-time** age key (`age-keygen`); re-seal the opened folders to it (one command per file, written out in the runbook); delete the opened plaintext | 5 min |
| 6 | You | Upload the two re-sealed files to `rehearsal-inbox` (dashboard) | 3 min |
| 7 | You | Add four temporary repository secrets: restore session-pooler URL, S3 key id, S3 secret, one-time age identity | 5 min |
| 8 | You or Claude | Dispatch `backup-restore-rehearsal.yml` | 1 min |
| 9 | Runner | Fetch the files from the inbox; open them; check every SHA-256; `restore-db.sh` (refuses a non-empty target or the source); `restore-media.sh`; `check-originals.sh`; fingerprint comparison; `access-probes.sql`; shred the plaintext. Output: counts and pass/fail lines only | about 10 min |
| 10 | Claude | Read-only verification (section 4); record the drill-log entry | 15 min |
| 11 | You (optional) | Point the local app at the restore project for 5 minutes: home page, one placeholder work, admin sign-in with MFA | 10 min |
| 12 | You | **Clean-up, the same day:** delete the four secrets, the one-time key and the restore project (bucket and files go with it); confirm the opened files are gone | 10 min |

**Your total time:** about 1–1.5 hours, in one sitting.

**Alternative (everything on the laptop):** this needs `psql` and the AWS CLI installed (several
hundred MB with 2.7 GB free) and an installation approval. The plaintext never leaves the laptop,
but disk and memory are tight. **Not recommended.**

## 4. Verification and pass criteria

| Check | Pass when |
|---|---|
| Checksums | Both backup files match the recorded SHA-256; every opened file matches its manifest |
| Row counts | Every table in `public`, `private`, `auth` and `storage` equals the source at backup time (counts only) |
| Structure and security fingerprint | Per category the same as the source: tables, columns, constraints, indexes, functions with bodies, policies, grants, RLS flags, triggers, enums, storage policies (`fingerprint.sql`/`compare-fingerprints.sh`; aggregate output) |
| Access behaviour | `access-probes.sql`: anon sees only listed public rows; drafts, private tables and protected text refused |
| Originals | Every media file present with its recorded SHA-256 (`check-originals.sh`) |
| Privileges | Restored grants equal the source's (the restore switches off the new project's default grants) |
| Recovery time | Measured from step 4 to the end of step 9; recorded as the real recovery time |

**Passed only if every row passes and the clean-up is confirmed.** Anything else is recorded with
its evidence, fixed, and the rehearsal repeated.

## 5. Potential costs

| Item | Expected cost |
|---|---|
| Second Supabase project | **None on the Free plan**, which allows two active projects; dev plus restore fits. Deleted the same day, which frees the slot for production later. The dashboard shows any charge before creating; **if it shows one, stop and tell Claude** (an organisation on a paid plan pays compute per hour for an extra project) |
| Storage and bandwidth | A few MB: no charge |
| GitHub Actions | Public repository: no charge for minutes. No artifacts are uploaded by the rehearsal, so the 400 MB backup headroom is unaffected |
| Software | None installed (recommended option) |
| Your time | About 1–1.5 hours |

## 6. Security considerations

- **Your real key never leaves your laptop.** The runner gets only a one-time key, deleted after
  the run. If the one-time key leaked, it would open only the re-sealed rehearsal copy, which is
  deleted the same day.
- **The restored copy holds the same sensitive records as dev:**
  - your account, password hash, MFA factor and sessions;
  - the works and revisions.

  Mitigations:
  - the project is private to you;
  - sign-ups are off;
  - its address is not shared or linked anywhere;
  - it is never connected to a deployed site;
  - it is **deleted the same day**.

  Sessions copied there are signed for the dev project and are not valid on the restore
  project's address.
- **Plaintext exposure:**
  - on your laptop between steps 4 and 5 (as in 5 B), deleted at once;
  - on the runner for the minutes of step 9, shredded at the end, exactly as the nightly backup
    job already handles plaintext when it dumps.
- **Repository secrets:**
  - stored encrypted by GitHub, masked in logs, unavailable to pull requests from forks;
  - the workflow is `workflow_dispatch` only, on `develop`, with read-only `contents` permission;
  - removed after the run.
- **The public repository** receives no backup content: files go only to the restore project's
  private bucket. The workflow prints counts and pass/fail lines only. Its log is scanned
  afterwards for any credential pattern, as done for every backup.
- **Claude** reads only counts, fingerprints and results, never content. Claude never signs in to
  either project as you, and never sees the passphrase, real key or database password.
- **The source dev project is never written.** `restore-db.sh` refuses the source as a target.

## 7. Required owner actions (summary)

1. Approve this plan and the second project (P1).
2. Choose a date. Recommended: before Phase 7 if you want to upload real originals during
   Phase 7; otherwise at the start of Phase 8.
3. On the day: steps 2–7, 11 (optional) and 12 above.

## 8. Outcome

A drill-log entry in `docs/runbooks/backup-restore.md` section 8, with:
- the backup run;
- checksums;
- counts and fingerprint results;
- probe results;
- the recovery time;
- the clean-up confirmation.

Then ROADMAP marks the Option B gate passed. Until then, uploading valuable originals stays
blocked.
