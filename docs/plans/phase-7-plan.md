# Phase 7 plan: artistic design and refinement (for the owner's review)

**Status: revision 3, 2026-12-16. Proposed, not approved.**
- Revision 2 (2026-12-14, commit 7f84e41) proposed three directions.
- Since then, the owner has chosen a direction in a separate design review. The owner's pack is
  `docs/design/` (local only, not committed: its screenshots contain work titles and admin
  information).
  - It holds `Phase_7_Design_Master_Reference.md` and about 30 reference images.
  - It **supersedes** revision 2's three-direction exploration where they conflict.
- This revision reconciles the two:
  - it keeps everything in revision 2 that still applies, especially the constraints, the
    objective fixes and the acceptance rules;
  - it retires what the owner's choice replaced;
  - it lists every decision that is still open.

**Authorised (owner):** P7-0 (baseline) and P7-1 (dev-only specimens) only.
- No live visual change happens before the owner's creative approval.
- Nothing in the design pack is an implementation authorisation by itself.

**Scope:** the existing site, made beautiful and coherent.
- No dependencies, paid services, accounts or migrations without separate approval.
- The hybrid full-width layout (four width primitives) stays.

Each item is marked as one of two kinds:
- **Objective:** follows from a defect, a standard or a budget; no taste involved.
- **Creative:** the owner decides.

---

## 1. What changed since revision 2

| Revision 2 | Revision 3 |
|---|---|
| C1: choose between (a) refined library, (b) Nepali letterpress, (c) modern quarterly | **Retired.** The owner selected one direction (section 2). The specimens show only that direction; no three-way comparison is rebuilt |
| C4: accent among sindoor, indigo, green, ochre | **Replaced** by the signature scarlet `#FF0018`, with accessible text variants (section 3) |
| C3: keep Playfair, Lora and Noto Serif Devanagari | **Reopened.** The references use a Georgia-like serif. Proposal: Gelasio, Georgia-metric with a true italic, through the existing `next/font`. The current trio stays shown for comparison (section 4) |
| C5 dark theme: warm night ink | **Replaced** by the reference dark tokens (`#161616`, `#EFE9DE`, `#24221F`) |
| C6, C8: homepage and catalogue objects | **Mostly decided** by the references (section 5); a few details remain |
| C13 reactions: typographic | **Replaced:** five emoji with counts; existing ids and data unchanged (section 6) |
| C17–C19: figures, image-only works, translation line | Kept. The references do not cover them, so the specimens propose them in the chosen style |
| O1–O18 | Kept; restated with purpose, benefit, risk and evidence (section 9) |
| P7-1 "three directions side by side" | Now **one direction in depth**: every page type, both languages, both themes, mobile to ultrawide |

## 2. The selected direction (from the master reference)

| Area | Status in the reference | Summary |
|---|---|---|
| Visual system: palette, fonts, icons, compact mobile home | **Approved** | Paper, ink, surface and rules, signature scarlet, Georgia-like serif with a true italic, simple outline icons |
| Navigation | **Approved** | Desktop: mark, four forms, Search (text and icon), language, theme, account. Mobile: mark, search, menu, language, theme, account. Avatar for signed-in readers |
| Footer | **Approved (Option C)** | Centred signature, italic tagline, Explore links, About/Contact/Privacy/Terms, copyright. Not shown in immersive readers |
| Engagement | **Approved direction** | Five emoji with counts and accessible names; a guest prompt only on interaction; only after completed works |
| Stories catalogue, story chapter, collection or series page, search | **Explicitly approved**, desktop and mobile | — |
| Poetry reading | **Approved direction** | — |
| Home (desktop), poetry, writings and manga catalogues, writing page, story landing, manga landing and reader, protected work, sign-in, account | **Reviewed** | Shown and discussed; no separate acceptance |
| PDF reader, remaining reader screens, Nepali and dark refinements | **Delegated** | Claude designs them within the system, with screenshots for review |
| Author Studio | **Reviewed concepts, paused** | Nothing before the reader experience is accepted |

## 3. Colour: reference tokens and accessible variants (computed, objective)

The reference values are kept as the identity. Where a pair fails WCAG 2.2 AA, a semantic
variant is used for that purpose only.

| Pair | Light | Dark | Result |
|---|---|---|---|
| Ink on paper / on surface | 13.72 / 12.25 | 14.98 / 13.13 | AAA |
| Reference muted `#71695F` on paper | 4.91 | `#B3AA9C`: 7.88 | AA |
| Reference muted `#71695F` on **surface** | **4.39 ✗** | 6.91 | **Fails in light** → muted text uses `#685F56` (5.69 on paper, 5.08 on surface) |
| Signature `#FF0018` on paper | **3.63** | 4.54 | Rules, icons, indicators and text ≥ 24 px only. "Do not use bright red for all small text" |
| Signature on surface | 3.24 | 3.98 | Non-text only (≥ 3:1) |
| Scarlet **text** variant | `#C8001A`: 5.50 (4.91 on surface) | `#FF5A66`: 5.95 (5.22) | Small red labels such as "Personally selected" |
| Rules `#D5CDC0` / `#49443D` | 1.43 | 1.88 | Decorative only; never the only boundary of a control |

**Artwork keeps its own colours in both themes.** Covers and placeholder art in the specimens
use fixed colours.

## 4. Typography and bilingual presentation

**Mapping (proposed):**

