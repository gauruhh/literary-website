# Option B restoration rehearsal: security review of the GitHub-runner method

Status: **final, 2026-12-13.** Fabricated proof in section 4. The hosted rehearsal passed (run 49093492525, `docs/runbooks/backup-restore.md` section 8). Risk R1 did not occur: the schema and roles dumps were identical on the hosted target. Scope: branch
`option-b-rehearsal` (draft PR #11):
- `.github/workflows/backup-restore-rehearsal.yml`;
- `scripts/backup/rehearse-restore.sh`, `check-rehearsal-target.sh` and `Reseal-Backup.ps1`;
- the guard change.

Plan: `docs/plans/option-b-restore-rehearsal.md` (approved in principle 2026-12-13).
**Nothing hosted has been created or run.** The `hosted` job cannot start until the owner
creates the protected environment described below, and that waits for the owner's separate
approval of the final instructions.

## 1. Method in one paragraph

1. The owner downloads the two artifacts of a fresh Backup (database, and media with
   originals).
2. On the laptop, `Reseal-Backup.ps1` streams each from the owner's **real key** to a
   **one-time key**. Two age processes are joined in memory, so no plaintext is written to
   disk.
3. The owner uploads the two re-sealed files to a private `rehearsal-inbox` bucket in a new,
   empty project, `literary-website-restore`.
4. The owner starts the `hosted` job, which runs on an ephemeral GitHub runner:
   - checks the target;
   - reads the development project's fingerprints read-only;
   - fetches the files and deletes the inbox;
   - opens the files with the one-time key, verifying every checksum;
   - restores the database and compares it with the source;
   - probes access control;
   - restores every media file and reads each one back against its SHA-256;
   - shreds its work area.
5. The owner deletes the environment, the one-time key and the restore project the same day.

## 2. The eight review points

### 2.1 Temporary secret and credential isolation

- **Environment-scoped credentials.** The restore project's credentials and the one-time
  identity live only in a GitHub **environment**, `restore-rehearsal`. They are not repository
  secrets. It holds 6 secrets:
  - `REHEARSAL_DB_URL`;
  - `REHEARSAL_S3_ENDPOINT`, `_S3_REGION`, `_S3_ACCESS_KEY_ID`, `_S3_SECRET_ACCESS_KEY`;
  - `REHEARSAL_AGE_IDENTITY`.

  Only a job that names the environment can read them. Configured as instructed, the
  environment also:
  - **requires the owner's approval for each run**;
  - is limited to the `develop` branch.

  Environments with these protection rules are available to public repositories at no cost.
  By default, **administrators can bypass** protection rules. The session runbook therefore
  has the owner turn off *Allow administrators to bypass*, and leave *Prevent self-review* off,
  because the owner is the only reviewer. Claude verifies all three settings through the API
  before the run (`docs/runbooks/option-b-rehearsal-session.md`, step 8).
- **Pull requests.** Pull requests never receive them:
  - forks get no secrets;
  - the `pull_request` trigger runs only the `fabricated` job, which uses no secret;
  - `pull_request_target` is not used.
- **Scope of each credential.** Every rehearsal credential opens only the throwaway project,
  or the re-sealed copy in the case of the one-time key. All are deleted the same day, with the
  project.
- **The one existing secret used.** `SUPABASE_DB_URL` (development) is the same repository
  secret the nightly Backup already uses. Here it is used only:
  - inside `READ ONLY` transactions, to take fingerprints;
  - as the source that `restore-db.sh` and `check-rehearsal-target.sh` refuse as a target.

  Residual R2 (section 3).
- **Masking.** `check-db-url.sh` masks the password, user, project reference and host of
  **both** database URLs before any tool sees them, and `check-rehearsal-target.sh` masks the
  S3 reference. GitHub also masks every secret value.
- **The one-time identity.**
  - It is written to a `0600` file in the private work area, outside the checkout.
  - It is removed from the shell environment before any tool runs.
  - It is shredded at the end, also on failure or cancellation.

### 2.2 Restricted workflow execution and trusted code

- **When the hosted job runs.** Only on `workflow_dispatch`, and its first step refuses unless
  all three hold:
  - the ref is `develop`;
  - the actor is the repository owner;
  - the confirmation `rehearse-restore-into-empty-project` was typed.

  The environment's approval gate then shows the owner the exact run before any secret is
  released.
- **Who can change the code.** The repository has one collaborator, the owner. `develop` is not
  branch-protected, so trust rests on that single-writer model. The code that runs is the
  reviewed commit on `develop`, which the approval screen names.
- **Third-party code.**
  - GitHub's own `actions/checkout` and `actions/setup-node`, pinned by major tag (`@v7`) as in
    every workflow here (residual R3);
  - age 1.4.0, pinned and checksum-verified by `install-age.sh`;
  - the Supabase CLI, pinned to `supabase@3.5.0`;
  - `psql` and the AWS CLI from the runner image.

  No other third-party action.
- **Untrusted input.** The confirmation, ref and actor pass to the script as environment data,
  never pasted into it, so a crafted input cannot inject commands.

### 2.3 No plaintext in logs, artifacts or caches

- **Logs.** The log carries counts, pass/fail lines, timings and the re-sealed files' SHA-256
  only. The comparison scripts print aggregate results and never names, hashes of rows or
  data. The restore and dump tools' own output goes to `/dev/null` where it could echo
  content.
- **Error messages.** Every `psql` in the rehearsal, including those inside `restore-db.sh`
  and `fetch-originals.sh`, reports errors by **SQLSTATE code only** (`psqlrc-quiet`).
  PostgreSQL's DETAIL and COPY CONTEXT lines, and some primary messages, quote row values, so a
  failed restore must not print them into the public log. This came from the final review on
  2026-12-13; a CI test shows the quiet mode hides a marker value that default `psql` prints.
- **Artifacts and caches.** There is no upload step and no cache:
  - `setup-node` has no dependency cache;
  - the guard workflow fails any restore workflow containing `upload-artifact` or
    `actions/cache`;
  - a final step checks through the API that the run uploaded **0 artifacts**, also on failure.
- **Plaintext on the runner.** It sits only in the work area outside the checkout
  (`umask 077`), and every file there is shredded in an `always()` step. The runner itself is
  an ephemeral virtual machine, destroyed after the job.
- **On the laptop.** `Reseal-Backup.ps1` writes no plaintext file. Its output is refused inside
  the project folder, so nothing can be committed by mistake. The fabricated proof checks that
  only the two ciphertexts were written.

### 2.4 Restore-target verification

Before anything connects, `check-rehearsal-target.sh` requires:
- the target is a Supabase session-pooler URL of the expected form;
- its S3 endpoint belongs to the **same project**;
- that project is neither the source nor a listed protected project (development now,
  production when it exists).

Before anything is written, `rehearse-restore.sh` requires a **new, empty project**: no tables
in `public` or `private`, no auth users, no bucket or file other than the inbox.
`restore-db.sh` independently refuses a target with tables, or the source. The fabricated proof
tests these refusals:
- 7 wrong targets, none of whose values are printed;
- a second run on the restored target, refused before anything changed.

### 2.5 Safe clean-up after success or failure

- **During the run:**
  - the inbox is emptied and deleted as soon as the files are fetched, so re-sealed copies do
    not linger;
  - the work area is shredded and no artifact is kept, whatever the outcome.
- **After the run, the same day, whatever the outcome** (owner checklist in the final
  instructions):
  1. delete the `restore-rehearsal` environment, which deletes its 6 secrets;
  2. delete the one-time key file;
  3. delete the `literary-website-restore` project, with its restored data, users and files.
- **Verification.** Claude then confirms through the GitHub API that the environment is gone.
  The owner confirms that the project is gone from the dashboard.
- **If a run fails midway:** the same clean-up applies, and a repeat starts from a fresh
  project. A failed restore is never repaired in place.

### 2.6 Backup scope (database, authentication, Storage)

- **Restored and compared.** Every table in `public` and `private`. In `auth`: `users`,
  `identities` and `mfa_factors`, so the owner can sign in with MFA on the restored copy. In
  `storage`: `buckets`, `objects` and the storage policies. Also roles, schema, RLS, policies,
  grants, functions, triggers and default privileges, and every media original and derived
  file, with its recorded MIME type.
- **Excluded by design.** Analytics salts and visitor identifiers (amendment A4); the rehearsal
  checks that none come back.
- **Not in any backup: project configuration.** It is recreated by hand in a real recovery,
  using the runbook's list:
  - Auth settings, including providers, SMTP, redirect URLs, MFA and sign-up settings;
  - API keys, the JWT secret and Storage S3 keys;
  - Vault, which is empty, and the Backup checks it stays so;
  - hosting environment values.

  Sessions and refresh tokens from the backup are useless on the restore project, because its
  JWT secret differs.

### 2.7 Protection of the permanent keys

- **The real age key and passphrase** never leave the laptop. age asks for the passphrase at
  its own prompt. The script refuses a secret key pasted as the recipient (tested).
- **The existing encrypted Backups** stay sealed to the real key and are not changed.
- **The development database password** is used only as it already is nightly, and is never
  copied into the environment.
- **The restore project's credentials** are throwaway.

### 2.8 Free-tier capacity and costs

| Resource | Use | Limit |
|---|---|---|
| Supabase projects | Development + `literary-website-restore` for one day | Free plan: **2 active free projects in total across every organisation where the owner is an owner or admin** (paused projects don't count). The owner checks beforehand that only the development project is active. The dashboard shows any charge before creating; **stop if it shows one** |
| Database and Storage on the restore project | About 1 MB database and under 1 MB of files today | 500 MB database, 1 GB Storage |
| GitHub Actions | Public repository: minutes free. The hosted run takes about 10 min, and the fabricated proof runs on changes to the backup scripts | No artifacts, so the 400 MB backup headroom (225 MB used) is unaffected |
| GitHub environment | Free for public repositories | – |
| Software on the laptop | None new; age is already there | – |

## 3. Residual risks

- **R1: hosted platform differences.** The fabricated proof restores between two local stacks.
  The first restore into a hosted project may show platform differences, such as a newer
  `auth` or `storage` schema or extra platform roles, in the roles or schema dump comparison.
  Any difference fails the run. It is investigated with aggregate output only, never passed by
  assumption.
- **R2: the development URL in the rehearsal job.** Exposure is the same as the nightly Backup,
  and use is read-only by construction (`READ ONLY` transactions). A dedicated read-only
  database role would narrow it. That is recorded for Phase 8, and is not a blocker.
- **R3: actions pinned by major tag, not commit SHA.** This is consistent with every workflow
  here, and Dependabot tracks them. Pinning by SHA is a Phase 8 hardening option.
- **R4: the source must not change between the Backup and the run.** The comparison is against
  the source's fingerprints at run time. Signing in to the development app in between changes
  `auth.users` and fails the data comparison. That is a false alarm, not a leak: repeat after a
  fresh Backup.
- **R5: the re-sealed files wait in the inbox** of the throwaway project between upload and the
  run, protected by its private bucket and by the one-time key. The run deletes them; so does
  deleting the project.

## 4. Fabricated proof (CI)

Backup restore rehearsal **49076238058** and, after the two corrections below, **49077740568**
(`fabricated` job, local stacks only, no secrets): **every step passed.**

| Stage | Result |
|---|---|
| Source | Placeholder works, a fake administrator and 3 placeholder originals; analytics aggregate plus a salt; 1,347 catalog items, 30 tables fingerprinted read-only |
| Backup | The nightly Backup's own `dump-db.sh`, `fetch-originals.sh` and `seal.sh`, sealed to a stand-in for the permanent key |
| Laptop step | `Reseal-Backup.ps1` in PowerShell: 2 files re-sealed to a one-time key, **no plaintext file written**; a secret key given as recipient, an output inside the project and a wrong identity each refused, leaving no file |
| Target | A fresh, empty stack with a private inbox. Target check passed; "new and empty" passed |
| Inbox | Both files fetched (pair from one Backup run, age headers checked, SHA-256 printed); inbox emptied and deleted |
| Open | Both opened with the one-time key; every checksum matched |
| Database | Restored. Data: 30 tables identical. Structure and security: 12 categories identical (constraints 160, functions 173, function privileges 692, policies 51, RLS 28, table privileges 112, triggers 39…). Schema dump and roles dump identical. No analytics salt or identifier restored |
| Access control | All three probes passed (visitors, signed-in readers, administrator with MFA) |
| Media | 3 files restored with their recorded type, read back from the restored project byte-identical |
| Negative checks | The right project accepted; **8 wrong targets refused** without printing any value (another project's storage, a listed protected project, the development project, the source, a non-pooler URL, a hosted URL as a local target, an unknown kind, no endpoint); a second run on the restored target refused, with nothing changed |
| Credentials and clean-up | Credential-hiding test passed; work areas shredded; **0 artifacts** |
| Timing (fabricated, tiny) | 7–11 s from inbox to verified copy; the hosted figure is measured in the real run |

**Log review:** no age key, no placeholder text, no fabricated email, password or project
reference appears in any output line; they occur only in the workflow's own script text, which
the log echoes. The development project's reference: 0 occurrences.

Corrections on the way, both test-harness or log hygiene:
- the target step needed the local stack's (default, non-secret) S3 keys in the same step;
- after the final review, rehearsal errors are reported by SQLSTATE only (run 49080761609: the
  quiet-mode test passed, and every other step passed again);
- the protected-project list moved from a workflow variable, which the log prints in every
  step's environment, to `scripts/backup/protected-projects.txt`, which is not printed. Every
  refusal's output is now checked for leaked values, not only the last one.
