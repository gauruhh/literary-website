# Option B rehearsal session (owner-supervised), held 2026-12-13 (planned for 14 December 2026)

Approved by the owner 2026-12-13 and held the same day; passed (run 49093492525, `docs/status/2026-12-13-option-b-acceptance-report.md`). The folder path is an example; the owner used a folder on C:. Background:
- plan: `docs/plans/option-b-restore-rehearsal.md` (section 9 has the full commands);
- review: `docs/security/option-b-review.md`;
- workflow: `.github/workflows/backup-restore-rehearsal.yml`.

**About 1 hour, in one sitting. Use only PowerShell and the browser. Never paste a password,
key or secret into the chat.** Claude never sees the passphrase, the real key or any password.

## 0. Before starting
- Don't sign in to the development app until step 8 is finished. A sign-in changes the source
  and fails the comparison; nothing breaks, but the run must be repeated.
- In the Supabase dashboard, check every organisation where you are an owner or admin. Exactly
  **one active project** may be running (`literary-website-dev`), because the Free plan allows
  2 across all of them. Paused projects don't count.
- Have your real age key file and its passphrase at hand, on this computer only.

## Steps

| # | Who | Step | Check before going on |
|---|---|---|---|
| 1 | Claude | Run **Backup** with originals and verify it | Claude gives you the run id and two SHA-256 values |
| 2 | You | Dashboard → New project `literary-website-restore`, same organisation and region, **Free**. Database password: letters and digits only, 20+ characters | **No charge shown.** If any price appears, stop |
| 3 | You | In the new project: **(a)** Authentication → turn off *Allow new users to sign up*; **(b)** Storage → new **private** bucket `rehearsal-inbox`; **(c)** Storage → Settings → S3 Connection → note endpoint and region, create one access key | Bucket shows as private |
| 4 | You | Download and check the artifacts (plan 9, A3), into `D:\rehearsal` (outside the project and synced folders) | Both hashes equal step 1's |
| 5 | You | One-time key and re-seal (plan 9, A4). age asks your passphrase once per file | Two lines "Re-sealed … sha256 …"; no other files appear |
| 6 | You | Upload both files from `D:\rehearsal\resealed` into `rehearsal-inbox` | Two files in the bucket |
| 7 | You | GitHub → Settings → Environments → **New environment** `restore-rehearsal`: **Required reviewers** = yourself; leave *Prevent self-review* **off**; turn **off** *Allow administrators to bypass configured protection rules*; **Deployment branches** = Selected branches → `develop`. Then the 6 secrets (plan 9, A6) | Tell Claude "environment ready" |
| 8 | Claude | Verify read-only through the API, before any run: the environment requires your approval, admins cannot bypass, only `develop` may deploy, the 6 secret **names** exist (values are never readable) | Claude confirms |
| 9 | You | Start the run (plan 9, A7), then **Review deployments → Approve** in the Actions tab | The approval screen names `develop` and the commit |
| 10 | Claude | Watch the run; read only the aggregate log; scan it for credentials, project references and key material; record the drill-log entry with the recovery time | Claude reports passed or failed |
| 11 | You | **Clean-up, whatever happened** (plan 9, B): delete the environment, delete `D:\rehearsal`, delete the project | `Test-Path D:\rehearsal` prints `False`; the project is gone |
| 12 | Claude | Confirm that no environment remains (API) and record the clean-up | Option B gate passed only if 10 passed and 12 is confirmed |

## If something goes wrong
- **A run fails or is interrupted:** do step 11 anyway. Nothing is ever repaired in place. The
  workflow has already shredded its work area and emptied the inbox, if it reached that point.
  Claude investigates from aggregate output only. A repeat starts again from step 1 with a new
  project.
- **A secret was typed into the wrong place, such as the chat or a file in the project:** stop
  and tell Claude which kind of secret it was, not its value. The project and keys are deleted
  in step 11 in any case; the real key is never involved.
- **Any charge appears, or any screen differs from these steps:** stop and ask.
