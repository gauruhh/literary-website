# Option B: full hosted restoration rehearsal (prerequisites and plan for approval)

Status: **proposed 2026-12-12; needs the owner's separate approval** (it creates a second
Supabase project). **Mandatory before launch and before any valuable original literary file is
uploaded** (owner, 2026-12-03). It does not block development with fabricated content.

**Goal:** prove the real disaster-recovery path end to end:
1. take an **existing** encrypted hosted backup (database and media with originals);
2. open it with the owner's **real** key;
3. restore it into a **separate, empty hosted project**;
4. verify data, structure, security, access behaviour and originals;
5. document the procedure and delete the copy.

**What has been done so far (not Option B):**
- fabricated-data restore drills on a runner (5 D);
- the weekly automated restore test with fabricated files;
- the owner's local decryption and checksum check of a real backup (5 B; M5 Part B).

No real backup has been restored into a hosted database.

## 1. Prerequisites

| # | Prerequisite | Who | Notes |
|---|---|---|---|
| P1 | Approval to create a second free Supabase project, e.g. `literary-website-restore`, in the same organisation and region | Owner | Free plan: two active projects. It is deleted after the rehearsal, which frees the slot for production later. No cost |
| P2 | The backup to restore: a fresh manual **Backup** with originals, run just before | Owner authorises; Claude dispatches and verifies | As for the migrations. Its SHA-256 values are recorded |
| P3 | The owner's real age key and passphrase, on the laptop only | Owner | Never sent to Claude, GitHub or anywhere else |
| P4 | Restore tools | See section 2 | `psql` and the AWS CLI are not on the laptop (measured 2026-12-12); `age` is |
| P5 | Disk: about 50 MB for the opened backups (today's backups are ≈0.15 MB database and ≈0.27 MB media, encrypted) | — | Fits within the 2.7 GB free; deleted afterwards |

## 2. Where the restore runs: two options

**Option 1 (recommended): open on the laptop, restore on a GitHub runner.**
1. The owner downloads the chosen backup artifacts and opens them with the real key on the
   laptop (`Open-Backup.ps1`, as in 5 B; checksums verified).
2. The owner re-seals the opened files to a **one-time** age key made only for this rehearsal
   (one command; the real key is used only on the laptop).
3. The owner uploads the re-sealed files to a private bucket of the **restore project itself**
   (dashboard upload), so they never sit in this public repository.
4. The owner adds four temporary repository secrets:
   - the restore project's session-pooler URL;
   - its S3 access key;
   - its S3 secret;
   - the one-time age identity.
5. A new manual-only workflow (`backup-restore-rehearsal.yml`, written and reviewed by Claude
   beforehand) fetches the files from that bucket. It opens them with the one-time key, checks
   every SHA-256 and runs the existing, tested scripts:
   - `restore-db.sh` into the empty restore project (it refuses a non-empty target or the
     source);
   - `restore-media.sh`;
   - `check-originals.sh`, the fingerprint comparison and `access-probes.sql`.

   Every step prints counts and pass/fail lines only, never data; plaintext is shredded.
6. The owner then removes the four secrets and the one-time key.

**Why:**
- the runner already has `psql` and the AWS CLI, and the same scripts are proven weekly on
  fabricated data;
- nothing is installed on the laptop;
- the real key never leaves the laptop;
- the runner sees plaintext only briefly, exactly as the nightly backup job already does when
  it dumps.

**Option 2: everything on the laptop.**
- Needs `psql` (PostgreSQL client tools) and the AWS CLI installed (several hundred MB with only
  2.7 GB free, and an installation approval).
- The plaintext never leaves the laptop, but the disk and memory limits make it the riskier
  choice.

## 3. Verification (Claude, read-only on both projects)

| Check | Pass when |
|---|---|
| Row counts | Every table equals the dev project at backup time (works, chapters, revisions, media, profiles, audit, comments, reactions, grants…) |
| Structure and security fingerprint | The same counts per category as the source: tables, columns, constraints, indexes, functions with bodies, policies, grants, RLS flags, triggers, enums, storage policies (`fingerprint.sql`, `compare-fingerprints.sh`; aggregate output only) |
| Access behaviour | `access-probes.sql`: anon sees only listed public rows; drafts and private tables refused; protected-work rule present |
| Originals | Every media file present with its recorded SHA-256 (`check-originals.sh`) |
| Application smoke test (optional) | The owner runs the local app against the restore project for five minutes: the home page, one placeholder work and the admin sign-in with MFA. This uses the restored copy of the owner's own account, so only the owner does it |
| Timing | The time to restore is recorded as the measured recovery time |

## 4. Privacy and clean-up

- **The restored copy holds the same sensitive records as dev:**
  - the owner's account and MFA factor;
  - the works and revisions.

  It is never connected to a deployed site, never shared, and is **deleted the same day**:
  - the project (owner, dashboard);
  - the uploaded re-sealed files (deleted with the project);
  - the temporary secrets;
  - the one-time key;
  - the laptop's opened files (deleted; the encrypted backups are kept).
- Claude reads only counts, fingerprints and pass/fail results, never content, as in every
  read-only check.

## 5. Order and effort

- **When:** after Phase 5 acceptance, at a time chosen by the owner. Recommended **before**
  Phase 7 if the owner wants to start uploading real originals during Phase 7's design work;
  otherwise at the start of Phase 8.
- **Effort:**
  - Claude: write and CI-test the rehearsal workflow on fabricated data first (half a day);
  - owner: about 1–1.5 hours on the day.
- **Outcome:** a drill-log entry in `docs/runbooks/backup-restore.md` section 8, with:
  - the backup run;
  - checksums;
  - counts;
  - fingerprint and probe results;
  - timings;
  - the clean-up confirmation.

  ROADMAP's Option B gate is marked passed only on a complete, clean result.

## 6. Decisions for the owner

1. Approve the rehearsal and the second free project (P1).
2. Option 1 (runner) or Option 2 (laptop).
3. When: before Phase 7 or at the start of Phase 8.
