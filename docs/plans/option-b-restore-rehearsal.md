# Option B: hosted restoration rehearsal (complete plan for the owner's approval)

Status: **✅ passed and accepted 2026-12-13** (hosted run 49093492525; report `docs/status/2026-12-13-option-b-acceptance-report.md`). The owner moved the session forward from 2026-12-14 to 2026-12-13. Originally: approved in principle by the owner 2026-12-13; execution planned before Phase 7 and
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

**Update 2026-12-13:** review done (`docs/security/option-b-review.md`); the workflow is proven on
fabricated data (Backup restore rehearsal 49077740568, PR #11, not merged); the final
instructions are in section 9 and await the owner's separate approval.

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

## 9. Final execution instructions

**Owner decision 2026-12-13:** approved in principle; the live session is planned for
**Monday 14 December 2026**, run from the step list in `docs/runbooks/option-b-rehearsal-session.md`.
That list adds a check that only one free project is active across your organisations, and
Claude's API check of the environment's protection before the run.

### Full commands (2026-12-13; for the owner's separate approval)

Security review: `docs/security/option-b-review.md`. Workflow, scripts and fabricated proof:
PR #11, Backup restore rehearsal 49077740568 ✅. These instructions **replace steps 4–12 of
section 3**:
- the re-seal now streams from your key to the one-time key, so no plaintext is written on
  the laptop;
- the credentials go into a protected GitHub environment, not repository secrets.

**Nothing below happens before you approve it.** Approving means approving all five:
1. merging PR #11 into `develop`;
2. creating the project `literary-website-restore`;
3. creating the environment `restore-rehearsal` with 6 secrets;
4. one hosted run;
5. the same-day clean-up.

### Before the day
- Choose a date and keep about 1 hour free in one sitting.
- Don't sign in to the development app between the fresh Backup (A1) and the run (A7). A
  sign-in changes `auth.users` and fails the comparison (review R4).

### A. On the day

**A1. Fresh Backup** (Claude). Claude dispatches Backup with originals, then verifies it:
completion, checksums, no plaintext left, a clean log. Claude gives you the run id and both
SHA-256 values.

**A2. Create the restore project** (you, dashboard):
1. New project `literary-website-restore`, in the same organisation and region as development,
   on the Free plan.
2. Generate a database password of **letters and digits only, at least 16 characters**. Keep it
   only until A6.
3. **If the dashboard shows any charge, stop and tell Claude.**
4. In the new project:
   - Authentication → Sign In / Providers: turn off **Allow new users to sign up**.
   - Storage: create a **private** bucket `rehearsal-inbox`.
   - Storage → Settings → S3 Connection: note the endpoint and region, and create one S3
     access key.

**A3. Download and check the two artifacts** (you, PowerShell, in a folder outside the project
and outside synced folders, for example `D:\rehearsal`):
```powershell
gh run download <run id> -R gauruhh/literary-website -D D:\rehearsal\downloads
Get-ChildItem D:\rehearsal\downloads -Recurse -File -Filter *.age | ForEach-Object { "$($_.Name) $((Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLower())" }
```
Both hashes must equal the values Claude gave in A1. Use `-File`: `gh` saves each file inside a
folder of the same name, which also ends in `.age`.

**A4. One-time key and re-seal** (you; your real key and passphrase stay on this computer):
```powershell
$RehearsalFolder = 'D:\rehearsal'
age-keygen -pq -o "$RehearsalFolder\one-time-key.txt"
$RecipientKey = (age-keygen -y "$RehearsalFolder\one-time-key.txt").Trim()
Get-ChildItem "$RehearsalFolder\downloads" -Recurse -File -Filter *.age | ForEach-Object {
  powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\backup\Reseal-Backup.ps1 `
    -Backup $_.FullName -Identity '<path to your real key>' -Recipient $RecipientKey `
    -OutputFolder "$RehearsalFolder\resealed"
  "exit code: $LASTEXITCODE"
}
Get-ExecutionPolicy -List
```
- **Variable names:** PowerShell variable names ignore case, so use distinct names. The first
  version of this step used `$R` and `$r`, which are the same variable (corrected 2026-12-13).
- **Execution policy:** the script runs in a child PowerShell whose execution policy is relaxed
  for that process only. No user or machine setting changes, and `Get-ExecutionPolicy -List`
  shows that. If Windows reports the script as unsigned and downloaded, or a Group Policy
  override appears, stop and tell Claude. Don't switch to `Bypass`.
- age asks for your passphrase twice, once per file. Type it only at age's prompt.
- Each file ends with "Re-sealed … sha256 …".

**A5. Upload** (you, dashboard): put the two files from `D:\rehearsal\resealed` into the
`rehearsal-inbox` bucket.

**A6. Environment and secrets** (you).
1. In GitHub, go to Settings → Environments → New environment `restore-rehearsal`.
   - **Required reviewers:** yourself. Leave *Prevent self-review* off, and turn **off**
     *Allow administrators to bypass configured protection rules*.
   - **Deployment branches:** Selected branches → `develop`.
2. Add the five restore-project secrets. Each command prompts for the value hidden; paste it
   only there:
   ```powershell
   gh secret set REHEARSAL_DB_URL --env restore-rehearsal -R gauruhh/literary-website
   gh secret set REHEARSAL_S3_ENDPOINT --env restore-rehearsal -R gauruhh/literary-website
   gh secret set REHEARSAL_S3_REGION --env restore-rehearsal -R gauruhh/literary-website
   gh secret set REHEARSAL_S3_ACCESS_KEY_ID --env restore-rehearsal -R gauruhh/literary-website
   gh secret set REHEARSAL_S3_SECRET_ACCESS_KEY --env restore-rehearsal -R gauruhh/literary-website
   ```
   `REHEARSAL_DB_URL` is the restore project's **Session pooler** URI, port 5432, with its
   password filled in.
3. Add the one-time identity:
   ```powershell
   Get-Content D:\rehearsal\one-time-key.txt -Raw | gh secret set REHEARSAL_AGE_IDENTITY --env restore-rehearsal -R gauruhh/literary-website
   ```
4. Then discard the restore password.

**A7. Run** (you, or Claude on your word):
```powershell
gh workflow run backup-restore-rehearsal.yml -R gauruhh/literary-website --ref develop -f mode=hosted -f confirm=rehearse-restore-into-empty-project
```
Then approve the pending deployment in the Actions tab. It names the run and the commit.

**A8. Verification** (Claude). Claude reads the aggregate log and scans it for every
credential pattern, project reference and the one-time key. Claude checks the pass lines:
target, inbox, checksums, data, structure, schema and roles dumps, probes, media read-back and
source unchanged. Claude records the drill-log entry with the recovery time.

**A9. Optional** (you, about 10 minutes): sign in to the restore project's dashboard and look
at a placeholder work's row count and one Storage file's presence. Don't connect the app or a
deployed site to it.

### B. Clean-up, the same day, whatever the outcome (you)
1. GitHub → Settings → Environments → `restore-rehearsal` → **Delete**. This deletes its 6
   secrets.
2. Delete the folder:
   ```powershell
   Remove-Item -Recurse -Force D:\rehearsal; Test-Path D:\rehearsal
   ```
   It must print `False`. Your encrypted downloads are copies of the Backup artifacts, so
   nothing is lost.
3. Dashboard → `literary-website-restore` → Project settings → General → **Delete project**.
4. Tell Claude. Claude confirms through the API that no environment remains:
   `gh api repos/gauruhh/literary-website/environments` shows `total_count` 0.

### C. Pass, fail and repeat
- **Passed** only if every check in A8 passes and the clean-up is confirmed. ROADMAP then marks
  the Option B gate passed.
- **Any failure:** do the clean-up, then Claude investigates from aggregate output only (review
  R1: hosted platform differences are the first suspect). Repeat from A1 with a new project.
  Nothing is ever repaired in place.
