# GitHub Actions storage: clean-up and lasting fix (2026-12-27)

Authority: the owner's instruction of 2026-12-27.

## Clean-up

| | Before | After |
|---|---|---|
| All artifacts | 295.0 MB (149 files) | 74.5 MB (95 files) |
| Backups (database and originals) | 29.2 MB (56 files) | 29.2 MB (56 files), identical |
| Test artifacts | 265.8 MB (93 files) | 45.3 MB (39 files) |

54 test artifacts (220.5 MB) of builds before 783de9b were deleted, one by one. No workflow run was deleted.

| Kind | Deleted | MB | Reason |
|---|---|---|---|
| Firefox reports | 10 | 128.7 | Older builds, the same open findings; the newest full report stays |
| Admin auth reports | 6 | 30.3 | Faults of older builds, corrected since |
| Design picture batches | 6 | 37.1 | Superseded designs |
| Public site reports | 2 | 9.4 | Test faults of P7-5, corrected since |
| Placeholder pictures | 15 | 13.9 | Superseded pictures of made-up pages |
| Firefox diagnostics (small) | 1 | 1.1 | Superseded by the same bundle of 783de9b |
| Coverage figures | 14 | 0.1 | Superseded |

**Copies:** every deleted file was first downloaded to the owner's laptop, outside the repository
(folder "Storage cleanup 2026-12-27" of the design evidence). All 54 match GitHub's SHA-256 and size, every archive opens and
all of the files inside were read. `MANIFEST.tsv` lists each artifact with its number, run, commit and checksum.

**Left on GitHub:** every Backup, everything from the latest run (783de9b), the newest full Firefox report (4aa8eb2,
findings 7, 12 and 13), all design findings and the generated types.

## Lasting fix

See `docs/runbooks/backup-restore.md`, section 3. In short: a failed suite uploads one small bundle (3 days), a passing one
next to nothing (1 day), full reports and pictures only on request. Backup retention, the 300 MB and 400 MB limits and
every test are unchanged.

**A 200 MB budget for test artifacts: recommended and made.** Backups need about 65 MB at most today (30 nightly
copies and up to three weekly copies of the originals, 19 MB each). With the budget they always have at least 200 MB, so
the originals can grow to about 60 MB a copy before the guard refuses.

## What a push uses

| | MB |
|---|---|
| Before | 22 to 41 |
| Now, only the known Firefox failures | about 1 to 2 |
| Now, at most (every suite fails) | 14 |

**Measured on the first push with the new settings (0836058):** five uploads, 1.6 MB in total: the Firefox failures
1.14 MB and the public tests' failure 0.40 MB (kept 3 days), the design findings, the coverage summary and the database
types under 0.01 MB each (kept 1 day). All artifacts together were 76.0 MB afterwards: 29.2 MB of Backups and 46.9 MB
of test artifacts. The Chromium and WebKit job uploaded nothing because GitHub stopped it at its time limit; a job
stopped that way leaves only its log.

## What can still cause a delay

- **The originals themselves.** Each new picture or PDF is in up to three weekly copies. Above about 60 MB a copy, free
  storage outside GitHub has to be considered (runbook, section 3).
- A full picture set (110 to 170 MB) asked for by hand takes most of the test budget for a day.
- A push needs a Backup less than 24 hours old. A manual Backup solves that.
- GitHub's own figures for used storage can lag behind a deletion; the checks read the list of files, not that figure.
