# Dui Dhukur: browser-only import check (owner decision D5)

Purpose: see whether *Dui Dhukur* Part 1 (6 pages) and Part 2 (11 pages) import well, **without uploading, storing or sending the file**. Only the technical report is shared. It holds counts and element, property and font names, never the work's text.

## Steps (owner, about 5 minutes)

1. Start the app locally (`npm run dev`) and sign in at `http://localhost:3000/admin`.
2. Open **Media → Check an HTML or SVG manga file without uploading it** (`/admin/media/manga-check`).
3. Under **HTML or SVG manga file**, choose the Part 1 file (repeat steps 3–5 for Part 2). It is read in the browser only; its scripts do not run.
4. Look at the result:
   - **Found N pages**: expected 6 for Part 1, 11 for Part 2. If the number is wrong, try the other choices under **How pages were found**.
   - **Warnings** and **Handled by the site**: what was removed, replaced or mapped.
   - Use **Previous page / Next page** to compare the converted pages with the original, opened as usual in your browser.
5. Open **Technical report (no text of the work; safe to share)**, copy its contents and send them to Claude, labelled Part 1 or Part 2, together with anything that looked different from the original (for example "page 4: the bubble is lower", "the title font is different").

## What stays where

- Nothing is uploaded: the page makes no request with the file (tested automatically).
- Closing the tab discards everything.
- Real literature is uploaded only after Option B and the original-media restoration have been verified.
