# M5 consolidated owner acceptance (one session)

Everything new since the importer acceptance of 2026-12-05, in one sitting. Claude has already
verified each item automatically in CI (Admin auth runs 47650935258 and later: reader, structure,
image and PDF pages, history, export, media access, accessibility); this session is the human
check that only you can do: how it looks and feels, and the backup steps that need your key.

Rules (as before): **placeholder files only** (your own test images and a test PDF, nothing
valuable); the dev server restarted after the last code change; signed in as the administrator
with MFA. Previously accepted items (the HTML/SVG importer, both Dui Dhukur dry runs) are not
repeated.

## Part A. On the development site (about 30 minutes)

| # | Check | Pass when |
|---|---|---|
| A1 | New manga work → add a chapter → on the chapter page, "Add image or PDF pages": upload 3–4 test images at once and a short test PDF | Every upload shows "done" |
| A2 | Tick the images, "Add the chosen images as pages"; then add the PDF's pages | Pages appear in file-name order (page-2 before page-10), then the PDF pages |
| A3 | Page order: move a page with ↑/↓ (keyboard too); remove one page | Order and count change; focus stays on the arrow you pressed |
| A4 | Preview and publish → reader: single, two-page spread (wide window), vertical; zoom; right-to-left; theme; fullscreen; on a phone: swipe and pinch | Images sharp at every zoom; PDF pages drawn; arrows left/right, counter centred, disabled at the ends; nothing clipped |
| A5 | Confirm the pages, publish the chapter and the work; open the public page in a private window, in Nepali and English | The chapter reads like the preview; counter in Nepali digits on `/ne` |
| A6 | Parts: on the work page add two parts, reorder them, give one a cover; on the chapter page choose its part and a cover | The public work page groups chapters under the part titles |
| A7 | History on the chapter page: restore an earlier version | Draft goes back; the public chapter is unchanged until you confirm and publish again |
| A8 | Unpublish the chapter; reload the public page in the private window | The chapter is gone; its images no longer load |
| A9 | Work page → "Export with media files (ZIP)"; open the archive | `README.txt`, `manifest.json`, chapter page lists, and `media/originals/…` holding your test files unchanged |

Report pass or fail per row (a screenshot of anything wrong is enough).

## Part B. Original-media backup and restoration (your key; about 20 minutes)

Prerequisite (once): the S3 secrets of runbook section 4, step 3, if not already added.
Requirement 10 and the 2026-12-03 gate: valuable originals are stored only after this passes.

| # | Step | Pass when |
|---|---|---|
| B1 | GitHub → Actions → **Backup** → Run workflow, tick "Also back up original media" | Run green; artifact `media-backup-…tar.gz.age`; the log of the media step reads "media checked: N recorded (… originals, … derived), all present and matching" |
| B2 | Download the artifact; compare its SHA-256 with the run summary; open it with `Open-Backup.ps1` and your key (runbook 5 B) | "Verified: … every checksum matches"; the folder holds `originals/`, `derived/` and `expected-originals.txt` |
| B3 | Delete the decrypted folder; keep the encrypted file with your local copies | Only the `.age` file remains |

The **restoration** itself (putting files back into Storage with their recorded types) is proven
by `backup-restore-test.yml` on every backup change with fabricated files; restoring into a
hosted project is **option B** (runbook 5 C), still required before launch and needing your
separate approval (a second hosted project).

## After the session

Claude records the results here and in `ROADMAP.md`, closes M5 if Part A and B1–B3 pass, and
starts M6 (security hardening: OI-33 Tier 2 permissions, OI-34 remainder, OI-36, and the next
migration with the reading direction and the cover/PDF audit).

## Results

| Date | Part | Result | Notes |
|---|---|---|---|