| Role | Proposal | Reason |
|---|---|---|
| English display and text | **Gelasio** (Google Fonts, OFL, self-hosted at build like today's fonts) | Drawn to Georgia's metrics, which matches the references' Georgia-like serif. It has a true italic, which Option C's italic tagline needs |
| Devanagari | Noto Serif Devanagari (unchanged) | Natural Devanagari, already approved and measured |
| Interface labels and metadata | System sans (Segoe UI, San Francisco, Roboto) | The references set metadata in a sans; it costs no download |
| Alternatives on the specimen's system sheet | The current Playfair and Lora; Source Serif 4; Georgia with no download | So the choice and its byte cost are visible |

**Font bytes:**
- Measured per specimen page in the design-review run 49682275905:
  - English and listing pages: **198 KB in 3 files** (file sizes from the browser; the
    composition per file is in the run log). Today's site: 199 KB.
  - Pages with Devanagari text: **226 KB in 4 files**. Today: 227 KB.
  - System sheet only, with the comparison families loaded: 350–441 KB. These families are
    never preloaded and are not part of the proposal.
- The proposal must stay within the V1 limits: 205 KB, or 230 KB on Nepali work pages.
- Gelasio would replace Playfair and Lora, not add to them.

**Bilingual rules kept:**
- No synthetic italic or bold: `font-synthesis: none`, and Devanagari emphasis uses colour, not
  italic.
- No letter-spacing on Devanagari labels, because it breaks the headline stroke.
- Devanagari body text is set slightly larger.
- Small Nepali interface text (labels, metadata, captions) is one step larger than English
  (0.875–0.9375 rem instead of 0.75–0.875 rem). Added after the first P7-1 screenshots, where
  Devanagari labels at the Latin sizes were hard to read.
- Each title carries its own `lang`.
- Interface numbers use Devanagari digits in Nepali.
- Works keep their own language whatever the interface language.

**Open (creative): D1.** Gelasio (recommended), keep the current trio, or Georgia only (no
download, but no Georgia on Android or Linux).

## 5. Page-by-page reconciliation

The **Impact** column says what a page needs:
- **CSS/markup:** layout and styling only.
- **Logic:** new behaviour in the app, without a database change.
- **Feature:** new data or a new route, which needs its own approval.

| Page | Reference | Existing support | Impact |
|---|---|---|---|
| Header and footer | Approved | Header, nav, language and theme switches exist. Avatar in the header: profile images exist | CSS/markup. Avatar in the header and beside comments: logic, reusing the existing derived avatar |
| Footer links About/Contact/Privacy/Terms | Approved layout | **No such routes** | **Feature or owner text.** Not linked until pages exist; the specimen shows them as unlinked text |
| Home | Reviewed | Recent works, form contents, shelf | CSS/markup, plus **favourites = feature** (manual curation needs storage). Without approval the section is hidden |
| Poetry, Stories, Writings, Manga catalogues: one latest work, then the rest | Latest rule approved | Catalogue queries exist (`catalogue_works`) | Logic: split the first item, no duplication. Empty sections hidden |
| "Explore all collections" | — | **No collections index route** (only `/collections/[slug]`) | **Feature** if wanted; otherwise the link is omitted |
| Poem, essay or writing, standalone story | Approved / reviewed | Reading pages, figures, notes, translation links | CSS/markup; the ending order changes (logic) |
| Chaptered story landing and chapters | Approved (chapter) | Chapters, local resume (`RememberChapter`), prev/next | CSS/markup. Sidebar on desktop, disclosure on mobile |
| **Engagement only after a *completed* chaptered work** | Approved | **No completion status exists** (no column; "latest chapter" is not "final") | **Feature (D5).** Until decided, chaptered works keep engagement where it is today, and the plan never labels a work complete |
| Continue reading (two other works of the same form) | Approved direction | Catalogue data exists | Logic: up to two eligible works, hidden if none; never "unread" claims |
| Collection or series page | Explicitly approved | Collection page, owner order | CSS/markup. Total read time: logic (sum of known times) |
| Manga catalogue, landing, reader | Reviewed | All exist, with modes, RTL, zoom, fullscreen, resume | CSS/markup for the chrome. **No change to reader functions or artwork.** Final-chapter ending needs D5 |
| PDF | Delegated | Lazy pdf.js, download permission, ranges | CSS/markup for the controls only |
| Search | Explicitly approved | Metadata search on `q` only | **Form filters (All/Poetry/…/Collections) = logic** (new parameter, same engine). Tips and browse cards: markup. No logging change |
| Protected work | Reviewed | Landing, key form, grants | CSS/markup; the security flow is unchanged |
| Sign-in, sign-up, reset | Reviewed | All exist | CSS/markup; validation unchanged |
| Email correction ("use a different email") | Approved | Generic confirmation exists | **Logic (D7):** a client-side return to the form with the email kept; resend only through existing auth support |
| Reader account | Reviewed (avatar approved) | Profile, preferences, protected works, security, privacy all exist | CSS/markup; sections reorganised, no new controls |
| Reactions | Approved | Enum `loved, heartbreaking, thought_provoking, beautiful, emotional` | Mapping to ❤️ 💔 🤔 ✨ 🥹 matches the enum's order. **Owner verifies (D4).** Ids and data unchanged |
| Not found and errors | Delegated | Localised 404 | CSS/markup; true 404 kept |
| Author Studio | Paused | — | Nothing in Phase 7 until the reader work is accepted |

### Discrepancies resolved as the pack's README instructs

- The earlier story-landing mockup puts engagement above the end. The later rule applies:
  engagement only after completed works.
- The earlier poetry catalogue has no separate latest work. The later rule applies: one latest
  work per form, not repeated below.
- "Both" as a work language in the new-work mockup is **not** adopted. The per-work language
  and the manual translation links stay.
- Mockup works, statistics and dates are illustrative. The specimens use their own fabricated
  placeholders.
- The handwritten smiley and signature in the references belong to the owner. **No mark is
  drawn or reconstructed:** the specimens show a dashed placeholder ring. The final name and
  mark are owner decisions (D2).

## 6. Figures, image-only works and translation links (C17–C19, now in the chosen style)

- **Figures:**
  - in the reading column;
  - caption below in the sans, muted, left-aligned;
  - no frame in either theme;
  - artwork colours unchanged.
- **O14 dark-theme treatment:** the system sheet shows the same artwork unchanged, at 92%
  brightness and with a 1 px rule frame. **Nothing is applied to real artwork until the owner
  chooses (D6).**
- **Image-only works:**
  - the title block, then the image, then the shared ending;
  - in catalogues the meta says "Illustrated · 1 image" (O16);
  - no thumbnail, so there is no data change (C17).
- **Translation line (O15):**
  - a quiet sans line under the byline: "This work in another language:", then a language tag,
    then the title in its own `lang`;
  - it is styled unlike the header's interface-language switch (`ने/EN`).

## 7. Accessibility, security, performance (unchanged constraints)

- **Accessibility:**
  - WCAG 2.2 AA in both themes and both languages;
  - 24 px minimum targets (44 px used for main controls);
  - visible focus (scarlet-text outline);
  - 320 px reflow;
  - reduced motion;
  - emoji reactions carry accessible names and counts;
  - identity is never conveyed by colour alone.
- **Security and privacy:**
  - CSP unchanged;
  - no external assets;
  - no `dangerouslySetInnerHTML`;
  - protected works expose only public catalogue metadata;
  - originals never served;
  - no new tracking ("unread" is claimed only from existing local progress).
- **Performance:**
  - zero new client JavaScript on reading pages (1 KB of headroom);
  - mobile menu, chapter list and search tips are native `<details>`;
  - fonts within the V1 limits;
  - LCP ≤ 2.5 s and CLS ≤ 0.1.
- **Content fidelity:**
  - verse spacing, indentation, authored line breaks and blank paragraphs preserved;
  - no ornament inserted inside literary content.

## 8. O2 and O12 (approved in principle), O14 (demonstrated)

- **O2:** prose excerpts are set as prose, without the verse hanging indent.
- **O12, print: deferred until after V1 (owner, 2026-12-26; replaces the approval in principle).** Kept for
  later:
  - a print stylesheet for **readable** pages only: text and verse, no navigation or engagement;
  - protected text prints only for a reader who has already unlocked it, exactly as it shows on
    screen;
  - PDFs keep their separate download permission.
  - **Limits of browser printing:**
    - a website cannot prevent printing, screenshots or "save as PDF" of what it displays;
    - a print stylesheet is styling, not protection, and is never presented as access control;
    - browsers also differ in margins, headers and footers, and page breaks.
- **O14:** see section 6. The owner chooses unchanged (the reference's "preserve original
  artwork colours"), dimmed or framed.

## 9. Objective refinements O1–O18

| # | Refinement | Purpose and benefit | Risk | Acceptance evidence |
|---|---|---|---|---|
| O1 | Note back-link as text, not emoji | Consistent glyph on all systems | None | Renderer unit test; screenshot |
| O2 | Prose excerpts as prose | Correct form; no verse indent on prose | Must not touch verse | Golden verse tests unchanged; card screenshot |
| O3 | No synthetic Devanagari italic | Correct Devanagari | None | `font-synthesis` in CSS; screenshot of Nepali labels |
| O4 | True italic (Gelasio or Lora italic) | Option C italic is real | Font bytes | Byte table within limits |
| O5 | Metric-adjusted Devanagari fallback | Less layout shift | Small | CLS ≤ 0.1 on Nepali pages |
| O6 | No Latin subset of Noto Serif Devanagari on Nepali work pages | About 28 KB back | Shaping of ASCII inside Nepali | Nepali work page fonts ≤ 205 KB; fidelity tests |
| O7 | Subsetting and axis review | Room in the font budget | Missing glyphs | Glyph-coverage check on fixtures |
| O8 | Optical balance of Devanagari beside Latin | Equal weight in mixed titles | Taste | Specimen screenshots |
| O9 | Token audit and contrast table | AA proven in both themes | None | Section 3 table regenerated in DESIGN.md |
| O10 | Reduced motion and focus audit | WCAG 2.3.3, 2.4.11, 2.4.13 | None | axe; keyboard walk-through |
| O11 | Empty and sparse states | Pages never look broken | None | P7-0 empty captures; hidden empty sections |
| O12 | Print stylesheet (**after V1**, owner 2026-12-26) | Printable reading pages | Must not imply protection | Print-emulation screenshot |
| O13 | P7-0 screenshots as the regression baseline | Proof of intended change only | Artifact retention | design-review run per milestone |
| O14 | Dark-theme artwork treatment (owner's choice) | Glare control or fidelity | Altering artwork | Owner choice recorded; screenshots |
| O15 | Translation line distinct from the language switch | No confusion between work and interface language | None | Screenshot; axe |
| O16 | "Illustrated · 1 image" on image-only cards | Clarity | None | Catalogue screenshot |
| O17 | `fetchpriority` for a leading figure | LCP of image-only works | None | Lab LCP before and after |
| O18 | Figure spacing on the text rhythm; captions kept with images in print | Consistency | None | Screenshots |

## 9a. Owner's artistic decisions (2026-12-16)

The owner **approved the established literary design direction, subject to final technical
verification.** Formal P7-0/P7-1 acceptance and P7-2 authorisation remain pending.

| # | Decision |
|---|---|
| D1 | **Gelasio** for English. **Noto Serif Devanagari** is kept for Nepali |
| D2 | **Open.** The temporary branding (placeholder ring, "Untitled") stays until the owner supplies the original artwork and the final name |
| D3, D5, D9, D10 | **Desired features**, to be assessed and planned (`phase-7-feature-proposals.md`). No migration and no production feature is authorised |
| D4 | The five reaction emoji are kept: ❤️ 💔 🤔 ✨ 🥹 |
| D6 | Original artwork is unchanged in both themes |
| D7 | The email-correction experience is approved, subject to the existing authentication safeguards: the anti-enumeration message and rate limits stay unchanged |
| D8 | **Desired**, but the informational content and new routes need approval. No invented legal text and no dead links: the items stay unlinked until then |
| D11 | Subject to the final bilingual wording review |
| D12 | **Option B:** English prose 21 px on desktop and 18 px on phones; prose measure 40 rem on desktop. The Nepali optical-size adjustment is kept (22 px desktop, 19 px phones) |
| Scales | The **compact browsing scale** is approved. **Work titles** start at 44 px on desktop and 30 px on phones. Verse keeps its wider column, authored whitespace, line breaks and Unicode text exactly |
| Colour | Signature scarlet **#FF0018** and the accessible interface variants (#C8001A light, #FF5A66 dark; scarlet never for body-size text on paper) are approved |
| Structure | The approved navigation, the four literary category icons and the Option C footer are kept |

**Minor refinements at professional discretion.** These are applied inside the relevant
implementation milestones, not in another specimen iteration, and never change the direction or
any literary content:
- fewer redundant tracked-capital labels;
- less repetitive dotted metadata;
- the scarlet vertical bar mainly for the home favourites;
- a visually quieter translation line that keeps its accessible name and meaning;
- consistent typography, spacing and alignment on desktop and phones.

## 9b. Formal acceptance and authorisation (owner, 2026-12-16)

- **P7-0 and P7-1 formally accepted** on the verified results of ae2a67b (design review
  49719037762, CI 49719046431, Admin auth 49719046496). The direction, typography, palette,
  navigation, layouts, the reference-alignment corrections and the CI efficiency changes are
  accepted.
- **No further exploratory design round.** The design pack, the specimens and the recorded owner
  decisions are the authoritative visual foundation.
- **P7-2 authorised.** P7-3 onwards needs the next authorisation.
- **P7-2 accepted (owner, 2026-12-16)** on code f6f20f7 and report 4107a18. **P7-3 authorised**:
  - desktop header: mark; Poetry, Stories, Writings, Manga; Search; ने/EN; theme; account or
    the signed-in reader's avatar;
  - mobile header: mark, then Search, menu, language, theme and account as icons;
  - Option C footer: mark, tagline, Explore links, copyright. No dead links and no invented
    legal pages (D8); Collections after D9;
  - shared cards: work, cover/artwork and collection cards; form indicators; short dates;
    reading time; protected-work locks.

  No new dependency, migration or paid service. Firefox finding 7, the manga sandbox finding,
  the documented skips and every pre-launch gate stay open.
- **P7-3 accepted (owner, 2026-12-16)** on code f67f0cc and report 6ebba96. **P7-4
  authorised**:
  - home: introduction, the four newest works, the author's favourites (D3), browse by form,
    collection cards linking to a new Collections & Series index;
  - catalogues: compact heading, one latest-published feature, responsive listings, the form's
    collections, useful empty states; manga stays artwork-led;
  - the Collections & Series index (D9) and the search page with filters (D10);
  - real cover images on cards, by the minimum secure change;
  - D3 favourites: migration prepared and tested; the hosted migration needs separate approval,
    reviewed SQL, security verification and a verified Backup.

  The header, Option C footer, shared cards and foundations are preserved; Nepali stays the
  default. D5 stays in P7-5. Not P7-5, no merge, no deployment without further authorisation.
- **P7-4 final acceptance preparation (owner, 2026-12-17):**
  - Firefox: option 1 accepted provisionally. The P7-4 observations are recorded under finding 7;
    the root cause is not claimed; further investigation in Phase 8 with the released-Firefox
    manual check; Firefox CI stays enabled.
  - **Recently published page** (`/ne/latest`, `/en/latest`), the home page's "View all": every
    listed work, newest first; filters All, Poetry, Stories, Writings, Manga; shared tiles and
    real covers; protected works show only their catalogue fields; metadata and sitemap; no
    migration, no dependency; search stays separate.
  - Accepted decisions: search's two filter rows; empty collections hidden from browsing (still
    found by search); covers through the access-checked media lookup.
  - Migration 17: security review only; not applied.
  - CI retention (e8f3dc9): design screenshots are kept 2 days and skipped above 300 MB of
    artifacts; accepted evidence is saved outside the repository.
  - **Author Studio editor `target-size` (corrected 2026-12-17):** first seen in the efa2008
    design review and carried to P7-7. It then failed Admin auth 49814449302 (Chromium,
    `editor.spec.ts:100`), so the owner authorised one small fix:
    - Save was covered by the sticky toolbar when the scroll position restored after a reload
      put the toolbar in the window's bottom ~65 px band;
    - fixed by giving the status bar its own sticky box below the toolbar, with a focused check
      (P7-4 report, section 6.3).
  - **Carried to P7-7:** the mirror-image band at the end of a chaptered work's editor, where
    the toolbar stuck at the top meets the status bar.
- **P7-4 accepted (owner, 2026-12-17)** on code 49a96db and report f2654e7. Firefox finding 7
  stays open, not passed; migration 17 stays unapplied (Backup 49803667549 may serve as its
  pre-migration Backup only if nothing changes on the dev project first).
- **P7-5 and selected reader-facing items authorised (owner, 2026-12-17).** Goal: readers start
  quickly, stay in the text and always know what to read next. Author Studio redesign is
  excluded, except the small D5 control. Three batches; each stops for the owner's review.

  | Batch | Items |
  |---|---|
  | A: reading pages | 1. Title opening, quiet reading area, small closing mark (verse untouched). 2. Read Next after the ending, before reactions and comments: next chapter, next work in the series or collection, up to two others of the same form; never drafts, unpublished or Trash; protected works catalogue-only; never "unread". 3. Intermediate chapters: navigation only. 4. D4 reactions: ❤️ loved, 💔 heartbreaking, 🤔 thought-provoking, ✨ beautiful, 🥹 emotional, with counts and accessible names; ids and data unchanged. 5. Compact comments; the guest prompt only when a guest tries to react or comment. 6. Translation links, distinct from the site language switch. 7. Day-month-year Nepali dates on every reader page. 8. D5 completion (ongoing, complete, not set): migration, pgTAP and security review prepared separately, with a minimal admin control; not applied; until applied, today's ending placement and no label; pages work before and after |
  | B: browsing pages | 9. Poetry list openings (one or two authored lines; never protected text). 10. Series and collection pages: cover, the author's description, numbered order, Start reading. 11. Cards: real covers; no title shown twice. 12. Phone search filters: one sideways-scrolling row per group, keyboard and screen-reader usable, a visible hint |
  | C: manga, PDF, About | 13. Manga and PDF: page first, compact controls, every function kept; disclosures on narrow screens; a PDF cover never pushes the reader far down. 14. About at `/ne/about` and `/en/about`: labelled placeholders only, noindex and out of the sitemap |

  **Scope comparison (specimens, D1–D12, `docs/design` including
  `Open_Decisions_2026-12-17.md`):**
  - **Agrees with the newest owner decisions:** the ending order (text, closing mark, Read Next,
    reactions, comments, Explore and Search) intentionally replaces the specimens' order, which
    put reactions and comments before "Continue reading". D4 is the reaction emoji only; the
    closing mark is separate. The Batch B and C items are all listed there.
  - **D12 kept:** work titles stay 44 px desktop and 30 px phones; prose stays 21/18 px (Nepali
    22/19) on a 40 rem measure. The "more generous title opening" is spacing, order and the
    accent rule, not larger type.
  - **Today's placement (before D5 is applied):** reactions and comments are on the work page;
    chapter pages already have reading navigation only, so item 3 needs no move.
  - **D8:** the About route (Batch C) is a labelled placeholder, noindex and out of the sitemap;
    the footer item stays unlinked until the owner's text exists.
  - **Read Next** reuses the cached catalogue and the existing collection neighbours; no
    reading-history tracking and no "unread" claims (master reference).
  - **No dependency is needed** for any item.
  - **Decision for the owner (not built):** after D5 is applied, where engagement goes on an
    *ongoing* or *not set* chaptered work. The master reference says "no engagement on the
    manga landing"; the owner's rule keeps today's placement (the work page). Until the owner
    decides, Batch A keeps today's placement for anything not marked complete, so no reactions
    or comments become unreachable.
- **P7-5 Batch A done for review (2026-12-17):** PR #18 (draft, `design/p7-5-reading`), code
  9b30b95; report `docs/status/2026-12-17-phase-7-p7-5-batch-a-report.md`. Migration 18 (D5)
  prepared, pgTAP 180, security review `docs/security/migration-18-review.md`; not applied.
  Required checks green except Firefox (finding 7 at C2, and a new flaky Firefox crash in
  the E2E job). A cosmetic fix (fed3994) waits for the next push. Batches B and C wait for the
  owner's approval.
- **Owner's Batch A review (2026-12-17): Batch A pending final acceptance; limited corrections
  authorised.** Decisions:
  - **D5 placement confirmed:** a complete chaptered work has its ending, Read next, reactions
    and comments on the final chapter; ongoing or not set keeps them on the work's page;
    intermediate chapters carry navigation only; standalone works keep their ending; never
    two engagement sections for one work; behaviour before the migration unchanged.
  - **Comments:** the guest field and the readers' form go above the comments. Order:
    literary ending, closing mark, Read next, reactions, write a comment, the comments. The
    guest prompt stays interaction-based.
  - **Dates:** "16 Dec 2026" and "१६ डिसेम्बर २०२६" on every reader-facing surface.
  - **Read next:** each work offered once when it is in several series or collections (each
    keeps its link to all its works); series and collection names keep the author's letter
    case, never capitals.
  - **Screenshots:** the existing design-review-batch upload (about 4 MB, kept 2 days, same
    300 MB check) is approved for the corrected pages; no other upload. Evidence is saved in
    the Batch A review folder on the owner's laptop.
  - **Baseline:** between 3dc40d4 and the accepted 49a96db only the Author Studio editor
    changed (`src/features/editor/LiteraryEditor.tsx`; verified with `git diff --stat`), so
    the existing "before" screenshots stand.
  - **Performance:** exact bytes measured in GitHub Actions (or one local build at a time),
    never by raising a limit.
  - **Firefox:** finding 7 stays open; the admin sign-in scan crash is tracked separately
    (`docs/security/phase-5-review.md`, finding 11).
- **P7-5 Batch A accepted by the owner (2026-12-17)** (code dd1e92f, report 1d73f69). Firefox
  findings 7 and 11 stay open, not passed; both are investigated in Phase 8 (option a).
  Migrations 17 and 18 stay unapplied; the Nepali wording stays pending the owner's review.
- **Batch B authorised (2026-12-17); Batch C not.** Reuse P7-4 and change only what is
  missing:
  1. poetry list: one or two authored lines (the excerpt's, else the first stanza's), exactly
     as written; never protected text;
  2. series and collection pages: cover, description, numbered order, Start reading; empty
     parts hidden;
  3. cards: real covers, no title shown twice;
  4. search on phones: one sideways row per filter group, with a hint; the selected filter
     always in view.

  No script on work or chapter pages; exact bytes compared with Batch A.
  - **Storage:** artifact 17005754911 (design-review, 3dc40d4) deleted with the owner's
    approval, after its ID, name, commit and SHA-256 (953e639d…de1d, equal to the evidence
    zip) were confirmed. No other artifact was deleted.
- **Owner's Batch B decisions (2026-12-17):**
  - **Collection covers: option (c).** Collections keep the designed typographic covers for
    now. Showing an author-chosen collection cover needs a narrow database function and a
    cover picker in the collection editor (option a). This is recorded as a later idea, not
    authorised.
  - **Protected poems in the poetry list:** show the author's public description when one was
    written; never any of the poem.
  - Batch B is not accepted yet; Batch C is not authorised.
- **P7-5 Batch B accepted by the owner (2026-12-17)** (code 51884bf, tests c95ae02, report
  bb1c959). Firefox findings 7 and 11 stay open for Phase 8; migrations 17 and 18 stay
  unapplied.
- **One small change before Batch C (owner, 2026-12-17):**
  1. **New ending order** (replaces Batch A's), on poems and other single works, the main page
     of chaptered stories and a completed story's final chapter:
     1. the text or chapter list, with the closing mark where it exists now;
     2. reactions;
     3. comments;
     4. Read next (next and previous, and "All works in …");
     5. more of the same form;
     6. all of this form, and Search all works.

     The chapter placement (D5) and chapter navigation are unchanged.
  2. **Comments:**
     - the writing box first, then the comments, newest first;
     - the newest 3 with their replies, and the rest behind "Show all comments" with the
       total, hidden at 3 or fewer;
     - replies under their comment, oldest first;
     - native HTML where possible;
     - a reader's own new comment, reply or edit shown at once;
     - load the newest comments, not the oldest 300, without losing a visible reply's parent.
  3. **Limits:** work pages keep their JavaScript limit (about 532 B left); if it does not fit,
     stop and give options. No migration, dependency, or moderation, sign-in or
     protected-work change.
  4. **Done for review (2026-12-17):** code 17e3525, final head 88bc36f; report
     `docs/status/2026-12-17-phase-7-p7-5-ending-comments-report.md`.
  5. **Accepted by the owner (2026-12-17)** (code 17e3525, final commit 88bc36f, report
     d1a8544). Firefox findings 7 and 11 and OI-28 stay open; migrations 17 and 18 stay
     unapplied. Owner's decisions:
     - **Pictures:** nothing deleted and no separate rerun; the ending and comments pages are
       included in Batch C's design review and saved on the owner's laptop.
     - **"Show all comments"** keeps its label when open.
     - **Nepali strings** `Comments.showAll` and `Comments.olderNotShown` may be used now; they
       stay on the list for the owner's final wording review.
     - **OI-28:** the smallest test change only. Save requests are blocked for the whole browser
       context from the moment it goes offline and unblocked before the reopened tab must save;
       the check itself is kept; the editor is not changed.
- **P7-5 Batch C authorised (owner, 2026-12-17; items 13 and 14):**
  - **Manga and PDF readers:** the page comes first; compact controls, the secondary ones behind
    a disclosure on narrow screens. Every function is kept: page, direction, layout, zoom,
    theme, keyboard, swipe, saved place, alt text, and PDF download only where the owner allows
    it. A cover must not push a PDF reader far down the page. The known dark-theme speech
    bubble finding is checked and fixed only if the artwork is not changed; otherwise options.
    Protected-work rules, the manga sandbox and private originals are unchanged; pdf.js stays
    out of first-load files.
  - **About:** `/ne/about` and `/en/about` with clearly labelled placeholders only (no
    biography); noindex, not in the sitemap, not linked from the footer until the owner
    provides the text.
  - **Limits:** no migration, dependency, raised limit, Author Studio redesign, merge,
    deployment or deletion; no script added to text work or chapter pages; interaction polish
    comes later.
  - **Tests:** compare with the current pages first and change only what is needed; phone and
    desktop, both languages and themes, keyboard, touch, 320 px and accessibility; format,
    lint, typecheck, unit and targeted browser checks before the push. One push, with the held
    report commit, once older artifacts have expired and storage allows the pictures (after
    2026-12-18 00:36 UTC). Exact JavaScript bytes and before/after pictures in the report, then
    stop for the owner's review.
  - **Manga reader fixes before the push (owner, 2026-12-17; replaces any earlier manga-fix
    message), found with imported HTML pages 1,200–1,600 px tall in a 487 px window:**
    - side arrows reachable along the whole page at every zoom, never covering the artwork;
      Previous/Next page buttons after the page in reading order, the next chapter on the last
      page;
    - every page turn shows the top of the new page with the counter; no jump on opening or
      when settings change;
    - Light, Dark and As the device correct whatever the site's theme; the artwork keeps its
      colours;
    - zoom scales the whole page evenly without reflow, keeping the place in view: 50%, 75%,
      100% and the larger steps; the percentage button returns to 100%; the same steps for
      buttons, keys, pinch, image and PDF pages; centred when smaller, reachable when larger.
  - **Final reader changes (owner, 2026-12-17):**
    - **Full screen:** real full screen as it is; where it is missing, refused or has not started
      within a short time, the reader fills the browser window (page behind not scrolling). The
      same button and Escape close it; page, zoom, theme, place, focus and screen-reader
      behaviour kept; never both when real full screen starts late.
    - **Where a chapter opens:** Previous/Next chapter links and the way on after the last page
      open a manga chapter at page 1; a finished chapter opens at page 1 from the chapter list;
      an unfinished one keeps its place (chapter list, Continue reading, refresh); a direct page
      link still works; text chapters unchanged, no script.
    - **The owner's artwork:** the cut "J"/"j" letters and the grey band around the page number
      are taken to be in the original file and stay as they are; no check and no fix.
    - Left to right stays the default for new and existing works unless the owner sets a work
      otherwise; saved works unchanged.
  - **Independent review concerns A–F (owner's reconciliation message, 2026-12-17, section 4):**
    checked within Batch C. A (late full-screen answer), B (clean-up on leaving), C (scroll
    layout jumps) and E (tall PDF covers) were genuine and are fixed with tests; D (finished
    chapter rule) explained, unchanged, for the owner; F (PDF blocking time) open.
  - **Batch C done for review (2026-12-18):** head 39cd2b1; report
    `docs/status/2026-12-18-phase-7-p7-5-batch-c-report.md`.
  - **Batch C accepted by the owner (2026-12-18)** within its authorised scope (code 39cd2b1,
    report 7f84aa6). Decisions:
    - **Concern D (P7-6 item):** the completion rule stays as it is for now. In P7-6, propose
      (before implementing) completion on unusually tall final manga pages: when the whole final
      page fits on screen, showing it may count; when it is taller than the screen, consider
      requiring its bottom to be visible; leaving halfway keeps the chapter unfinished; review the
      two-page and scroll layouts; keep direct links, Continue reading, refresh and saved
      settings; review the effect on estimated-read analytics. No change to the rule or to
      analytics now.
    - **Part-list test race:** the smallest test-only fix (wait for the stored order; the same
      assertion and order) goes with the next authorised code push; no push of its own; no change
      to the editor, administration, publishing or database.
    - **Temporary branch** `diag/p75-batch-c-249fffb`: kept for a later housekeeping review.
    - **Open:** Firefox findings 7 and 11, OI-28, concern F, physical-device checks,
      screen-reader listening, hosted verification and the other release gates. Migrations 17
      and 18 unapplied.
  - **Next (owner, 2026-12-18):** the master reconciliation, a documentation and planning
    milestone (the owner's private 26-section brief, kept locally), after the owner's
    additional reader-facing audit and phase-by-phase planning instructions. No interaction-polish
    implementation before it is done and the next phase is approved.
  - **P7-5 D master reconciliation done for review (2026-12-18):**
    `docs/plans/master-project-checklist.md` is now the authoritative record of the remaining
    work (working roadmap P7-5 E to P7-8 B, register IDs, owner decisions OD-06 to OD-22).
    Confirmed by code inspection: AUTH-01 (registration ignores the return address) and AUTH-03
    (D7 wrong-email correction missing). Next proposed: P7-5 E interaction polish.
  - **P7-5 D accepted by the owner 2026-12-18**, with documentation clarifications (checklist
    status consistency; the private brief kept on the owner's laptop and never published). The
    owner approved scheduling AUTH-01 and AUTH-03 together at the start of P7-6 B (P7-7 A
    verifies). **P7-5 E proposed** (`docs/plans/p7-5-e-interaction-polish-proposal.md`), awaiting
    approval with decisions OD-06 (link hover) and OD-13 (search introduction).
  - **P7-5 E approved 2026-12-18**; E1 done for review (9d9d720).
  - **E1 accepted by the owner 2026-12-18, conditionally; conditions met:**
    - the review's hover findings fixed (1c869e4): account links, the 404 link, one mark on the
      current header link;
    - OI-S3 reproduced and settled as a check-timing race with a test-only fix (2675ce6);
    - the missing evidence records added;
    - E1 report section 10.
  - **E2 authorised** in the same message (the returning header on the listing pages only).
  - **E2 JavaScript exception (owner, 2026-12-18), for E2 only.**
    - **What is allowed:** every non-listing page, reading pages included, may download about
      273 B more, the loader that the prefetched listing-page chunks now carry.
    - **Conditions:**
      - header prefetching is kept;
      - the behaviour is never downloaded or run on excluded pages, client-side navigation
        included;
      - those pages' own scripts stay byte-identical, with no added listeners or observers;
      - limits unchanged, measured by the same method;
      - CI breaks the total down on real work and chapter pages;
      - stop if the increase is materially larger.
    - **Not a precedent:** the remaining headroom is a constraint for E3 planning, which must
      show how the phone menu and the search panel stay within the existing limits. The
      exception authorises no further increase.
    - E3 is not started.
  - **E2 accepted by the owner 2026-12-18** (corrective push 8c6a405, corrections report
    05a532d; K1, K2 and the closure of OI-S3 accepted). The Windows WebKit keyboard discrepancy
    (returning-header test 11–12 fails under local Windows WebKit, passes in CI's WebKit) stays
    documented for targeted verification in E3.
  - **E3 authorised in full (owner, 2026-12-18)**, with the header decision below. Measured E2
    figures are the E3 baseline: work 164,085 B, chapter 164,066 B, listing 161,711 B (limit
    164,351 B; headroom 266/285 B). The 273 B exception was E2's only; no added script on text
    reading pages. Efficient workflow from now on: compatible features together, one
    consolidated report, representative pictures only.
  - **Header decision (owner, 2026-12-18, supersedes every earlier phone-header rearrangement):**
    the existing header stays exactly as built in P7-3. Phone order: **Logo · Search icon · Menu icon
    · ने / EN · Theme icon · Account icon**, all directly in the header; desktop keeps its accepted
    layout (the compact search pill is the one approved change). The theme and account controls are
    **never** moved into or duplicated in the menu; the header is never rearranged to match an
    earlier mockup. Only spacing adjustments that prevent clipping, overlap or accessibility problems
    are allowed.
  - **Desktop search decision update (owner, 2026-12-18, during E3; supersedes the search panel of
    SEARCH-08):** no popover. The desktop Search pill and the phone's search icon behave the same:
    both open the search page directly. The redesigned search page, its filters, results, recent
    works and active states are kept; only the popover implementation is removed.
- **P7-5 F authorised (owner, 2026-12-25), one milestone, one push, one review:** story and manga
  opening pages with Start, Continue and restart; chapter sidebar and phone chapter list; reading
  times; collection membership, total time, up to two other collections, Explore all and the phone
  shelf. Manga chapter pictures wait for a separately approved migration; the footer between manga
  chapters is compact (logo, tagline, Back to top, copyright), the completed work's ending stays.
  No migration, dependency, raised limit or script on reading pages. Report:
  `docs/status/2026-12-25-phase-7-p7-5-f-report.md`.
- **P7-6 A authorised (owner, 2026-12-25), one milestone, one implementation push, one review**,
  after PR #19 was squash-merged into `develop` (edd1aaf):
  - OD-07: one page on computers and tablets; phones scroll image and HTML manga; PDFs one page on
    every device; an explicit choice always wins.
  - OD-08: a chapter is finished when the bottom of its last page has genuinely been on screen;
    separate from the author's completion status; analytics stays inactive.
  - Also: layout and theme carried between a manga's chapters, a discreet page number with the way
    to the controls, PDF drawing and memory, the 1:4 cover, blocking time (200 ms target kept).
  - No hosted migration, dependency, raised limit, weakened test, deployment or branch deletion.
    No P7-6 B. Report: `docs/status/2026-12-25-phase-7-p7-6-a-report.md`.
- **P7-6 A accepted and P7-6 B authorised (owner, 2026-12-25).** Decisions:
  1. Only an affected signed-in reader is told "Your previous access has ended. Enter the current
     access key to continue reading." Never why.
  2. After confirming the email, a reader goes straight to the work or chapter they came from, at
     the key form where one is needed. Return addresses are strictly checked; a key is never in an
     address.
  3. "Use a different email": name and email kept, password cleared, the same answer for everyone.
  4. The approved Phase 7 design on every protected-work screen, with show/hide on the key.
  5. The protected-content leak checks repeated in both languages.
  - No new dependency or migration; migrations 17 and 18 unapplied; no merge or deployment. No push
    before the scheduled Backup succeeds and storage headroom is checked; eb62995 goes with it.
    Stop for acceptance before P7-6 C. Report: `docs/status/2026-12-25-phase-7-p7-6-b-report.md`.
- **P7-6 B accepted for development progression (owner, 2026-12-26), with finding 13 open.** Not production
  release approval. Decisions:
  1. Findings 7 and 13: the reload workaround may be investigated; the original failing steps stay as
     separate diagnostic tests; no assertion removed, no check weakened, no failure hidden; workaround and
     root cause are kept apart. Findings 7, 11, 12 and 13 stay open until verified and resolved.
  2. Manual testing in a normal Firefox before launch includes unlocking a protected work and
     accessibility interactions.
  3. COVER-01, COVER-02 and COVER-03 next, locally; report before the next push and before P7-6 C.
  4. The Firefox retention and 200 MB limit proposals wait for separate approval.
  - Report: `docs/status/2026-12-26-cover-fixes-report.md`.
- **COVER-01 to COVER-03 accepted for functional completion and development progression (owner,
  2026-12-26).** Decisions:
  1. The visual acceptance of the home page's cover proportions stays open. The 16:10 tiles stay for now; a
     comparison with 4:3 is recorded for P7-8 (audit section 6).
  2. OI-S10 is corrected as a test-only change with every assertion kept. It goes with the next approved push,
     together with 1808a36 and c709d9c; no separate push.
  3. Findings 7, 11, 12 and 13 stay open; the diagnostic correction still needs CI.
  4. **Before P7-6 C: a complete design and implementation audit**
     (`docs/plans/phase-7-design-audit-2026-12-26.md`). The owner and their technical lead design and approve
     the remaining interfaces before implementation. No P7-6 C, push, merge, deployment or migration.
- **Audit reviewed (owner, 2026-12-26).** Decisions:
  1. **P7-6 C = reader-facing system screens:** 404, general error pages, loading states, confirmation
     dialogs, offline and reconnection messages, visual review of the protected-work screens.
  2. Print layouts (O12) are deferred until after V1.
  3. P7-7 A to P7-8 B stay as in the audit, section 5.1.
  4. The owner and their technical lead design the remaining interfaces. Claude redesigns and builds none of
     them until approved designs are given. Rules and references: `phase-7-mockup-brief.md`.
  5. The unpushed commits wait for the next authorised push; findings and release gates stay open.
- **Remaining Phase 7 authorised as a whole (owner, 2026-12-26; replaces point 4 above).** Claude designs,
  builds, tests and refines P7-6 C, P7-7 A to F and P7-8 A in the approved identity, without a stop after each
  batch, and prepares P7-8 B. Conditions:
  - **Decided with it:** keep the email after a failed sign-in, clear passwords (OD-09); resend where safely
    supported (AUTH-04); only currently valid protected works in the account (OD-10); comment avatars without
    exposing account numbers where possible (COMMENT-06); Studio layouts by Claude (OD-11); cover and media
    improvements in the editor and the library (STUDIO-13); tile proportions by Claude's judgement (HOME-10);
    offline feedback beside the action; no added script on public reading pages.
  - **Pushes, draft PRs, CI runs and manual Backups** under the push rule (Backup less than 24 hours old,
    originals covered, storage below 300 MB with headroom).
  - **Not authorised:** applying any migration, production data changes, deleting works, media, backups or
    artifacts, merging, deployment, spending, Phase 8 work, post-V1 features, declaring artistic acceptance.
  - Live state: `phase-7-progress.md`.
- **D3, D5, D9 and D10 approved in functional scope.** The answers to Q1–Q12 are in
  `phase-7-feature-proposals.md` section 2. Migration files are prepared and tested within their
  milestones. Applying a migration to the hosted database needs separate owner approval,
  reviewed SQL, security verification and a verified Backup.
- **Author Studio is restored to the implementation scope (P7-7):**
  - dashboard, works management, editor, distraction-free writing, media, collections,
    comments, and the presentation of analytics;
  - all existing functionality and the draft-safety guarantees are preserved;
  - reader-facing work keeps priority.
- **Not affected by this acceptance:**
  - Firefox finding 7, the intermittent manga sandbox finding and every pre-launch gate stay
    open;
  - this is not production release approval;
  - temporary branding stays until the owner supplies the logo, the signature and the name.

**Reactions and comments (owner, 2026-12-27, P7-8 A).** Three messages, one refinement:

1. Redesign after three approved pictures: totals line, Like and Comment toolbar, floating choice, one reaction per
   reader and work, one line to write in, clean comments, guests through the existing prompt.
2. Who reacted: the totals open a list with filters, for signed-in readers with access only; a notice before reacting;
   earlier reactions are not named without separate approval; no visible heading; no profile links. The browser's own
   "Please fill out this field" popup is removed from comments and replies.
3. Once chosen, only the emoji and the arrow are shown; the name stays for screen readers.

Not authorised with it: applying migrations, touching existing reactions or comments, merging, deployment, Phase 8.

**P7-8 B begun (owner, 2026-12-27).** The P7-8 A report is acknowledged. Protected works is visually reviewed and
approved. The covers stay 4:3 for the review. The owner reviews the reader-facing pages on the local site and gives
consolidated feedback; no design change before that. Artistic acceptance is not granted yet.

**One colour feedback for the whole site (owner, 2026-12-28, during P7-8 B; POL-09).** Links, clickable titles and
icons turn scarlet on hover, touch and press, like the theme and language controls, in 150 ms; standalone links have
no line, at rest or on hover; links inside sentences keep one; no movement, no stuck colour on touch screens. It
replaces OD-06 (hover underline). Buttons, destructive actions, disabled and selected states, form controls and the
emoji reactions stay as they are. A targeted refinement: no redesign, no feature, no migration, no Phase 8.

**Gauruh, the owner's branding (owner, 2026-12-28, during P7-8 B; BRAND-01, D2 and D8 decided).** The name Gauruh and
the author Gaurab Subedi, in English letters in both languages; the owner's three original logo files, used as they are;
favicon; tab titles; the two-group footer with configurable social icons; About; Contact with private delivery; search
wording; sharing cards; bilingual account emails; loading, missing, error and offline screens. The written decisions and
nine reference pictures are the owner's package (kept on the owner's computer). Exact measurements are followed;
everything else uses the approved Phase 7 design. The Author Studio is unchanged. Work stays local: no push, merge,
deployment, migration, provider setting or real email, and P7-8 B continues until the owner's artistic acceptance.

**Four batches (owner, 2026-12-28, during P7-8 B).** One request in four parts, built locally one after another:
1 design and consistency, 2 privacy, terms, analytics and retention, 3 moderation and notifications, 4 help and support.
Parts 2 to 4 go beyond the first scope of Phase 7 and are recorded separately (checklist section 3.17; report
`docs/status/2026-12-28-four-batches-report.md`). Decisions of part 1:

1. The returning header is on every reader page (HDR-02). It replaces "only on listing pages" of P7-5 E2.
2. The proposed compact footer is cancelled; there is one footer, as it is.
3. Bright scarlet `#FF0018` for everything interactive; where it is not readable, the closest red that is (DESIGN.md, 7).
4. One typography on every page (DESIGN.md, 3).
5. "Reject all" / "सबै अस्वीकार गर्नुहोस्" replaces "Essential only". The 0.6 to 0.8 KB of the cookie choice on reading
   pages is approved as an exception for that alone.

Not authorised: push, merge, deployment, remote migrations, real email, destructive clean-up, Phase 8, acceptance.

**Decisions after the four batches (owner, 2026-12-29).** Report: `docs/status/2026-12-29-second-round-report.md`.

1. The +1.2 KB of script on reading pages is approved as a specific exception for the four batches. The limits stay, no
   unrelated script is added, and the exception is no precedent.
2. Headings in the normal weight on every reader page. The reading typography is unchanged.
3. Open help requests: 30 days reminder, 60 review, 90 closing decision by the administrator, never closed by time alone.
   The 12 months count from the final closure. Retention stays switched off against real data.
4. A consolidated review of wording, policies and design (`docs/status/2026-12-29-consolidated-review.md`). Artistic and
   legal acceptance stay with the owner.

**Final artistic approval (owner, 2027-01-01).** Master checklist 3.20. The look, the typography, the colours, the
layouts, the account screens, both themes and the English and Nepali wording of V1 are approved, with the About sentence,
the two late-deletion messages and the wording of Privacy Policy section 6. The Author Studio gets the Gauruh name, the
original smile logo and the favicon (D2 is closed). V1 is frozen; creative additions belong to V1.1. One sixth push for
testing only. Final technical acceptance stays open until the GitHub results and Codex's independent review.

## 10. Decisions for the owner (as presented; see 9a and 9b for the outcome)

**Recommendations come first.** The impact column uses the same terms as section 5:
**CSS** (styling only), **logic** (app behaviour, no database change), **feature** (new data,
route or migration, which needs its own plan and approval).

| # | Decision | Options (recommendation first) | Implementation implications |
|---|---|---|---|
| D1 | English typeface | **Gelasio** · current Playfair and Lora · Georgia only | **Gelasio:** CSS and `src/styles/fonts.ts`; replaces two families with one; bytes measured in the design-review run; metric fallback configured (O5). **Current:** no font work. **Georgia only:** saves the Latin font bytes, but Android and Linux readers get a different serif |
| D2 | Site name, mark and signature asset | Owner supplies the original smiley and signature files; until then the placeholder ring | Owner-provided SVG (preferred) or PNG, self-hosted. CSS and markup only. The name goes into `{{SITE_NAME}}`, metadata, social images and the email templates (Phase 8). **Claude draws nothing** |
| D3 | Homepage favourites | **Hide until a separately approved feature** · approve a favourites feature | **Feature:** a table or column (migration with RLS and pgTAP), an ordered list, an admin screen (Author Studio reference), and never a draft or protected text. Own plan, security review, owner-applied migration. **Hidden:** CSS and markup only |
| D4 | Reaction emoji mapping | **❤️ loved · 💔 heartbreaking · 🤔 thought-provoking · ✨ beautiful · 🥹 emotional** · another mapping | Presentation only. Enum and data unchanged; accessible names come from the existing labels, and the Nepali labels go to the wording review. Emoji glyphs differ by platform (system emoji fonts) |
| D5 | Completion status for chaptered works and manga | **Keep today's engagement placement until a completion feature is approved** · approve a "complete / ongoing" flag | **Feature:** a column on `works` (migration), an admin control, and the engagement moved to the final chapter only when complete; existing reactions and comments stay on the work, with no data move. Without it, Phase 7 changes only the style |
| D6 | Artwork in dark mode (O14) | **Unchanged** · 92% brightness · 1 px frame | CSS only; applies to figures and covers, never to manga or PDF pages. Shown side by side on the system sheet |
| D7 | Sign-up "use a different email" | **Client-side return to the form, email kept, password cleared** · also a resend action | **Logic** in the sign-up island only; the anti-enumeration message is unchanged. Resend: only through the existing Supabase auth call with its rate limits; otherwise not offered |
| D8 | Footer About/Contact/Privacy/Terms | **Unlinked until the owner provides the text** · approve the pages | **Feature:** four static localised routes, the owner's own text (no invented policy), sitemap entries. Unlinked: markup only |
| D9 | Collections index ("Explore all collections") | **Omit the link** · approve an index route | **Feature:** a new listing route that reuses the collection queries, plus sitemap and cache tags |
| D10 | Search form filters | **Approve as logic within the existing engine** · keep `q` only | **Logic:** a validated `form` parameter (zod), filtering the same metadata index, plus Unicode and ranking tests. No logging, no history, no body text |
| D11 | Interface wording, both languages | The specimen's English and Nepali strings go to the Nepali wording review (gate) | The strings move into `messages/{en,ne}.json` during implementation; `scripts/ne-review.mjs` regenerates the review file |
| D12 | Reading typography (owner's direction 2026-12-16: compact browsing, comfortable reading, independent desktop and mobile scales) | **B: prose 21 px on a 40 rem line (desktop), 18 px on phones** · A: 19 px on 46 rem (first run) · C: 22 px on 37 rem (closest to the reference). Work titles on reading pages: 44 px desktop (recommended) or the reference's 60 px | CSS tokens only (`--fs-prose`, `--prose-measure`, `--fs-work-title`), each with a phone and a desktop value. Verse always keeps the full column and its authored lines. Shown side by side on the `typography` specimen |

**What is not needed for any recommended option:** a new dependency, paid service, account or
architecture change. Three of the non-recommended options need a migration: D3 favourites, D5
completion, and D8 and D9 if approved as routes (no migration, but new routes).

## 11. P7-0 and P7-1 deliverables (this checkpoint)

- **Workflow** `.github/workflows/design-review.yml`, on `design/**` branches and on demand:
  - local stack, fabricated works only;
  - Chromium suite plus captures;
  - artifact `design-review`, containing `index.html` (a gallery to open offline),
    `summary.md`, and JPEGs at 390, 820, 1440 and 3440 px in both languages and both themes.
- **P7-0:** the current site:
  - empty states;
  - home and the four catalogues;
  - poem, story, chapter and essay;
  - a series;
  - a figure with a caption and translation links;
  - an image-only work;
  - the protected landing and the key form;
  - a PDF work;
  - manga reader, landing and catalogue;
  - search results and no results;
  - 404;
  - sign-in, sign-up and the reader account;
  - nine admin pages.
  - Each is recorded with its axe findings, overflow at 320 px and font bytes, plus lab
    measurements.
- **P7-1:** `/specimen`:
  - 19 page types in both languages and themes: home; poetry, stories, writings and manga
    catalogues; poem; story landing; chapter; writing with figure, note and translation line;
    image-only work; collection; manga landing; search (results and empty); protected; sign-in;
    account; 404; system sheet;
  - exists only in `DESIGN_SPECIMENS=1` builds, and `ci.yml` checks that a normal build has
    none;
  - server-rendered HTML, CSS and inline SVG, with no client JavaScript.
- **Reviewing the specimens:**
  1. **From CI (recommended, nothing to run locally):**
     - open the latest "Design review" run on GitHub (Actions → Design review);
     - download the `design-review` artifact (kept 14 days) and unzip it;
     - open `index.html` in a browser. It is an offline gallery: P7-1 specimens first, then the
       P7-0 current site; each page in both languages and themes at 390, 820, 1440 and 3440 px.
       Select an image to open it at full size.
     - `summary.md` lists axe findings, overflow, font bytes and lab timings.
  2. **Locally (optional; about 1 GB of RAM while running):**
     - stop the usual dev server first, as only one may run;
     - in **one** PowerShell window (the variable applies only to that window):
       `$env:DESIGN_SPECIMENS = "1"` and then `npm.cmd run dev`;
     - open `http://localhost:3000/specimen` (no language prefix) for the index of every page,
       language and theme;
     - `/ne/specimen` is always 404. If the browser still lands there, it remembered a redirect
       from a server started without the flag: use a private window or a hard reload
       (Ctrl+Shift+R);
     - the header's theme and language buttons switch between specimen pages;
     - resize the window, or use the browser's device toolbar, for mobile and tablet;
     - stop with Ctrl+C, then close PowerShell or run `Remove-Item Env:DESIGN_SPECIMENS`.
  - The specimens need no sign-in and no database; all content is fabricated.

Results of the run: `docs/status/2026-12-16-phase-7-p7-0-p7-1-review.md`.

## 12. Reference coverage

All 31 images of the owner's pack and the master reference were reviewed on 2026-12-16 (the
images are not committed). How each is reflected:

| Reference | In the P7-1 specimen | Notes and gaps |
|---|---|---|
| Palette and typography | System sheet, all pages | Accessible variants (section 3); Georgia-like → Gelasio (D1) |
| Poetry heading fragment | Catalogue headings | Bilingual pair, Devanagari secondary |
| Navigation and footer (Option C) | Every page | Mark is a placeholder (D2); footer pages unlinked (D8) |
| Avatar placement | Comments, account | **Gap:** the avatar in the header for a signed-in state is not shown (planned for P7-7) |
| Reactions and comments, guest prompt | Poem, writing, image-only endings | Guest prompt shown open on the writing page |
| Continue reading | Endings | Two works, then Explore all and Search |
| Homepage (desktop) | Home | Favourites marked as needing D3 |
| Poetry catalogue (earlier concept) | Poetry | Later rule applied: one latest work, then the index |
| Stories catalogue | Stories | Latest with artwork, book cards, collections |
| Writings catalogue | Writings | Latest with artwork at the end, two-column entries |
| Poem reading | Poem | Plus the translation line (FR-19) |
| Story chapter | Chapter | Sidebar on desktop, disclosure on mobile |
| Story landing (earlier concept) | Story | Later rule applied: no engagement on the landing |
| Writing reading (top and ending) | Writing | **Gap:** "From [collection]" under the byline and a "Part of a collection" box at the end are not in the specimen yet |
| Collection | Collection | Cover left, contents, more collections |
| Search with collection results | Search, search-empty | Form chips need D10 |
| Sign-in (mobile) | Sign-in | **Gap:** no sign-up specimen with the password rules yet (the reference has one) |
| Create account (desktop) | — | As above |
| Profile, privacy | Account | **Gap:** the reference's "Your *account*." heading, the avatar card and icons in the sidebar, and a sign-out item are simplified in the specimen |
| Protected (guest) | Protected | Lock motif in scarlet |
| Not found | Not found | **Gap:** the reference uses a small icon and "404"; the specimen's large numeral is to be aligned |
| Author Studio (seven images) | Not specified | **Paused** by the owner; considered for P7 scope only. Existing admin pages are in the P7-0 baseline. Favourites admin screen: D3. "Both" language option: not adopted (section 5) |
| Manga catalogue, reader, final chapter; PDF; dark, mobile and Nepali variants | Manga catalogue and landing; all pages in dark, mobile and Nepali | No reference image exists for these. Designed within the system, as the README instructs; **not claimed as approved**. The manga and PDF readers themselves are unchanged (P7-0 shows them) |

Display headings with one italic word ("Continue *reading*.", "Your *account*.", "Find
something *to read*.") are a recurring signature of the references. Specimen refinement
adds it in English only, since Devanagari has no italic.

The gaps above are specimen refinements, batched into one further design-review run after the
current results are reviewed, so the screenshot workflow is not re-run for each fix.

## 13. Milestones (after creative approval)

| Milestone | Content |
|---|---|
| P7-0 ✓, P7-1 ✓ | This checkpoint (direction approved 2026-12-16; formal acceptance pending final verification) |
| P7-2 Foundations | Tokens, the two type scales (D12), fonts (D1), icons, O1–O9 |
| P7-3 Shared chrome | Header, footer (D2, D8), buttons, cards, empty states (O11) |
| P7-4 Catalogues and home | Latest-work rule, catalogues, collection cards, home. The D9 index and the D10 filters only if separately authorised (no migration); D3 favourites only after its migration is approved and applied by the owner |
| P7-5 Reading | Poem, story, chapter, essay, figures (O14, O17, O18), translation line (O15), endings (D4). The D5 completion label and "The story ends here." only after its migration; until then, today's ending placement |
| P7-6 Manga, PDF, protected | Chrome only; reader functions untouched |
| P7-7 Reader accounts and Author Studio | Sign-in, sign-up (D7), account, avatar placement. Author Studio: dashboard (D3 favourites panel), works management, editor and distraction-free writing, media, collections, comments, analytics presentation; all functionality and draft safety preserved |
| P7-8 Acceptance | Full design-review run against P7-0; DESIGN.md "Approved"; owner's artistic approval |
| (Later) Author Studio | Only after the reader work is accepted and separately authorised |

**Every milestone:**
- axe clean in both themes and languages;
- width tests from 360 to 3440 px;
- verse golden tests;
- JavaScript ≤ 160 KB, fonts ≤ 205/230 KB, LCP ≤ 2.5 s and CLS ≤ 0.1;
- the protected-work, media, translation, privacy, analytics and search suites;
- coverage ≥ 80% lines;
- no new dependency.

Firefox finding 7 stays open and is reported as it is. **All Phase 8 release gates stay open.**
