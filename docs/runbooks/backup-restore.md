# Runbook: backup and recovery

## What is protected, and how
| Asset | Primary protection | Backup | RPO | RTO target |
|---|---|---|---|---|
| Database (works, drafts, comments, roles, audit) | Supabase managed Postgres | Nightly encrypted logical dump (`.github/workflows/backup.yml`), kept 30 days as a workflow artifact | ≤ 24 h | ≤ 4 h |
| Migrations, tests, app code | Git (GitHub, private) | Every clone | 0 | minutes |
| Original media (`media-private` bucket) | Supabase Storage | Owner keeps the original files (source of truth). Automated export: Phase 7 | owner copy | ≤ 1 day |
| Derived media (`media-public`, variants) | Regenerated from originals | Not backed up | n/a | rebuild |

The free plan offers no downloadable backups or point-in-time recovery, so the nightly dump is
the database safety net. Because the content is irreplaceable literary work, the author should
also keep their own copies of manuscripts and originals.

## One-time setup (owner)
1. Install `age` (https://age-encryption.org, BSD-3-Clause) and create a key pair **offline**:
   ```powershell
   age-keygen -o backup-key.txt   # keep this file OFF the computer used daily (e.g. USB + paper)
   ```
   The line beginning `# public key: age1…` is the **recipient**.
2. GitHub → repository → Settings → Secrets and variables → Actions → *New repository secret*:
   - `BACKUP_AGE_RECIPIENT` = the `age1…` public key
   - `SUPABASE_DB_URL` = Dashboard → Connect → **Session pooler** connection string, with the
     database password. Use the dev project now and the production project at launch.
3. Actions → **Database backup** → *Run workflow*, and check that an artifact
   `db-backup-<timestamp>.tar.gz.age` appears.

Until both secrets exist the workflow just prints a notice and succeeds.

## Restore drill (before launch, then quarterly)
Restore into a **scratch** project (or the CI-style local stack), never over production first.
```powershell
# 1. Download the artifact from the workflow run, then decrypt:
age -d -i backup-key.txt db-backup-<stamp>.tar.gz.age | tar -xzf - -C restore
cd restore; sha256sum -c SHA256SUMS
# 2. Load into the scratch database (Supabase's documented order):
psql --single-transaction --variable ON_ERROR_STOP=1 `
  --file roles.sql --file schema.sql `
  --command 'SET session_replication_role = replica' `
  --file data.sql --dbname "<scratch session-pooler URL>"
```
3. Check row counts of `works`, `work_drafts`, `comments`, `user_roles` against production and
   open a few works in the app pointed at the scratch project.
4. Record the date, duration and any problems in the table below.

## Recovery scenarios
| Situation | Action |
|---|---|
| A work or draft edited by mistake | `work_revisions` holds every publish (and autosaves from Phase 3): restore from there |
| A work deleted | Soft delete: clear `deleted_at`. Purged: restore the row from the latest dump |
| Bad migration on dev | Forward-fix migration, or recreate dev and `db push` (no real data yet) |
| Project lost or corrupted | New project → `db push` migrations → restore data from the latest dump → re-upload originals |
| Leaked database password | Reset it in the dashboard, update `SUPABASE_DB_URL`, review `audit_log` |

## Drill log
| Date | Backup used | Duration | Result / notes |
|---|---|---|---|
| — | — | — | Not yet run (due before launch, Phase 7) |
