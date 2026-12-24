# Phase 7 P7-5 F: opening pages, chapter navigation and collection links

**Status (2026-12-25): built, waiting for CI and the owner's review.** Branch
`design/p7-5-f-reading-navigation`, from `develop` 22a2a33. Fabricated placeholder works only.

## 1. Integration of P7-0 to P7-5 E (done first)

- The five stacked PRs were verified and put on `develop` as **one squash commit, 22a2a33**, by a
  plain fast-forward. Its files are identical to the accepted 330ccee. No force-push; public
  history was not rewritten; migrations 17 and 18 are files only.
- `develop` checks on that commit: CI, Database, Repository guard and Backup restore test pass.
  Admin auth: Chromium and WebKit pass; Firefox fails with finding 7 only.
- **Two things to know:**
  - I closed the PRs before noticing that the Chromium/WebKit job had been *cancelled*, not
    passed (the runner stalled while installing browsers; no test ran). A rerun of the same
    commit passed: 221 passed, 8 skipped. The order you asked for was not kept, though the result
    is the same; a correction is on PR #18.
  - You named PRs #14 to #17. I also closed #18, because its content is in the same commit. No
    branch was deleted.

## 2. What was built

**Opening pages (stories and manga in chapters)**

- **Start reading** is the first action. A returning reader sees **Continue reading: <chapter>** in
  exactly its place, with **Start from the beginning** beside or below it. Nothing moves.
- For a story, starting over keeps the saved place until the reader scrolls in chapter 1. For a
  manga the place moves as soon as chapter 1 opens (the accepted reader's own rule).
- The work's total reading time is shown when every chapter's is known.
- A manga (and a story with a cover) has its cover beside the title; on phones the cover is
  centred with a full-width button. Manga chapters are cards by part, without pictures.

**Chapter navigation**

- From 1280 px wide: all chapters beside the text, the current one with a scarlet line, a tinted
  background and `aria-current`. The text column neither moves nor narrows. Below that: one line,
  "All chapters 2 / 3", which opens the list.
- More than 12 chapters: the ten around the current one, with "Earlier chapters" and "Later
  chapters" to open. Chapters are not fetched ahead.
- "Chapter 2 of 3" and the chapter's reading time are in the opening. In manga the page still comes
  first, so the list follows the reader.
- Between manga chapters the footer has only the logo, tagline, copyright and Back to top. The last
  chapter and every other page keep the full footer.

**Collections**

- A line under a work's title: "In: <collection>", at most two by name, then "and N more".
- Collection pages: the total reading time only when every entry is a public text with a known
  time; up to two other collections (a sideways shelf on phones); **Explore all collections**.

**Protected works:** visitors see no time, chapters or membership. A reader with access gets the
navigation inside the protected address, and no reading time.

No migration, dependency, raised limit, literary change or artwork change.

## 3. JavaScript

Same data and same measurement for both builds (local):

| Page | `develop` | P7-5 F |
|---|---|---|
| Poem, essay, story and manga opening | 164,073 B | 164,029 to 164,031 B |
| Chapter (3 and 60 chapters, English and Nepali) | 162,969 B | 162,969 to 162,971 B |
| Manga chapter | 208,113 B | 208,113 to 208,115 B |
| Collection, listing | 161,693 B | 161,692 to 161,693 B |

- The rule for "Start from the beginning" first added 17 B to chapter pages; the same small file
  was simplified until it was even. The last 2 B changed between two builds that differ only in a
  style: file names, not code.
- The lists are HTML. A chapter page of the 60-chapter story is about 13 KB larger to download
  (32 KB instead of 19 KB, compressed), because the list is there for wide and narrow screens.

## 4. Local checks

- Unit tests 766 passed; type check and lint pass.
- `e2e-auth/reading-navigation.spec.ts` (new; Chromium, WebKit and Firefox in CI) was rehearsed on
  this laptop against fabricated stand-in data. The behaviour tests passed in all three browsers;
  the accessibility test (14 page states) passed in Chromium. The sign-in part and the database
  set-up run only in CI.
- Two problems showed up locally, **both also on unchanged `develop`**:
  - **WebKit on this laptop** sometimes starts the main part of a page very late or not within
    many seconds, so nothing is saved and Continue does not appear (24 of 25 rounds on `develop`
    in a bad spell; none in other runs). Likely the laptop's shortage of memory; the cause is not
    proven. Nothing in CI tested Continue reading in WebKit before; the new tests do.
  - **Firefox (finding 7):** the crash can now be reproduced every time: 12 of 12 on `develop` and
    12 of 12 on this branch, with the same steps (several page loads and accessibility scans in
    one tab). The steps are saved with the evidence for Phase 8. No fix was attempted.

## 5. Evidence

Before and after pictures (19 each: both languages, light and dark, phone and desktop) are on the
owner's laptop, in the folder "P7-5 F" of the Phase 7 design evidence.
