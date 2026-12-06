# M5 consolidated owner acceptance (one session)

One sitting for everything new since the importer acceptance of 2026-12-05. The previously
accepted Dui Dhukur visual checks are **not** repeated.

**Already verified automatically (not repeated here):** reader, structure, image and PDF pages,
history, export, publication-aware media access and accessibility (Admin auth 47655494852,
92/92); backup and restore of fabricated originals and derived files (Backup restore test
47656389548: encryption with a throwaway post-quantum key, tampering and wrong key rejected,
decryption, SHA-256 of every file, restore with recorded content types, restored files
byte-identical, 18 tables and schema identical).

**Who does what:** you do only what needs your eyes, your signed-in admin session or your
backup key. Claude does every objective check itself (anonymous public requests, read-only
database checks of the new placeholder work only) and tells you the result before you go on.

**Rules:** placeholder files only (generated below, all marked "PLACEHOLDER (not literature)");
**no valuable original literature is uploaded** in this session or afterwards until the
restoration gate at the end is met. Claude restarts the dev server before you start.

## Step 0. Placeholder files (Claude, before the session)

```
node scripts/acceptance/make-placeholders.mjs
```

Writes `acceptance-placeholders/` (git-ignored): `page-1.png`, `page-2.png`, `page-10.png`,
`cover.png`, `placeholder-2-pages.pdf`, `SHA256SUMS.txt`.

## Part A. On the development site, http://localhost:3000/admin (about 30 minutes)

Sign in with MFA. Do the steps in order; after the steps marked **→ Claude**, tell Claude
"done" and wait for its result.

| # | You do | You check (visual / usability) |
|---|---|---|
| A1 | Works → New: form **Manga**, title `Acceptance placeholder`, web address `acceptance-placeholder`. Add a chapter: title `Placeholder chapter`, web address `ch-1` | The chapter page opens |
| A2 | On the chapter page, "Add image or PDF pages": choose all five files from `acceptance-placeholders/` at once; Upload | Each row ends "done" |
| A3 | Tick `page-1.png`, `page-10.png`, `page-2.png`; "Add the chosen images as pages". Then choose `placeholder-2-pages.pdf (2 pages)`; "Add every page of the PDF" | Page order lists PAGE 1, PAGE 2, PAGE 10, then the two PDF pages |
| A4 | Page order: move the last page up once with the keyboard (Tab to ↑, Enter); remove it again with "Remove" | Focus stays on the arrow; the page count goes 5 → 5 → 4 |
| A5 | "Preview and publish": try single, spread (wide window), vertical; zoom +/−; right-to-left; dark theme; fullscreen. On your phone (same network, or narrow the window): swipe and pinch | Pages sharp at every zoom; PDF pages drawn; arrows at the sides, counter centred, disabled at the ends; nothing clipped or overlapping |
| A6 | Back on the chapter page: "Confirm the imported appearance"; then Preview → "Publish this version"; on the work page publish the work | Publication succeeds |
| A7 | Work page → Parts: add `Placeholder part` (web address `part-1`), choose `cover.png` as its cover, Save. Chapter page → Part and cover: choose the part, Save | Saved messages appear |
| A8 | Open http://localhost:3000/ne/works/acceptance-placeholder in a **private window**, then the chapter, then `/en/…` | The chapter is under the part heading; the reader looks like the preview; Nepali digits in the counter on `/ne` |
| **→ Claude** | | Claude runs `check-public.mjs published … acceptance-placeholder ch-1` (both languages load, the part is listed, every page file is served privately) and checks the database read-only: the work's originals are never served, the published edition lists only derived files, the cover is set |
| A9 | Chapter page → History: restore the version with **5 pages** | The draft shows 5 pages and asks for confirmation again; the private window still shows 4 pages after a reload |
| A10 | Chapter page: "Unpublish chapter"; reload the private window | The chapter is gone; the images no longer load |
| **→ Claude** | | Claude runs `check-public.mjs withdrawn …` (every previously served file now 404) and checks the audit and history entries read-only |
| A11 | Work page → "Export with media files (ZIP)"; open the archive in Explorer | `README.txt`, `manifest.json`, the chapter folder with `draft-pages.json`, and `media/originals/` with your five files |
| **→ Claude** | | You copy the ZIP into `acceptance-placeholders/`; Claude checks every file in it against `SHA256SUMS.txt` and the database's SHA-256 |

Report pass or fail per row; a screenshot of anything that looks wrong is enough.

## Part B. Original-media backup with your key (about 20 minutes)

Prerequisite (once): the four S3 secrets of `backup-restore.md` section 4, step 3, if not yet
added. Claude cannot add them: they are your Storage credentials.

