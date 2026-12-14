# FR-07 and FR-19: migration 16 and hosted functional verification (2026-12-14)

Owner-approved sequence (2026-12-14):
1. PR #12;
2. the OI-43 live check;
3. the pre-migration Backup;
4. migration 16, applied by the owner;
5. read-only verification;
6. the post-migration Backup;
7. PR #13;
8. the hosted functional check.

All steps were done in that order. Times are UTC, on the evening of 2026-12-13 into 2026-12-14
(owner's local date 2026-12-14).

**Owner actions:**
- the Backups;
- the migration;
- every click in the admin dashboard;
- deleting the storage files.

**Claude's checks:** read-only database queries (metadata only, never the text of existing
works) and plain visitor requests. Claude never signed in as the owner.

## 1. Migration 16

| Step | Evidence |
|---|---|
| Security review | `docs/security/migration-16-review.md`, accepted by the owner in principle. F3 (original ids) was checked against OI-22, SR-04 and FR-27 with hosted visitor probes: compliant |
| Checksum | `a7265eb6a0ece023a08159e6bfde1e30514efebec2658213bfa17c0b407dd23e`, confirmed by the owner (`Get-FileHash` printed `True`) and by Claude |
| Pre-migration Backup | run 49138314235, with originals: database `a1a370d7…11d1`; media: 30 files (9 originals, 21 derived) present and matching |
| Compatibility | 16 migrations; nothing changed after the Backup; no figure in any text; no link; no name clash |
| Dry run, then apply | owner. Exactly one migration, on `literary-website-dev` |
| Read-only verification | All 11 function bodies equal the file. `anon` executes only the four allow-listed functions. Link functions refuse visitors (401). Counts unchanged; no audit entry. Types identical. Advisors: nothing new. Visitor probes on originals repeated |
| Post-migration Backup | run 49139787944, with originals: database `1b4cc0ac…6553`; media: 30 files, all matching |

Full detail: `docs/runbooks/apply-migration-16.md`, Readiness table.

## 2. PR #13

- `develop` was merged into the PR branch (docs-only conflict in ROADMAP, resolved).
- Runs on 25eb13d:
  - CI ✅;
  - Database ✅: 938 pgTAP tests, after re-running a runner port fault;
  - Admin auth Chromium and WebKit: 168 passed;
  - Firefox: only finding 7 (`reader-account.spec.ts:87`), after re-running a Microsoft
    package-repository 403 during browser installation.
- Merged by fast-forward of `develop` to 25eb13d (2026-12-13 17:52 UTC).
- Integration runs on `develop` (25eb13d):
  - CI ✅;
  - Database ✅;
  - Backup restore test ✅;
  - Admin auth Chromium and WebKit: 168 passed; Firefox: only finding 7 (C2).

## 3. Hosted functional check (local `npm run dev` on `develop` 25eb13d, dev project)

Test asset:
- `placeholder-fr07-20261214.jpg`: a fabricated JPEG made by Claude with `sharp`;
- 1600 × 1000, 39,933 bytes, SHA-256 prefix `639bc100f995`;
- a grey gradient with a circle and a square, labelled "PLACEHOLDER IMAGE … Fabricated; not
  artwork";
- no literature, no personal artwork.

Test work: `fr07-hosted-check-20261214`, "FR-07 hosted check (placeholder)", Story, English.

| # | Owner action | Verified (read-only or as a visitor) | Result |
|---|---|---|---|
| 1 | Created the work | Public draft, empty, no media | ✅ |
| 2 | Uploaded the image to the work | 1 original (SHA-256 equal to the local file) and 3 WebP copies (480, 960 and 1600 px), all in `media-private`. Before publication, visitors got 404 for the original and every copy | ✅ |
| 3 | Inserted the image with alt text, no caption and no text; published | `published_doc` holds a single figure node (alt text set, not decorative, no caption); `published_media_ids` = the original. **An image-only work published (owner decision 2026-12-14)** | ✅ |
| 3a | — | Public page HTTP 200: `<figure>` with `src`/`srcset` of the 3 copies, alt text and no caption. **Neither the original's id nor any storage path appears in the HTML.** Copies through `/media/<id>`: 200 (`private, no-cache`). Original: 404 (`no-store`); Storage direct: 400; media row: not returned. `work_figure_media`: the 3 copies only | ✅ |
| 4 | Linked the work as a translation of the OI-43 placeholder (Nepali, draft); also unlinked and relinked | `translation_group` set on both. Audit `work.translation_linked`, `translation_unlinked`, `translation_linked`, with ids only. Public page: no translation box and no link while the partner is a draft. Draft partner: 404 | ✅ |
| 5 | Published the OI-43 placeholder | Visible links both ways: "Translated from Nepali:" and "मा पनि:" / "Also in English:". JSON-LD `translationOfWork` and `workTranslation`. `hreflang` alternates only the page's own locales, never the partner (T3) | ✅ |
| 6 | Unpublished the FR-07 work | Page 404; all 3 copies 404 through the media route and 400 directly from Storage; `work_figure_media` empty; the partner page no longer links to it; the link itself is kept (T2) | ✅ **revocation** |
| 7 | Unpublished the OI-43 placeholder; moved the FR-07 work to Trash; deleted it permanently | 12 works, 30 media rows (9 originals). The 4 test media rows deleted (audited `media.deleted` ×4, `work.purged`). Link cleared by the trigger. No other draft or media changed (latest still 2026-12-06). The only new revision is the OI-43 placeholder's publish snapshot | ✅ |
| 8 | Deleted the 4 storage files in the Supabase dashboard | 30 objects for 30 records; no file without a record, no record without a file; no test file left | ✅ **clean-up complete** |

**Not covered by this hosted check:**
- the protected-work positive path for figures, which remains a Phase 5 pre-launch gate,
  hosted-check C7;
- figures in chapters.

Both are verified by pgTAP 140 and E2E on CI's local stack.

**Clean-up:**
- The local test image is deleted (only its hash is kept here).
- The OI-43 placeholder work remains as a draft, as before, as OI-43 evidence.
- The application has no action for deleting stored files (review F2), so the dashboard step is
  needed.

## 4. Incident found during preparation: one damaged installed package file

- `node_modules/sharp/dist/is.cjs` contained unreadable binary data. It was last modified
  2026-12-04 23:32 local, and the cause is unknown; the disk was near full.
- `require("sharp")`, the CommonJS entry the Next.js server uses, failed. The ES module entry
  used by Vitest worked, and CI installs fresh, so no test caught it.
- A scan of all 13,384 `.js`, `.cjs`, `.mjs` and `.json` files under `node_modules` found no
  other damaged file.
- **Repair:** that one file was restored from the published `sharp` 0.35.6 tarball.
  - The tarball's sha512 equals the `package-lock.json` integrity value.
  - The installed `dist` is now byte-identical to the tarball.
  - No version changed and nothing new was installed.
- The damaged copy is kept in the session scratchpad for reference.
- Recommendation: if anything similar appears, check the disk with `chkdsk` and run `npm ci`
  when disk space allows. Neither was done here.

## 5. Status

- FR-07 and FR-19 are implemented and verified:
  - automated: unit tests, pgTAP 140 and 150, E2E in Chromium and WebKit;
  - hosted: this report.
- The reopened Phase 3 and Phase 4 acceptance criteria for them are met. **The owner's official
  acceptance of the functional remediation is pending.**
- Every Phase 8 gate stays open, including Firefox finding 7 and the released-Firefox manual
  check.
- No Phase 7 artistic work begins before the owner accepts.
