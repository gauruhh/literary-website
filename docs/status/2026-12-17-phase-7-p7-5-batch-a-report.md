# Phase 7 P7-5 Batch A report: reading pages

**Date:** 2026-12-17 · **Branch:** `design/p7-5-reading` (draft PR #18, stacked on #17) ·
**Code:** 9b30b95 · **Status:** done for the owner's review. Batch B and C have not started.

Owner authorisation 2026-12-17 (plan section 9b). Not done: no merge, no deployment, no hosted
migration, no new dependency, no paid service.

## 1. What changed (items 1–8)

| # | Item | Result |
|---|---|---|
| 1 | Title opening, quiet reading area, closing mark | The opening has:<br>• a way back ("All poetry", or the work, on a chapter);<br>• the form and language;<br>• the title at the approved D12 sizes (44/30 px; generosity through space, not larger type);<br>• the author's subtitle;<br>• one quiet line of facts (date, reading time or chapters, the D5 status once set);<br>• the translation links;<br>• the short accent rule.<br><br>The text sits in a calmer area with more space. A small centred accent rule closes standalone works and text chapters; screen readers hear "End of the work". Verse and line breaks are untouched (the renderer and `.literary-text` are unchanged). |
| 2 | Read next | Comes directly after the ending, before reactions and comments. Its order:<br>1. the next work in each series or collection that lists this work (with its previous work and "All works in …");<br>2. up to two other works of the same form, those published just before this one first, wrapping round to the newest.<br><br>Read next works from the catalogue, which lists only published, released works that are not in Trash. A protected work shows only its catalogue fields (title, date, lock). Read next never says "unread". The "next chapter" step is the chapter pages' own navigation. |
| 3 | Intermediate chapters | Navigation only: previous chapter (or back to the work) and the next chapter. They have no reactions, comments or suggestions; tested for story chapters. Manga chapters use the same view; their reader layout is Batch C. |
| 4 | Reactions (D4) | ❤️ loved, 💔 heartbreaking, 🤔 thought-provoking, ✨ beautiful, 🥹 emotional, each with its count. The accessible name is the label and the count (for example "Loved it 3"); the label also shows on hover. The ids, data and server actions are unchanged. |
| 5 | Compact comments | One heading line with the count, tighter entries and day-month-year dates. Visitors see a "Write a comment" field. The guest prompt appears only when a visitor tries to react or comment. It is a native HTML popover: no script; Escape, a click outside or "Not now" closes it. It offers "Create an account" and "Sign in", which returns to the page. |
| 6 | Translation links | Inside the opening, in a quiet box with the globe icon: "Also in Nepali:" or "Translated from English:" and the partner's title in its own language. They lead to another work, unlike the header's language switch (text only, same page). |
| 7 | Dates | Day, month and year on every reader page: titles and comments, in both languages ("16 Dec 2026", "१६ डिसेम्बर २०२६"). The P7-4 card helper is reused, so Nepali is never year-first. English also changes from "December 16, 2026" to the card form, so the two languages match. |
| 8 | D5 completion | Migration 18 has its pgTAP 180 tests and a separate security review (`docs/security/migration-18-review.md`, SHA-256 `66eaf944…5fa6`). **It is not applied.**<br><br>Admin: one "Completion status" select (Not set, Ongoing, Complete) on the editor page of stories, manga and illustrated works. Before the migration it says the status is not yet available.<br><br>Reader side, before the migration: today's placement and no label. After it:<br>• "Ongoing" or "Complete" in the opening;<br>• for a complete work, the closing line "The story ends here." and the ending (Read next, reactions, comments, explore) follow the final chapter, and the work's page shows the chapters only;<br>• for ongoing or not set, the ending stays on the work's page. |

Removed: the old `CollectionNav` (its links are now part of Read next, with the same names and
test hooks).

## 2. Screenshots (on this laptop, outside the repository)

Folder: **`C:\Users\deepa\Projects\Phase 7 design evidence\P7-5 Batch A review\`**

- **`before (P7-4 accepted 3dc40d4)\`**: from the accepted P7-4 evidence (the reading pages did
  not change after 3dc40d4). Pages: poem, story, chapter, essay, figure-and-translation and
  translation-partner. Each has Nepali and English, light and dark, at phone (390) and
  desktop (1440) widths: 48 files.
- **`after (9b30b95)\`**: the same pages from this push's design review, plus:
  - `reading-poem-series`: a poem in a series, with Read next;
  - `reading-final-chapter`: a completed story's final chapter, with the D5 ending;
  - `reading-guest-prompt`: the prompt open, light theme, both languages.

  68 files.

The full screenshot set was skipped by the storage check (274 + 118 MB > 300 MB). Only the
batch's 4 MB were uploaded, by a new design-review step with the same check and limit. No limit
was raised and nothing was deleted.

**Seen in the screenshots and fixed locally, not yet pushed (fed3994):** the facts line read
"16 Dec 2026· 1 min read" because the flex layout dropped the space before the separator. The
fix keeps one space for screen readers. It goes with the next push.

## 3. Test results (code 9b30b95)

| Workflow | Run | Result |
|---|---|---|
| Repository guard | 49885743912 | ✅ |
| Database (migrations 1–18, pgTAP, lint, types diff) | 49885743528 | ✅: the hand-edited types match the generated ones |
| CI: typecheck, lint, format, unit | 49885743603 | ✅ 70 files, 720 tests |
| CI: build, E2E, accessibility | 49885743603 | ✅ 340 passed, 51 skipped, **1 flaky (Firefox, see below)** |
| Admin auth, Chromium and WebKit | 49885743461 | ✅ 188 passed, 8 skipped (the new `reading.spec.ts`, 7 tests, in Chromium) |
| Admin auth, Firefox | 49885743461 | ❌ finding 7 at C2 (26 passed, 1 failed, 3 skipped, as at P7-4) |
| Design review | 49885727277 | ✅ 166 passed. Findings match the accepted P7-4 set: admin overflow at 320 and 390 px (P7-7) and the manga dark-theme bubble contrast. The new pages: no axe finding and no sideways scroll in either language or theme. |

**Firefox, reported as it is (`docs/security/phase-5-review.md`, finding 7):**

- **Admin auth:** crashed at C2 again; nothing is skipped. The changed reaction and comment
  journeys (guest popover) passed in Firefox and WebKit.
- **New:** in the unauthenticated E2E job, Firefox crashed ("Page crashed") during the
  accessibility scan of the admin sign-in page (`e2e/admin.spec.ts:122`), and the configured
  retry passed. None of the previous 15 CI runs had this.
  - Batch A renders nothing on that page, but the page loads the shared stylesheet, which now
    includes the reading styles.
  - No trace was kept, so the cause is not established.
  - It is recorded as a **new Firefox defect, open**. The next runs will show whether it repeats.

**Performance.** Lab measurement on a phone (412 px, Slow 4G, 4× CPU):

| Page | JavaScript |
|---|---|
| Work pages | 160 KB (159 KB at P7-4) |
| Chapter pages | 160 KB (unchanged) |
| Home | 157 KB (unchanged) |

LCP is about 0.9 s and CLS is 0. Everything is within the 160 KB limit, but the work pages are
now at it. Visitors download no new script: everything new is server-rendered, and the guest
prompt is a native popover. The extra kilobyte is a rounded figure and its source is not
established. It can be measured exactly from a build in Batch B if wanted.

## 4. Decisions for the owner

1. **After D5 is applied:** a complete work's page shows the chapters and the "Complete" label
   only; reactions and comments move to the final chapter. Ongoing or not-set works keep them
   on the work's page. Confirm, or choose:
   - (a) the final chapter for ongoing works too;
   - (b) engagement on both pages.
2. **"Write a comment" for visitors** sits under the comments, where the signed-in form
   appears, so nothing jumps when the reader island loads. The specimen put the field above
   the list. Keep it, or move both above the list (a small change to the comment island).
3. **English dates** now use the card form ("16 Dec 2026"). Keep it, or use full month names on
   reading pages ("16 December 2026").
4. **Work pages at 160 KB:** accept, or ask for an exact measurement and a trim in Batch B.
5. **New Nepali wording** is in `docs/i18n/ne-ui-review.md` for review. The new strings:
   - **Read next:** अब पढ्नुहोस्, {title}मा अर्को, {title}मा अघिल्लो:;
   - **More of a form:** थप कविता / कथा / लेखन / चित्रकथा;
   - **All of a form:** सबै कविता / कथा / लेखन / चित्रकथा;
   - **Search link:** सबै रचनामा खोज्नुहोस्;
   - **End of a work:** रचनाको अन्त्य, कथा यहीँ सकियो।;
   - **D5 status:** जारी / पूरा;
   - **Translation:** अनुवाद;
   - **Guest prompt:**
     - प्रतिक्रिया र टिप्पणी गर्न सामेल हुनुहोस्;
     - पढ्न सबैलाई खुला छ। निःशुल्क पाठक खाताबाट प्रतिक्रिया र टिप्पणी गर्न सकिन्छ।;
     - खाता बनाउनुहोस्;
     - साइन इन गर्नुहोस्;
     - अहिले होइन.
6. **Batch B** waits for your approval.

## 5. Tracked items

- **Migration 17:** unapplied. Backup 49803667549 is usable as its pre-migration Backup only if
  nothing changes on the dev project first.
- **Migration 18:** unapplied. It must follow 17. Owner steps are in
  `docs/security/migration-18-review.md`.
- **Firefox finding 7:** open, plus the new flaky crash above.
- **P7-7:** the Author Studio end band and admin overflow carry over.
- **Pre-launch gates:** all unchanged and open.
