# Runbook: apply migration 16, figures and translation links (owner only)

> Claude never applies migrations: the Supabase MCP is read-only by design (CLAUDE.md rule 7).
> Apply only **after** you have explicitly authorised it. The security review is
> `docs/security/migration-16-review.md`; the scope, risks and rollback are in
> `docs/plans/migration-16-scope.md`.

## What it does

| File | SHA-256 (as reviewed) |
|---|---|
| `20261213180000_figures_translations.sql` | `a7265eb6a0ece023a08159e6bfde1e30514efebec2658213bfa17c0b407dd23e` |

It runs as one transaction, so if anything fails nothing changes.

**FR-07, figures:**
- adds the column `published_media_ids` to works and chapters (empty on every existing row);
- publishing checks every image in the text (an image of the work or a shared image; alt text,
  or decorative with none) and records which images it uses;
- those images' copies become visible exactly while the work or chapter is readable; originals
  never;
- `work_figure_media` gives the reading page the copies a visitor may load.

**FR-19, translation links:**
- two administrator-only functions, with MFA and audited, link and unlink works (rules T1, T2);
- deleting a work permanently clears its links.

**No existing text, revision, account, media file or setting changes.**

**Effect on the site:**
- The current application keeps working unchanged after this migration. Documents without
  images pass the new check.
- Images and translation links appear only after PR #13 is merged, and that happens **after**
  this migration (review F8).

**Hosted pre-checks (Claude, read-only, 2026-12-13):**
- 16 migrations, last `20261213120000`;
- works 11, chapters 4, media 30;
- no work is linked; no draft or published text contains an image node;
- none of the new names exist.

These are repeated just before you apply.

## Readiness

| Check | Result |
|---|---|
| Final file passes in CI | Database 49104508910 ✅ (926 pgTAP tests, lint, types); PR #13 (commit 9d82a45 plus the E2E fix): Database 49108279680 ✅, CI 49108279676 ✅, Admin auth 49108279702 Chromium + WebKit **168 passed, 3 skipped (the known Chromium-only measurements), 0 failed**, including all seven FR-07/FR-19 journeys; Firefox: the known finding-7 crash only (`reader-account.spec.ts:87`; 18 passed, 8 did not run) |
| Image-only change (owner, 2026-12-14) | The file changed (new SHA-256 above): image-only works and chapters are publishable. Re-verified on the final file (commit e4c679f): Database 49134852224 ✅ (938 pgTAP tests, lint, generated types unchanged); Admin auth on 41e00a8 (same migration file): Chromium and WebKit 168 passed, Firefox only the known finding 7; CI 49132731955 ✅ |
| Pre-migration Backup | ✅ run 49138314235 (2026-12-13 17:06 UTC, manual, with originals): database 4 files `a1a370d7…11d1`; media 30 checked (9 originals, 21 derived), all matching, `fa732d86…a031` |
| Preconditions reconfirmed | ✅ read-only after the Backup: 16 migrations, last `20261213120000`; works 12 (11 plus the OI-43 placeholder), chapters 4, media 30 (9 originals), revisions 62, audit 103; no change after the Backup started; no text contains a figure; no work linked; no new name exists; the branch file's SHA-256 matches |
| Applied | ✅ by the owner 2026-12-13 ~17:15 UTC (2026-12-14 local): dry run listed exactly this file on `literary-website-dev`; push succeeded |
| Post-migration verification (Claude, read-only) | ✅ 17 migrations, last `20261213180000`; all 11 function bodies equal the file (MD5 of each body); untouched helpers unchanged; `anon` executes only `catalogue_works`, `record_visit`, `work_served_media`, `work_figure_media`; visitors refused on both link functions (401, 42501); new columns empty, no link, trigger present; RLS on every table, 51 policies; counts and last changes unchanged, no audit entry; generated types identical to the committed file (159 columns, 58 functions, 11 enums); advisors: only the known notes. Visitor probes repeated: no original row, `private_path` and `original_id` refused, original download, public and signed URL HTTP 400, listing empty |
| Post-migration Backup | ✅ run 49139787944 (17:20 UTC, with originals): database 4 files `1b4cc0ac…6553`; media 30 checked (9 originals, 21 derived), all matching, `58549da4…735d` |
| PR #13 and hosted functional check | ✅ merged 2026-12-13 17:52 UTC (fast-forward to 25eb13d); hosted check passed and cleaned up: `docs/status/2026-12-14-fr07-fr19-hosted-verification.md` |

## 0. Before you start (all must hold)

1. You have explicitly authorised the application.
2. **Backup is green** (manual, with originals), run after the last change on the dev project.
3. Your working copy is clean, on the branch `fr-07-fr-19`, and the hash matches. First stop
   the local dev server if it is running (Ctrl+C in its window). Then, in PowerShell, from the
   project folder:
   ```powershell
   git switch fr-07-fr-19
   git pull
   git status
   (Get-FileHash -Algorithm SHA256 supabase\migrations\20261213180000_figures_translations.sql).Hash.ToLower() -eq 'a7265eb6a0ece023a08159e6bfde1e30514efebec2658213bfa17c0b407dd23e'
   ```
   `git status` must say `nothing to commit, working tree clean`, and the last line must print
   `True`. If it prints `False`, stop and tell Claude.

## 1. Dry run, then apply

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk --dry-run
```

Check the output:
- the `Target:` line names **literary-website-dev (neguwjvndpyeayuxvgtk)**;
- **exactly one** migration is listed: `20261213180000_figures_translations.sql`.

If anything else is listed, stop and send Claude the output. Otherwise:

```powershell
npx supabase@3.5.0 db push --remote=neguwjvndpyeayuxvgtk
```

Answer `y` at the prompt. If the password is asked for, type it only at the prompt.

> Never run `supabase test db`, `supabase db reset` or `supabase config push` against a hosted
> project.

## 2. If it fails

Don't retry, edit anything or run SQL by hand. A failure changes nothing (one transaction).
Send Claude the error output, which contains no password.

## 3. After applying

1. Tell Claude "applied". Claude verifies read-only:
   - the migration is listed;
   - the function bodies equal the reviewed file;
   - `anon` can execute only `catalogue_works`, `record_visit`, `work_served_media` and
     `work_figure_media` in `public`;
   - the link functions refuse a visitor;
   - the new columns are empty, and no work is linked;
   - counts and last changes are unchanged, and no audit entry was written;
   - the types match;
   - the advisors show nothing unexpected.
2. Run **Backup** again (post-migration).
3. Merging PR #13 follows: the owner approved the order on 2026-12-14. Pre-migration Backup,
   apply, read-only verification, post-migration Backup, then PR #13, then hosted functional
   verification. The owner approved uploading one fabricated placeholder image to the dev
   project for that verification on 2026-12-14. It is documented and cleaned up afterwards.

## 4. Undoing it

In this order (review section 7):
1. **Revert the application.** The earlier application works with migration 16.
2. **A corrective migration (16a)**, reviewed and tested like this one. It restores the previous
   function bodies and removes the new objects; either half can go alone.
3. **Restore the pre-migration Backup** only if data was damaged and a corrective migration
   cannot repair it.
