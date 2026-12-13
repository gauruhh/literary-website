# Option B acceptance report: hosted restoration rehearsal (2026-12-13)

**Result: passed.** A real encrypted Backup, opened with the owner's real key, was restored into a
separate, new hosted project and verified against the development project. Every check passed,
and every temporary resource was deleted the same day. Accepted by the owner on 2026-12-13,
after this final verification.

Evidence:
- drill log: `docs/runbooks/backup-restore.md` section 8;
- security review: `docs/security/option-b-review.md`;
- plan and commands: `docs/plans/option-b-restore-rehearsal.md`;
- session runbook: `docs/runbooks/option-b-rehearsal-session.md`.

## 1. What ran

| Step | Evidence |
|---|---|
| Fresh Backup, with originals | Run 49085450535: database `868f308a…3e02`, media `8f78db9a…291e`; 30 media files (9 originals) matching; log clean |
| Restore project | `literary-website-restore`, `ap-northeast-1`, Free, **no charge**. Sign-ups off, private inbox, one S3 key; not connected to GitHub |
| Owner's laptop | Artifacts downloaded, both hashes `True`. Re-sealed from the real key to a one-time key with `Reseal-Backup.ps1`, writing no plaintext. Re-sealed hashes `81a9c43b…4fcf` and `3c892b81…7845`, sizes identical |
| Protected environment | `restore-rehearsal`, checked through the API before the run: the owner is the required reviewer, administrators cannot bypass, deployments only from `develop`, 6 secret names present, no `REHEARSAL_*` repository secret |
| Hosted run | Run **49093492525**, `develop` at 0f40d2b, started on the owner's word and approved by the owner in the deployment gate |

## 2. Verification results

| Area | Result |
|---|---|
| Target | Accepted as a hosted project whose database and storage are the same project, neither development nor the source; confirmed new and empty |
| Integrity of the transfer | The runner fetched exactly the owner's re-sealed hashes; the inbox was then emptied and deleted; every file's checksum matched when opened |
| **Database integrity** | **30 of 30 tables identical** to the development project, including `auth.users`, `auth.identities`, `auth.mfa_factors`, `storage.buckets` and `storage.objects` (row counts and content hashes) |
| **Restored security and permissions** | **12 categories identical:** constraints 160, default privileges 3, functions 173, function privileges 692, indexes 69, role memberships 11, policies 51, RLS settings 28, roles 4, schema privileges 8, table privileges 112, triggers 39. Schema dump and roles dump byte-identical |
| Access behaviour | 3 probes passed: visitors see only published works and cannot read or publish drafts; signed-in readers see no drafts, revisions or audit log; drafts need the administrator role with MFA |
| Analytics privacy | No salt or visitor identifier restored (they are never backed up) |
| **Media integrity** | **30 of 30 files** (9 originals, 21 derived) restored with their recorded types, and each read back from the restored project **byte-identical** to the backup |
| Source untouched | Fingerprinted read-only before and after: 30 tables identical. MCP read-only counts after the clean-up: 16 migrations; works 11, chapters 4, collections 3, media 30, Storage objects 30, profiles 1, audit 102; last changes 2026-12-06 for data and 2026-12-10 for the account, all as before |
| Log | 344 lines scanned for connection strings, hosts, project references, Storage endpoints, age keys, Supabase keys, JWTs, passwords, emails, content and database errors: **none**. Secrets appear only as `***`. **0 artifacts** |

## 3. Recovery time

| Phase | Time |
|---|---|
| Runner: fetch from the inbox and open | 8 s |
| Runner: database restore into the hosted project | 172 s |
| Runner: comparisons, probes, media restore and read-back | 129 s |
| **Runner total (inbox to verified copy)** | **5 min 9 s** |
| Owner steps (project, download, re-seal, upload, environment) | about 1 hour in this guided session, including two instruction corrections |

## 4. Clean-up (same day)

| Resource | Removed by | Verified |
|---|---|---|
| Environment `restore-rehearsal` and its 6 secrets | Claude (API) | API: 0 environments; its secrets endpoint returns Not Found; repository secrets unchanged (the 6 Backup secrets) |
| Runner work area | Workflow | "work area removed"; ephemeral runner |
| Inbox bucket and re-sealed copies in the project | Workflow, then project deletion | "inbox emptied and removed" |
| `C:\rehearsal`, holding the one-time key, the re-sealed copies and the downloads | Owner | `Test-Path` `False` (owner) |
| Project `literary-website-restore`, with its restored users, files and S3 key | Owner | Owner-confirmed. Claude's read-only access covers only the development project, so it cannot see other projects |
| Saved temporary credentials | Owner | Owner-confirmed |

## 5. Issues found on the way (all resolved)

- **Final review, before the run:** `psql` error messages could have quoted row values in the
  public log if a restore failed. Rehearsal errors are now reported by SQLSTATE code only, and
  a CI test covers it.
- **Final review, before the run:** GitHub lets administrators bypass environment rules by
  default. The bypass was switched off and verified.
- **During the session:**
  - `gh` stores each artifact in a folder whose name ends in `.age`, so the listings need
    `-File`;
  - PowerShell variable names ignore case, so `$R` and `$r` were the same variable;
  - the execution policy blocked the script. It now runs in a child PowerShell with a
    per-process policy, leaving no setting changed.

  The runbook was corrected for all three.

## 6. Limitations and future recovery considerations

These are recorded in `docs/runbooks/backup-restore.md` section 9:
- **No source in a real disaster.** The rehearsal compared the copy with the live source. A
  source-less variant, which checks the backup's own manifests, probes and media, is to be
  prepared and proven in Phase 8.
- **Project configuration is outside the backups.** Auth settings, SMTP, redirect URLs, keys,
  Storage S3 keys and hosting environment values need a written recreation list (Phase 8).
- **RPO:**
  - database up to a day;
  - media originals up to a week, so run Backup with originals on the day valuable originals
    are uploaded;
  - retention 30 and 15 days, extended by the owner's monthly local copies.
- **RTO** was measured on today's small library; measure it again as content grows.
- **Single key holder.** Only the owner's key and passphrase open the backups; check the two
  offline copies yearly.
- **Repeat the rehearsal:**
  - before launch, if the backups change materially;
  - then yearly;
  - after any change to the backup format, the key or the hosting platform.

## 7. Gates

- **Passed:** Option B, the pre-launch and pre-original gate. Valuable originals may now be
  stored, with Backup with originals run the same day.
- **Still open, not passed:**
  - Firefox finding 7;
  - the hosted Phase 5 checks (C1, C7 positive path, OI-40);
  - production email and the Turnstile decision;
  - the Nepali wording review and screen-reader listening;
  - the production logging condition;
  - OI-42;
  - the hosting access-log review;
  - the trusted analytics address header and the analytics settings;
  - reliable analytics expiry on production;
  - search-query privacy at the hosting layer;
  - content-fidelity sign-off;
  - explicit deployment approval.