| # | You do | Pass when |
|---|---|---|
| B1 | GitHub → Actions → **Backup** → Run workflow, tick "Also back up original media" | Run green (Claude checks the log: "media checked: N recorded (… originals, … derived), all present and matching", and that no key or URL appears) |
| B2 | Download `media-backup-….tar.gz.age`; compare its SHA-256 with the run summary; open it with `Open-Backup.ps1` and your key (`backup-restore.md` 5 B) | "Verified: … every checksum matches"; the folder holds `originals/`, `derived/`, `expected-originals.txt` |
| B3 | Delete the decrypted folder; keep the encrypted file with your local copies | Only the `.age` file remains |

## What this session proves, and what it does not

- Part A: the features work and look right with your own eyes, on your dev site.
- Part B: the **hosted** media backup is complete, intact and opens with your key.
- It does **not** prove a hosted restoration. Checksum verification and the fabricated CI
  restore are not a restore of the hosted project.

## Release gates that stay open after M5

1. **Option B** (`backup-restore.md` 5 C): a full restoration of the hosted database **and**
   media from an existing encrypted backup into a separate hosted project, with your key.
   Mandatory before launch; needs your separate approval (a second hosted project).
2. **Restoration gate for valuable originals** (2026-12-03, requirement 10): no valuable
   original literary file (including the Dui Dhukur originals) is uploaded until option B, or an
   equivalent hosted media restoration you approve, has passed.
3. M6 hardening (OI-33, OI-34 remainder, OI-36) and the next migration (per-work reading
   direction, cover/PDF audit) before any deployment.

## Results

| Date | Part | Result | Notes |
|---|---|---|---|
| 2026-12-06 | A1–A7 | **Passed** (owner) | |
| 2026-12-06 | A8, first attempt | Failed: public pages 404 | Cause (logs, audit, read-only): the work was never published (`publish_section` called twice, `publish_work` never); the chapter's part/cover save (14:10:01 UTC) preceded the part's creation. Access rules correct (anonymous API saw nothing); the admin already warns in three places; rule covered by pgTAP 070 and E2E. No code change |
| 2026-12-06 | A8, after the owner published the work and set part and cover | **Passed** (owner) and Claude's checks | Work and chapter published (one `work.status` audit entry); published edition 4 pages, no import block, no originals listed; chapter in `part-1`, part and chapter covers set. `check-public.mjs published`: both languages 200, part listed, 10 page files served `private, no-cache`; the 4 originals 404 at `/media`, admin route redirects to sign-in |
| 2026-12-06 | A9–A10 | **Passed** (owner) and Claude's checks | Draft restored to 5 pages, appearance confirmation withdrawn; the 4-page state kept first as a `before_restore` revision; the published edition (4 pages) unchanged until unpublishing. Unpublish audited (`section.status` published → draft, 14:29:25 UTC). `check-public.mjs withdrawn`: both languages no longer show the reader; all 10 previously served page files now 404 |
| 2026-12-06 | A11 | **Passed** (owner) and Claude's checks | ZIP opens, CRCs valid, 15 entries; `manifest.json` `mediaIncluded: true`, 5 media files; each byte-identical to the generated placeholder (`SHA256SUMS.txt`), to the manifest and to `media.sha256` (5 of 5 originals of the work); `draft-pages.json` 5 pages, `published-pages.json` 4 pages without import details |
| 2026-12-06 | **Part A** | **Complete** | A1–A11 passed |
| 2026-12-06 | B0 | **Done** (owner) | Four S3 secrets added (names confirmed by Claude; values never shown) |
| 2026-12-06 | B1 | **Passed**, Claude's checks | Backup 47663942117 (manual, `develop`, originals ticked): every step green; "media checked: 30 recorded (9 originals, 21 derived), all present and matching" = database (9 original rows; 9 `originals/` and 21 `derived/` objects); `media-backup-20261206T145749Z.tar.gz.age` 31 files, sha256 `11148f9b…a5f5`. Log scan: secrets masked (`***`); no project URL, connection string, S3 endpoint or key; the only `age1pq1` matches are the format check's source lines |
| 2026-12-06 | B2 | **Passed** (owner) | Archive SHA-256 equal to the run summary; decrypted with the owner's encrypted identity: "Verified: 31 files, every checksum matches" |
| 2026-12-06 | B3 | **Done** (owner) | Decrypted folder removed (`Test-Path` False); encrypted archive kept in the owner's backup archive and re-hashed |
| 2026-12-06 | **Part B** | **Complete** | Hosted media backup complete, intact, opens with the owner's key. Not a hosted restoration: option B remains open |
| 2026-12-07 | **M5** | **Closed** | Release gates carried forward: option B (hosted database **and** media restoration); no valuable originals before it passes; OI-26 (Phase 4), OI-33, OI-34, OI-36 (M6) |
