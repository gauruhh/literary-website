# Master project checklist

**The single authoritative record of what is done, what remains and what waits for the owner.**
Created 2026-12-18 (P7-5 D, master reconciliation). Owner: the founder (sole author, creative
director, final decision-maker). Developer: Claude Code (sole developer). Independent reviewer
and planning consultant: Codex Desktop (owner, 2026-12-18; parallel development cancelled).

**Sources reconciled:** CLAUDE.md, AGENTS.md, REQUIREMENTS.md (FR-01–FR-29, NFR, SR), ROADMAP.md
(phases, OI register), ARCHITECTURE.md, DATABASE.md, DESIGN.md, TESTING.md,
`docs/plans/phase-7-plan.md` (sections 9a, 9b), `docs/plans/phase-7-feature-proposals.md`, the
owner's briefs (the private 26-section brief of 2026-12-17, kept on the owner's laptop, and the
P7-5 D instructions of 2026-12-18; both summarised in section 14), the phase reports in `docs/status/`, the
security reviews in `docs/security/`, `docs/i18n/ne-ui-review.md`, the local design references
(`docs/design/`, untracked: their decisions are recorded here in words, without images or
private material), the code and the tests.

**Rules for using it:**

- **Newest explicit owner decision wins.** Older decisions stay in their reports; section 11
  lists what was superseded.
- **Accepted work is preserved, not rebuilt.** It is regression-tested inside later milestones.
  It is reopened only for a genuine regression, a missing approved requirement, a newer owner
  decision, a security issue or a documented verification obligation.
- **One entry per underlying requirement.** Existing identifiers (FR, NFR, SR, OI, findings,
  D-decisions) are cross-referenced, not duplicated.
- **Statuses:** ACCEPTED · DESIGN ONLY (function exists; presentation remains) · PARTIAL ·
  MISSING · VERIFICATION ONLY · ACTIVATION PENDING · OWNER DECISION · OWNER CONTENT ·
  OPEN DEFECT · INVESTIGATION · DEFERRED · SUPERSEDED · OUTSIDE V1.
- **Priority:** P1 (blocks V1 or a reader journey) · P2 (V1, normal) · P3 (V1 polish or
  verification).
- **Updated at every milestone** (section 2.2, step 10). CLAUDE.md stays short and points here.

## 1. Current status (2026-12-18)

- **Phases 0–6:** functionally complete and accepted within their approved scope; every release
  gate stays open (section 9).
- **Phase 7:** P7-0 to P7-5 C accepted. **Current milestone: P7-5 D (this reconciliation).**
  **Next proposed: P7-5 E, interaction polish**, which waits for the owner's approval.
- **Hosted:** the dev Supabase project has migrations 1–16. Migrations 17 (favourites) and 18
  (completion) are written, tested in CI and security-reviewed, but **not applied**.
- **Not deployed.** No production project, domain, email provider or monitoring yet.

### 1.1 Accepted milestones and their evidence

| Milestone | Accepted | Evidence |
|---|---|---|
| Phase 0 planning (vision, requirements, architecture) | 2026-12-02 | REQUIREMENTS.md, ARCHITECTURE.md (stack and plan approved) |
| Phase 1 foundation (app shell, `/ne` `/en`, themes, CI) | 2026-12-02 | ROADMAP Phase 1 status |
| Phase 2 database and security (schema, RLS, MFA claims, admin protections) | 2026-12-03 | `docs/security/phase-2-review.md`; pgTAP in CI |
| Phase 3 Author dashboard (M1–M6: admin auth, editor, autosave, revisions, offline recovery, publishing, Trash, chapters, collections, media, PDF, image and HTML manga import, export) | 2026-12-07 | `docs/security/phase-3-review.md`, `docs/runbooks/m5-owner-acceptance.md` |
| Phase 4 public reading (catalogues, work and chapter pages, readers, collections, true 404) | 2026-12-10 | `docs/security/phase-4-review.md` |
| Phase 5 reader accounts, comments, reactions, moderation, protected works (C1–C7, FR-18) | 2026-12-13 | `docs/security/phase-5-review.md` (automated scope) |
| FR-22 basic search (catalogue fields, both languages) | 2026-12-13 | `docs/security/fr-22-search-review.md` |
| Phase 6 analytics (first-party, DNT/GPC, aggregates; inactive until hosting settings exist) | 2026-12-13 | `docs/security/phase-6-review.md` |
| Option B hosted restoration rehearsal | 2026-12-13 | `docs/status/2026-12-13-option-b-acceptance-report.md` (run 49093492525) |
| Phase 0–6 audit; OI-43 closed (2026-12-14) | 2026-12-13/14 | `docs/status/2026-12-13-phase-0-6-completion-audit.md`, `…-oi-43-content-integrity.md` |
| FR-07 image with caption and image-only works; FR-19 translation links (migration 16) | 2026-12-14 | `docs/status/2026-12-14-fr07-fr19-hosted-verification.md` |
| P7-0 baseline, P7-1 specimens | 2026-12-16 | ae2a67b; `docs/status/2026-12-16-phase-7-p7-0-p7-1-review.md` |
| P7-2 foundations (tokens, Gelasio with true italic, Noto Serif Devanagari, scales, icons) | 2026-12-16 | f6f20f7, report 4107a18 |
| P7-3 header, phone header, Option C footer, shared cards | 2026-12-16 | f67f0cc, report 6ebba96 |
| P7-4 home, catalogues, Collections & Series index, Recently published, search filters, real covers, favourites code | 2026-12-17 | 49a96db, report f2654e7 |
| P7-5 A reading pages (opening, closing mark, intermediate chapters, D4 emoji, D5 code, dates) | 2026-12-17 | dd1e92f, report 1d73f69 |
| P7-5 B poetry openings, collection pages, cards, phone search filter rows | 2026-12-17 | 51884bf, c95ae02, report bb1c959 |
| Ending order and newest-first comments | 2026-12-17 | 17e3525 / 88bc36f, report d1a8544 |
| P7-5 C manga and PDF readers, owner's reader fixes, About placeholders | 2026-12-18 | 39cd2b1, report 7f84aa6 |

**Corrections to the historical classification in the owner's 2026-12-18 list:** manga and PDF
reading were built in **Phase 3 M5** (with the importer) and presented publicly in Phase 4;
search (FR-22) was accepted **between Phase 5 and Phase 6**, not in Phase 6. Nothing else in that
list needed correcting.

## 2. Phase-by-phase roadmap and acceptance structure

### 2.1 Working roadmap (owner, 2026-12-18)

Official Phase 7 and 8 history is preserved; these are working subdivisions.

| Step | Scope | Status | Depends on |
|---|---|---|---|
| P7-5 D | Master reconciliation (this document) | **Current** | — |
| P7-5 E | Interaction polish: Part 1 small feedback; Part 2 returning header; Part 3 phone menu, desktop search panel, revised search page (section 3.7–3.10) | Next, awaits approval | OD-06 (underline) before Part 1 links |
| P7-5 F | Remaining reading functionality: chapter sidebar and phone chapter list, Start/Continue reading, reading times, collection membership and discovery, manga landing | Planned | OD-07 for manga default layout only if touched |
| P7-6 A | Manga and PDF refinements: completion on tall final pages (MANGA-03), PDF items, reader verification | Planned | OD-08 |
| P7-6 B | Protected publication presentation, unlocking states, safe return, protected media | Planned | **AUTH-01 return path** (do together or before) |
| P7-7 A | Authentication: sign-in, registration, return journey, D7 wrong-email correction, confirmation, password recovery | Planned | OD-09 |
| P7-7 B | Reader account: sections, avatar consistency, preferences, protected works, security, privacy | Planned | OD-10 |
| Reader checkpoint | Integrated reader-facing review before Author Studio | Planned | P7-5 E to P7-7 B |
| P7-7 C | Author dashboard | Planned | OD-11 (layouts approved first) |
| P7-7 D | Works management and new-work creation | Planned | OD-11 |
| P7-7 E | Writing editor and focus mode (incl. the toolbar band, STUDIO-12) | Planned | OD-11 |
| P7-7 F | Remaining Author Studio (collections, media, manga, PDF, moderation, analytics, Trash, admin sign-in and MFA presentation) | Planned | OD-11 |
| P7-8 A | Complete visual review of every template and state | Planned | all P7 |
| P7-8 B | Artistic acceptance (DESIGN.md "Approved") | Planned | P7-8 A |
| Phase 8 A | Final branding and owner content (may be supplied earlier) | Waiting for owner | section 8.2 |
| Phase 8 B | Migrations 17 and 18 (when approved), hosted verification | Planned | owner approvals, Backups |
| Phase 8 C | Security, privacy, recovery | Planned | — |
| Phase 8 D | Accessibility and performance acceptance, Firefox, devices | Planned | — |
| Phase 8 E | Production infrastructure and SEO | Planned | OD-16 to OD-20 |
| Phase 8 F | Final integrated verification with owner-approved real content | Planned | everything above |
| Phase 8 G | Owner launch approval (readiness report, costs) | Planned | 8 F |
| Phase 8 H | Authorised launch and 28-day monitoring | Planned | 8 G |

**Recommended changes to the owner's order (with reasons):**

1. **Move the registration return path (AUTH-01) into P7-6 B**, or fix it first in P7-7 A and do
   P7-7 A before P7-6 B. A protected work's "create account" journey cannot be accepted while
   registration forgets the work. It is a small, contained change (section 3.12).
2. **Do the D7 wrong-email correction (AUTH-03) in the same milestone as AUTH-01:** both change
   the registration form and its confirmation state, so one review and one test pass cover both.
3. **Migration 17 and 18 activation (Phase 8 B) can be brought forward individually** when the
   owner wants favourites or completion labels visible on the dev site for design review. Each
   needs its own approval and Backups (section 7).
4. Everything else keeps the owner's order.

### 2.2 Milestone rules (owner, 2026-12-18)

Before each implementation milestone, a short table: what exists, what was accepted, what is
missing, what will change, what stays untouched, the verification, the open owner decisions.

Every milestone has: (1) defined scope; (2) the requirements it serves; (3) boundaries;
(4) acceptance criteria; (5) test results; (6) visual evidence where relevant; (7) known
limitations; (8) an independent review opportunity (Codex); (9) owner acceptance; (10) this
checklist updated; (11) the next milestone named.

Within an authorised milestone, routine technical decisions are made without asking; meaningful
questions are grouped. Independent authorised work continues while a decision is pending. No
milestone for every small adjustment. Unrelated, previously acknowledged limitations are carried
forward openly. New security problems, literary-integrity failures and milestone-blocking defects
are resolved.

### 2.3 Standing verification rules

- **Laptop:** 8 GB RAM. One heavy build at a time, conservative browser workers, no lingering
  servers or watchers; authenticated and database tests run in CI (no local Docker, ADR-016).
- **Widths:** 320, 390, 487 (manga regression), 820, 1440 px and the existing ultra-wide width;
  short windows; 200% zoom. Both languages where applicable, both themes and the device theme,
  keyboard, touch, reduced motion, Chromium, Firefox and WebKit.
- **Emulation is not a device test:** physical phones (iPhone Safari, Android Chrome) are
  recorded separately.
- **Screen-reader listening:** NVDA (Windows), TalkBack (Android), VoiceOver (iPhone); automated
  axe never completes accessibility acceptance.
- **Budgets (enforced, never raised to pass):** first-load JS ≤ 160 KB (the check passes up to
  164,351 bytes, the rounded figure); fonts ≤ 205 KB, 230 KB on Nepali work pages; LCP ≤ 2.5 s;
  CLS ≤ 0.1. **Long-term objective:** JS ≤ 120 KB. **Reported, not enforced:** TBT 200 ms (OI-37).
  **INP ≤ 200 ms:** Phase 8 (NFR-01).
- **Text-reading pages get no added JavaScript** without separate owner approval. Last accepted:
  work 163,818–163,819 B, chapter 163,798–163,799 B (Batch C; chunk-by-chunk comparison not
  repeated).
- **Before an authorised push:** check artifact storage (300 MB CI cap, `scripts/ci/artifact-headroom.sh`),
  estimate the evidence size, keep permanent evidence locally under
  `..\Phase 7 design evidence` (never deleted or moved).
- **Fabricated, labelled placeholders only.** Real literary material needs separate authorisation
  and never enters public fixtures or CI evidence.

## 3. Reader-facing register

`Now` cites the code or acceptance evidence. `Done when` is the acceptance criterion.

### 3.1 Home (FR-01)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| HOME-00 | Four newest eligible works, browse by form, collections, responsive, empty states | ACCEPTED | P7-4 (`HomeCatalogue.tsx`) | Preserve; regression only | — | — | — |
| HOME-01 | Final website name | OWNER CONTENT | Placeholder "Untitled" (`src/config/site.ts`) | Name supplied, applied everywhere | 8 A | P1 | Yes (D2) |
| HOME-02 | Original smiley/logo | OWNER CONTENT | Dashed placeholder ring (`BrandMark.tsx`) | Owner's artwork, as supplied | 8 A | P1 | Yes |
| HOME-03 | Signature | OWNER CONTENT | None | Owner's signature where intended (footer) | 8 A | P2 | Yes |
| HOME-04 | Homepage introduction | OWNER CONTENT | Placeholder | Owner's wording, both languages | 8 A | P1 | Yes |
| HOME-05 | Favourites heading | OWNER CONTENT | Placeholder heading | Owner's wording | 8 A | P2 | Yes |
| HOME-06 | Three favourite works | OWNER CONTENT | Admin panel exists (`FavouritesPanel.tsx`) | Owner selects after migration 17 | 8 A | P2 | Yes |
| HOME-07 | Favourites hosted activation | ACTIVATION PENDING | Migration 17 unapplied | MIG-17 (section 7) | 8 B | P2 | Yes |
| HOME-08 | Returning header | MISSING | — | HDR-01 | P7-5 E | P2 | — |
| HOME-09 | Interaction polish | MISSING | — | POL-01 to POL-08 | P7-5 E | P2 | — |
| HOME-10 | Final responsive acceptance | VERIFICATION ONLY | Design review captures | P7-8 A | P7-8 | P3 | Yes |

### 3.2 Catalogues and Recently published

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| CAT-00 | Four catalogues: one latest feature, no duplicate, all eligible works listed, protected metadata only, real covers and fallback, poetry openings, ordering, empty states; Recently published with form filters | ACCEPTED | P7-4, P7-5 B (`FormPage.tsx`, `LatestPage.tsx`) | Preserve | — | — | — |
| CAT-01 | Completion labels on cards | ACTIVATION PENDING | Code exists (migration 18 fallback hides them) | After MIG-18: labels show for ongoing/complete only | 8 B | P2 | Yes |
| CAT-02 | Long titles, Nepali typography, phone layouts | VERIFICATION ONLY | Design review states | P7-8 A with long fabricated titles | P7-8 | P3 | — |

### 3.3 Collections and series (FR-21)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| COL-00 | Index, grouping by form, typographic covers (option c), description, count, Start reading, numbered owner order, locks, empty handling | ACCEPTED | P7-4, P7-5 B | Preserve | — | — | — |
| COL-01 | Total reading time where reliable | MISSING | Collection page shows count only | Sum of known times for text works; shown only when every listed work has a reliable estimate (no manga, images, PDFs or protected works guessed); otherwise omitted | P7-5 F | P3 | — |
| COL-02/03 | "More collections": up to two others, current excluded, hidden when none | MISSING | — | Two eligible collections, public metadata only, no empty section | P7-5 F | P3 | — |
| COL-04 | Explore all collections at the end | MISSING | Index exists (`/collections`) | Link at the collection page's end | P7-5 F | P3 | — |
| COL-05 | Phone bookshelf / compact covers | DESIGN ONLY | Collection cards exist | Swipeable shelf on phones per reference | P7-5 F | P3 | — |
| COL-06 | Previous/next works within a collection | ACCEPTED | Read next (`WorkEnding.tsx`, `uniqueNeighbours`) | Preserve | — | — | — |
| COL-07 | Membership near the work opening (quiet link) | MISSING | Membership shown only in Read next | One quiet line under the title: "In: <collection>" | P7-5 F | P2 | — |
| COL-08 | Works in several collections | PARTIAL | Read next offers each once | Opening line shows at most one or two, then "and N more" without clutter | P7-5 F | P3 | — |
| COL-09 | No collection-level comments or reactions | ACCEPTED (rule) | — | Keep | — | — | — |

### 3.4 Individual literary reading (FR-02, FR-04, FR-07, FR-17, FR-19)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| READ-00 | Poems, standalone stories, writings, essays, image-only works, figures, epigraphs, dedications, footnotes/sidenotes, section breaks, exact verse whitespace | ACCEPTED | Phases 3–4, FR-07, P7-5 A | Preserve; content-fidelity matrix (section 8.4) | — | — | — |
| READ-01 | Opening membership link | MISSING | See COL-07 | COL-07 | P7-5 F | P2 | — |
| READ-02 | Dates | ACCEPTED | "16 Dec 2026" / "१६ डिसेम्बर २०२६" everywhere (owner, Batch A review) | Keep; a long reading-page date only if the owner asks (OD-14) | — | — | Optional |
| READ-03 | Metadata line (form, language, time, chapters, images) | ACCEPTED | `ReadingHeader`, `facts` | Preserve | — | — | — |
| READ-04 | Reading time | ACCEPTED (works) | `estimateReadingMinutes` | Chapters: CHAPTER-05; calibration after V1 (OI-38) | — | — | — |
| READ-05 | Translation links | ACCEPTED | FR-19 | Preserve | — | — | — |
| READ-06/11 | Long-form layout, phone margins, line lengths | ACCEPTED | D12 (21/18 px, 40 rem) | P7-8 review | P7-8 | P3 | — |
| READ-10 | Mixed Nepali and English | VERIFICATION ONLY | `lang` on every container | Content matrix row; owner's eye | 8 F | P2 | Yes |

### 3.5 Chaptered stories: landing and chapters (FR-03)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| STORY-00 | Chapter list with parts, parent body kept, local resume | ACCEPTED | `WorkView.tsx`, `ResumeLink` | Preserve | — | — | — |
| STORY-01 | Prominent Start reading | PARTIAL | Only chapter links; no primary action | A primary "Start reading" to chapter 1 above the list | P7-5 F | P1 | — |
| STORY-02 | Continue reading hierarchy | PARTIAL | `ResumeLink` appears below the list | Returning readers see Continue first, Start reading secondary; no script added (the existing island only) | P7-5 F | P2 | — |
| STORY-03 | Restart without losing progress | PARTIAL | Chapter 1 link exists | Start from the beginning visible; saved place kept | P7-5 F | P3 | — |
| STORY-04 | Total reading time | MISSING | Chapter count only | Only when reliable (sum of chapter estimates) | P7-5 F | P3 | — |
| STORY-05/06/07 | Description, cover, count, ordered index | ACCEPTED | P7-5 A | Preserve | — | — | — |
| STORY-08 | Completion presentation | ACTIVATION PENDING | Code; migration 18 | After MIG-18; never inferred | 8 B | P2 | Yes |
| CHAPTER-00 | Number, title, parent link, text, previous / all chapters / next, local resume, no recommendations, D5 endings | ACCEPTED | `ChapterView.tsx` | Preserve | — | — | — |
| CHAPTER-01/02 | Desktop chapter sidebar, current chapter marked in scarlet | MISSING | — | Server-rendered sidebar on wide screens; current marked (scarlet + `aria-current`); prose width unchanged | P7-5 F | P1 | — |
| CHAPTER-03/04 | Phone expandable chapter list, direct selection | MISSING | — | Native `<details>` list, no script | P7-5 F | P1 | — |
| CHAPTER-05 | Chapter reading time | MISSING | Data availability per chapter to be confirmed | Shown only where an estimate exists | P7-5 F | P3 | — |
| CHAPTER-07 | Long titles, many chapters | VERIFICATION ONLY | — | Fabricated 60-chapter fixture | P7-5 F | P3 | — |
| CHAPTER-09 | Protected chapter confidentiality | ACCEPTED (security) | Phase 5 C7 | Re-verified in P7-6 B | P7-6 | P1 | — |
| CHAPTER-10 | **No added script on chapter pages** | Rule | 163,798–163,799 B | Byte comparison in P7-5 F | — | P1 | — |

### 3.6 Manga and PDF (FR-05, FR-11, FR-24–FR-28, SR-14)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| MANGA-00 | Reader: one/two pages, scroll, LTR default, RTL, saved settings, keys, swipe, pinch, 50–400% even zoom, arrows, page-turn position, bottom turns, next chapter, reader themes, real and fallback full screen, focus and scroll restoration, direct links, progress, image/PDF/HTML pages, sandbox, private originals | ACCEPTED | Batch C (39cd2b1) | Preserve; MANGA-04 keeps the regression tests | — | — | — |
| MANGA-LANDING-01/02 | Start / Continue reading | PARTIAL | Shared chaptered landing (chapter list, Continue) | Same as STORY-01/02 | P7-5 F | P2 | — |
| MANGA-LANDING-03/04 | Desktop cover-and-information layout; compact phone landing | DESIGN ONLY | Generic work landing | Reference layout (cover beside information; centred cover and full-width button on phones) | P7-5 F | P2 | — |
| MANGA-LANDING-05/06 | Chapter cards; safe thumbnails | MISSING | Text chapter list | Cards; thumbnails only from authorised public covers (chapter cover, FR-26), never protected panels, never invented | P7-5 F | P3 | — |
| MANGA-LANDING-07 | Chapter counts, completion | PARTIAL | Count shown; completion after MIG-18 | — | P7-5 F / 8 B | P3 | — |
| MANGA-LANDING-08 | Quieter intermediate-chapter footer | INVESTIGATION | Full site footer on chapter pages | Reference says no large footer in intermediate manga chapters; propose | P7-5 F | P3 | Yes |
| MANGA-01 | Physical-device check | VERIFICATION ONLY | Emulation only | iPhone and Android, tall pages, full screen, pinch | 8 D | P2 | — |
| MANGA-02 | Default layout on desktop and phones | OWNER DECISION | One page everywhere (saved choice wins) | OD-07; not the reading direction (LTR, settled) | P7-6 A | P3 | Yes |
| MANGA-03 | Completion on unusually tall final pages (concern D) | OWNER DECISION | Rule unchanged (owner, 2026-12-18) | Proposal first: page fits → shown counts; taller → bottom visible; leaving halfway stays unfinished; spreads and scroll reviewed; links, Continue, refresh, settings kept; analytics effect stated | P7-6 A | P2 | Yes |
| MANGA-04 | Regression coverage: full-screen races, history, position | ACCEPTED | `e2e-auth/manga-reader.spec.ts` | Keep running | — | — | — |
| MANGA-05 | J/j letters and grey band | Excluded (owner) | — | Never investigated or changed unless the owner asks | — | — | — |
| PDF-00 | Lazy pdf.js, page first, compact cover (≤ 12rem tall), fit, zoom, full screen, download only when allowed | ACCEPTED | Batch C | Preserve | — | — | — |
| PDF-01/02 | Hosted protected PDF; revocation and key change | VERIFICATION ONLY | Local stack only | Hosted check with a fabricated PDF (OI-40) | 8 B | P1 | — |
| PDF-03/04 | Range requests; private caching | ACCEPTED locally | `media.spec.ts` | Hosted re-check | 8 B | P2 | — |
| PDF-05 | Physical devices | VERIFICATION ONLY | — | With MANGA-01 | 8 D | P2 | — |
| PDF-06 | Artwork proportions and colour | VERIFICATION ONLY | Placeholder PDFs | Owner's real PDF in 8 F | 8 F | P2 | Yes |
| PDF-07 | Blocking time (concern F; 205 ms last, 148–307 ms range; 200 ms reported target) | INVESTIGATION | Reported only | Investigate cause in Phase 8 D; target not raised | 8 D | P3 | — |
| PDF-08 | Tall-cover test adequacy | PARTIAL | Test checks the cap (192 px), `object-fit` and the real cover's proportion; not an extreme cover image | Add a fabricated 1:4 cover upload in P7-6 A (test only) | P7-6 A | P3 | — |
| PDF-09 | pdf.js outside first-load bundles | ACCEPTED | `scripts/check-media-trace.mjs` | Preserve | — | — | — |

### 3.7 Phone navigation and menu (owner's first mockup)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| NAV-00 | Desktop header (logo, four forms, Search, ने/EN, theme, account/avatar); `<details>` menu that works without script, Escape, outside click | ACCEPTED | P7-3 (`SiteNav.tsx`) | Preserve | — | — | — |
| NAV-01 | Phone top bar: Logo · ने/EN · Search · Menu; theme and account move into the menu | PARTIAL | Today: logo, search, menu, ने/EN, theme, account | New order | P7-5 E (Part 3) | P2 | — |
| NAV-02 | Full-screen phone menu below the preview line: logo, close, large rows (कविता, कथा, लेखन, चित्रकथा, सङ्ग्रह र शृङ्खला), scarlet outline icons, thin separators, scarlet arrows, whole row actionable; bottom area with account/avatar and theme on a slightly different background | PARTIAL | Small `<details>` panel with the four forms | Built per reference; scroll lock, focus, Escape, focus return, position kept, no-script fallback, 320 px, reduced motion; no nested menus | P7-5 E (Part 3) | P2 | — |

### 3.8 Returning header

| ID | Item | Status | Remaining / done when | Phase | Pri |
|---|---|---|---|---|---|
| HDR-01 | Header slides away on scroll down, returns after a deliberate scroll up (threshold > 10 px, chosen and reported), 200 ms ease; preview line scrolls away; never hides with menu/search open or focus inside; never covers focus or anchors; overscroll handled; no flicker, layout shift or render per scroll event. **Only:** home, four catalogues, collections index and pages, Recently published, Search. **Excluded pages download none of its script** | MISSING | P7-5 E (Part 2) | P2 |

### 3.9 Search (FR-22; owner's second mockup)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| SEARCH-00 | Engine: catalogue metadata, Unicode, ranking, protected rules; no logging of queries | ACCEPTED | FR-22, `docs/security/fr-22-search-review.md` | Preserve | — | — | — |
| SEARCH-01 | Phone search opens the existing page (no overlay) | ACCEPTED (behaviour) | Icon links to `/search` | Keep; active scarlet icon on the search page | P7-5 E | P3 | — |
| SEARCH-02 | One rounded field: magnifier left, short placeholder never cut, clear button, round submit arrow inside with an accessible name; remove the separate large button | MISSING | Field plus a separate button | As listed | P7-5 E (Part 3) | P2 | — |
| SEARCH-03 | Remove the language row; search both languages; old `lang` links open without error | MISSING | Two filter rows (`show`, `lang`), accepted in P7-4 | `lang` ignored (or redirected without it); stated in the report | P7-5 E (Part 3) | P2 | — |
| SEARCH-04 | One sideways row All · Poetry · Stories · Writings · Manga · Collections, selected in view, query kept | ACCEPTED (row) | P7-5 B | Preserve | — | — | — |
| SEARCH-05 | Empty state: six newest of the chosen kind; "See all" only when more than six (All → Recently published; forms → their catalogue); Collections shows all | PARTIAL | Six newest exist | Add the conditional "See all" links | P7-5 E (Part 3) | P3 | — |
| SEARCH-06 | Results: compact rows, covers or form icons, time or chapters, thin separators, scarlet diagonal arrows, count, helpful no-results, less empty space, discreet collapsible tips | DESIGN ONLY | Result list exists | Per reference | P7-5 E (Part 3) | P3 | — |
| SEARCH-07 | Introduction, decorative line, Browse by form on the search page | OWNER DECISION | Present | Propose removals of duplication; nothing removed without approval | P7-5 E | P3 | Yes (OD-13) |
| SEARCH-08 | Desktop pill (cream, dark version, plain magnifier, "Search"/"खोज") opening a small panel: focused box, form and collection shortcuts, Escape, outside click, close, focus return; Enter opens the results page; GET-form and link fallback | MISSING | Text link with icon | As listed; no live results, history, popular searches or tracking | P7-5 E (Part 3) | P2 | — |
| SEARCH-09 | Heading "Find something to read." with italic emphasis | VERIFICATION ONLY | Present | Nepali in wording review | 8 A | P3 | Yes |

### 3.10 Interaction polish (Part 1)

| ID | Item | Status | Phase | Pri | Owner |
|---|---|---|---|---|---|
| POL-01 | Buttons and icons: hover, focus, pressed (scale 0.98), disabled, loading — consistent | PARTIAL (states exist unevenly) | P7-5 E | P2 | — |
| POL-02 | Cards and Read next: title accent, arrow 3 px, cover rise 2 px; no zoom, no new shadows | MISSING | P7-5 E | P3 | — |
| POL-03 | Link hover: thin animated scarlet underline vs colour-only | OWNER DECISION | P7-5 E | P2 | Yes (OD-06): show both before finalising |
| POL-04 | Footer: Option C kept; alignment, spacing, wrapping; logo tilt 4° on hover | DESIGN ONLY | P7-5 E | P3 | — |
| POL-05 | "Back to top" / "माथि जानुहोस्" plain footer link moving focus to the top; no floating button | MISSING | P7-5 E | P3 | — |
| POL-06 | Reaction acknowledgement on the tapped reaction only, never on load (300 ms exception recorded in DESIGN.md) | MISSING | P7-5 E | P3 | — |
| POL-07 | Hover only on real-hover devices; touch targets about 44 px where practical | PARTIAL | P7-5 E | P3 | — |
| POL-08 | Motion rules: ≤ 200 ms; reduced motion = none; no endless or scroll-linked animation; no page-wide theme fade | Rule | all | P1 | — |

### 3.11 Reactions, comments and endings (FR-14, FR-15)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| END-00 | Ending order: content/chapter list, closing mark, reactions, comment field, comments, Read next, up to two same-form works, Explore and Search; D5 placement (standalone: own ending; complete: final chapter; ongoing/not set: parent page; intermediate: navigation only); no duplicates; no unread tracking | ACCEPTED | Ending/comments (17e3525), D5 code | Preserve | — | — | — |
| COMMENT-00 | Five reactions with counts and selected state; guest prompt; newest three threads, replies oldest first under their parent, "Show all comments (N)" label unchanged, immediate post/edit, reporting, moderation, per-work toggle, post-moderation; newest-300 boundary with its note ("Only the newest N comments are shown here.") | ACCEPTED | Phase 5, ending/comments report | Preserve | — | — | — |
| COMMENT-01/02/03 | Avatar beside comments and replies; initial fallback | MISSING | Header avatar only (`SiteNav.tsx`) | Derived avatar (existing sanitised image) or initial; no avatar on reactions; no public profile | P7-7 B | P2 | — |
| COMMENT-04/05 | Avatar change and removal update every surface | VERIFICATION ONLY | Header and account update | Header, phone menu, account, comments, replies | P7-7 B | P2 | — |
| COMMENT-06 | Private-safe avatar delivery | INVESTIGATION | Avatars live in a **public** bucket with `no-cache` (account page comment) | Confirm this is acceptable for comment avatars (no email or private data in the path; deletion removes the file) | P7-7 B | P2 | — |
| COMMENT-07 | Two new comment strings in the Nepali review | OWNER CONTENT | Rows in `ne-ui-review.md` | Owner's wording review | 8 A | P3 | Yes |

### 3.12 Protected reading (FR-29) and the return path

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| PROT-00 | Catalogue-only discoverability, key form, grants, rate limits, admin pause, key change and revocation end grants, private responses, protected media refused | ACCEPTED (automated) | Phase 5 C7, migration 14 | Preserve | — | — | — |
| PROT-01 | Presentation of every state: guest, signed in but locked, unverified, key entry, show/hide key, wrong key, cooldown, rate limited, paused, unlocked, returning, revoked, changed key, protected chapters, manga, PDFs, comments and reactions | PARTIAL | Functional states exist; design is P7-3 level; **no show/hide control on the key field** | Each state designed and captured in both languages and themes | P7-6 B | P2 | — |
| PROT-02 | No leakage through metadata, search, caching, chapter lists, previews, direct media | ACCEPTED (automated) | Tests in Phase 5, FR-22, Batch B | Re-run in P7-6 B; hosted in 8 B | P7-6 / 8 B | P1 | — |
| PROT-03 | Hosted positive path, revocation, key change (release gate) | VERIFICATION ONLY | Local stack; owner reported a successful unlock | `docs/runbooks/phase-5-owner-live-check.md` | 8 B | P1 | Owner session |
| **AUTH-01** | **Registration return path** (Codex finding, **confirmed 2026-12-18**) | **OPEN DEFECT** | `ProtectedLanding.tsx:83` passes `next` to sign-up; **`sign-up/page.tsx` ignores it**; `signUp` (`actions.ts:69`) sends every confirmation to `/{locale}/account?welcome=1`; the guest prompt's sign-up link (`WorkEnding.tsx:189`) has no `next`; the sign-in page's "create account" link drops `next`. `/auth/confirm` already accepts a validated `next` (`nextPathSchema`) | Registration from a protected work, the guest prompt, and sign-in → registration all return to the original work after verification, in both languages; invalid/expired links and cross-device fall back safely; `nextPathSchema` stays the only gate (no open redirect); no token, password, key or protected content in any URL | P7-6 B (recommended with P7-7 A) | **P1** | — |

### 3.13 Authentication (FR-12)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| AUTH-00 | Email + password registration with verification, sign-in, sign-out, reset, generic anti-enumeration answers, honeypot, rate limits, password rule (12+, mixed case, digit) | ACCEPTED | Phase 5 C1/C2 | Preserve | — | — | — |
| AUTH-02 | Presentation: literary introduction (desktop), compact phone layout, show/hide password, "Continue as guest", clear validation | PARTIAL | Plain forms; **no show/hide password; no "Continue as guest"** | Per reference | P7-7 A | P2 | — |
| **AUTH-03** | **D7 wrong-email correction** (approved) | **MISSING** | After registering only the generic message shows (`forms.tsx` returns `Status`) | Generic safe confirmation; the entered email shown; spam/junk hint; "Use a different email" returns to the form without a refresh, password cleared; rate limits and anti-enumeration unchanged; nothing in URL or storage; no auto-deletion of unverified accounts | P7-7 A (with AUTH-01) | **P1** | — |
| AUTH-04 | Safe resend with cooldown | INVESTIGATION | Not present | Assess Supabase `resend` with existing limits; propose before building | P7-7 A | P3 | Yes (scope) |
| AUTH-05 | Keep the email after a failed sign-in | OWNER DECISION | Both fields cleared (React form reset) | OD-09; recommended: keep email, clear password | P7-7 A | P2 | Yes |
| AUTH-06 | Password recovery journey: request, confirmation, email, new password with confirmation and show/hide, invalid and expired links, success, phone email-link, cross-device HTTPS | PARTIAL | Routes exist (`forgot-password`, `new-password`, `link=invalid`) | Presentation, show/hide, hosted HTTPS and cross-device check | P7-7 A / 8 B | P2 | — |
| AUTH-07 | Phone email-verification redirect failed locally (owner observation) | INVESTIGATION | Laptop link worked | Expected on local HTTP (site URL); verify on hosted HTTPS | 8 B | P2 | — |

### 3.14 Reader account (FR-13, FR-18, NFR-08)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| ACCT-00 | Profile, avatar upload, preferences (language, theme), protected works, password change, export (JSON), deletion with recent password, acknowledgement, admin refusal, cascade and session end | ACCEPTED | Phase 5 C2, C5 | Preserve | — | — | — |
| ACCT-01 | Desktop sidebar and phone section selector; sections Profile, Preferences, Protected works, Security, Privacy | DESIGN ONLY | One column of sections | Per reference; no new controls | P7-7 B | P2 | — |
| ACCT-02 | Protected works: valid grants only vs today's "(ended)" entries | OWNER DECISION | Ended grants listed with "(ended)" | OD-10 | P7-7 B | P3 | Yes |
| ACCT-03 | Deliberately expanded deletion section | DESIGN ONLY | Deletion form always visible | Expand on a deliberate click; safeguards unchanged | P7-7 B | P2 | — |
| ACCT-04 | Avatar consistency (header, phone menu, account, comments, replies) | PARTIAL | Header and account | With COMMENT-01 to 05 | P7-7 B | P2 | — |
| ACCT-05 | Mobile theme persistence (owner observation: icon tap had no effect; device theme applied after refresh) | INVESTIGATION | Recorded only in the local design reference | Reproduce on HTTP vs HTTPS and after hydration; fix if real | P7-5 E (theme control moves) | P2 | — |
| ACCT-06 | No public profiles, followers, messaging | Rule (OUTSIDE V1) | — | — | — | — | — |

### 3.15 About, Contact, Privacy, Terms, footer (D8)

| ID | Item | Status | Now | Remaining / done when | Phase | Pri | Owner |
|---|---|---|---|---|---|---|---|
| INFO-00 | About placeholders at `/ne/about`, `/en/about`: labelled, noindex, out of the sitemap, no footer link | ACCEPTED | Batch C | Preserve until the owner's text | — | — | — |
| INFO-01 | About content (author and site introduction) | OWNER CONTENT | — | Owner's text; then design, navigation and indexing proposed for approval | 8 A | P1 | Yes |
| INFO-02 | Contact | OWNER CONTENT / MISSING route | **No route** (confirmed) | Simple contact information first; any form needs its own privacy, delivery and spam review | 8 A | P2 | Yes |
| INFO-03 | Privacy information | OWNER CONTENT / MISSING route | **No route** (confirmed) | Owner-approved text, both languages; no invented assurances | 8 A | P1 | Yes |
| INFO-04 | Terms, copyright wording | OWNER CONTENT / MISSING route | **No route**; copyright line uses the placeholder name | Owner text | 8 A | P2 | Yes |
| FOOT-00 | Option C footer (mark, tagline, Explore links, copyright) | ACCEPTED | P7-3 | Preserve; never link unavailable pages | — | — | — |
| FOOT-01 | Final identity, signature, informational links | OWNER CONTENT | — | After INFO-01 to 04 | 8 A | P2 | Yes |

### 3.16 System states and edge cases

| ID | Item | Status | Remaining / done when | Phase | Pri |
|---|---|---|---|---|---|
| STATE-00 | True 404 for missing works, chapters, collections and unknown addresses in both languages (Codex observed) | ACCEPTED (OI-26) | Preserve | — | — |
| STATE-01 | Matrix: loading; empty home, favourites, catalogues, single-item catalogues, collections, search, no results; missing work/chapter; unpublished; missing artwork; failed media; invalid/expired auth links; expired session; protected denied; revoked; rate limited; offline and reconnecting; failed form; general error; confirmation and destructive dialogs; long titles; long Nepali text; missing optional metadata | PARTIAL | Each state captured in both themes and applicable languages; a 200 response alone is not a pass | P7-8 A (states belonging to a milestone are done in it) | P2 |

## 4. Author Studio register (FR-06–FR-10; paused, reader work first)

The existing studio is **functionally complete and accepted** (Phase 3). What remains is the
interface redesign (OD-11: layouts approved before implementation) and a few carried items.
Editing, publishing, autosave, offline recovery, revisions, draft separation and exact literary
content are preserved.

| ID | Item | Status | Phase | Notes |
|---|---|---|---|---|
| STUDIO-00 | Dashboard, works, editor (literary blocks, figures, image-only), chapters, parts, collections, series, media, PDF, manga import (image, PDF, HTML), page order, protected-work management, comment moderation and reports, analytics, Trash with explicit permanent deletion, admin sign-in, MFA, audit | ACCEPTED (function) | — | Preserve |
| STUDIO-01 | Dashboard: responsive sidebar, phone navigation, welcome, quick create, real published/draft/collection counts, recent drafts and publications, favourites panel, analytics summary when active, audit activity, expandable security; remove stale milestone text | DESIGN ONLY | P7-7 C | Favourites panel exists |
| STUDIO-02 | Works: title search, status/form/language filters, sorting, desktop table, phone cards; edit, preview, export, history, access, publish, unpublish, Trash safeguards | PARTIAL (filters to confirm) | P7-7 D | |
| STUDIO-03 | New work: four form choices, language, title, editable suggested address, uniqueness, correct Devanagari handling, private draft | PARTIAL | P7-7 D | "Both" language not adopted (superseded) |
| STUDIO-04 | Editor layout: writing first; Writing/Details/Access/Translations/History; word count; save state; preview; publish | DESIGN ONLY | P7-7 E | |
| STUDIO-05 | Focus mode: spacious canvas, minimal toolbar, save state, word count, exit and Escape, cursor/selection/undo kept, no remount, unsaved content kept | MISSING | P7-7 E | |
| STUDIO-06 | Remaining admin pages redesigned: collections and ordering, media, manga import/edit/preview/page order, PDF, protected works, moderation, reports, analytics, Trash, login, MFA, security, audit | DESIGN ONLY | P7-7 F | |
| STUDIO-07 | Admin overflow at 320 and 390 px | VERIFICATION ONLY | P7-7 C–F | Phase 5 finding 4 fixed the nav; re-check all pages |
| STUDIO-08 | Editor completion control (D5) | ACTIVATION PENDING | 8 B | Shows "available once migration 18 is applied" |
| STUDIO-12 | Toolbar/status-bar band at the end of a chaptered work's editor | OPEN DEFECT (carried) | P7-7 E | Plan 9b (P7-4); check top and bottom of long editors |

**Author Studio page inventory (for P7-7 and P7-8):** login · MFA · dashboard · works list ·
new work · work editor (writing, details, access, translations, history, preview) · chapter editor
and preview · focus mode · collections list and editor · media library · manga check/import ·
analytics overview and per work · comments and reports · Trash · favourites panel · security and
audit. Each tracked for function, design, phone and desktop, themes, keyboard, accessibility,
overflow at 320/390 px and owner acceptance.

## 5. Functional requirements FR-01 to FR-29

| FR | Requested | Built and accepted | Remaining (IDs) | Gates |
|---|---|---|---|---|
| FR-01 | Home: curated selected + recent; literature dominant | Recent four, browse, collections (P7-4); favourites code | HOME-01–07 (owner content, MIG-17) | 8 A, 8 B |
| FR-02 | Poetry; exact verse | Phases 3–4; P7-5 A/B | Content matrix (8.4) | Fidelity sign-off |
| FR-03 | Stories: single and chaptered, navigation, contents | Phases 3–4; D5 code | STORY-01–04, CHAPTER-01–05 | — |
| FR-04 | Personal writings | Phases 3–4; P7-5 A | — | — |
| FR-05 | Manga: scroll and paged, keys, swipe, preload, alt text | Phase 3 M5, Batch C | MANGA-01 | Devices, listening |
| FR-06 | Admin dashboard | Phase 3 | STUDIO-01–07 (design) | — |
| FR-07 | Literary blocks incl. image with caption | Phase 3; FR-07 accepted 2026-12-14 | — | — |
| FR-08 | Drafts, autosave, revisions | Phase 3, OI-43 fixes | OI-28 (test) | — |
| FR-09 | Publish, unpublish, Trash, permanent delete; scheduling | Phase 3 | Scheduling DEFERRED (BL-04) | — |
| FR-10 | Uploads: validation, limits, metadata stripping, variants | Phase 3 M5 | Hosted media checks (OI-40) | 8 B |
| FR-11 | PDF viewer, per-work download | Phase 3 M5, Batch C | PDF-01–08 | 8 B, 8 D |
| FR-12 | Registration, login, logout, recovery | Phase 5 C1 | AUTH-01 (defect), AUTH-02–07 | Hosted C1, production email |
| FR-13 | Profile, avatar, preferences, deletion | Phase 5 C2/C5 | ACCT-01–05, COMMENT-01–06 | — |
| FR-14 | Five reactions | Phase 5; D4 emoji | POL-06 | Nepali labels (OI-08) |
| FR-15 | Comments, post-moderation | Phase 5; newest-first | COMMENT-01–07 | Turnstile decision |
| FR-16 | First-party analytics | Phase 6 (inactive) | — | Production settings (F2, A8) |
| FR-17 | Reading time | Works | CHAPTER-05, STORY-04, COL-01; calibration BL-17 | — |
| FR-18 | Themes, OS default, persisted | Phase 5 FR-18; reader themes Batch C | ACCT-05 investigation | — |
| FR-19 | Nepali default, English, content language, translations | Phases 1, 4; FR-19 accepted | Wording review (OI-08) | 8 A |
| FR-20 | Responsive | All phases | Section 2.3 matrix; devices | 8 D |
| FR-21 | Collections and series | Phases 3–4, P7-4/5 B | COL-01–08 | — |
| FR-22 | Search (V1 basic) | Accepted 2026-12-13; P7-4 filters | SEARCH-02–08; body search DEFERRED (BL-05) | Access-log privacy |
| FR-23 | RSS/Atom | — | DEFERRED (BL-03) | — |
| FR-24 | Manga formats (image, PDF, HTML) | Phase 3 M5 | — | Hosted media |
| FR-25 | Illustration layers, real bubble text | Phase 3 M5 | Listening (bubbles) | Screen readers |
| FR-26 | Parts, chapters, pages, covers, navigation, full screen, zoom, progress, modes, themes | Phase 3 M5, Batch C | MANGA-02, MANGA-03, MANGA-LANDING | — |
| FR-27 | Originals preserved byte for byte | Phase 3 M5; backups | Recovery of originals (8 C) | — |
| FR-28 | HTML manga import, sanitised, scripts never run | Phase 3 M5 | Manga sandbox intermittency (OI-S1) | — |
| FR-29 | Protected works | Phase 5 C7 | PROT-01–03, AUTH-01 | Hosted positive path, key logging |

**Release gates attached to NFR and SR:** NFR-01 INP and real-user vitals (Phase 8); NFR-02 the
120 KB objective (after V1); NFR-03 listening and devices; NFR-05 SEO (8 E); NFR-10 iOS Safari
16+ on a device; SR-08 Turnstile decision; SR-11 headers on the real domain (OI-18); SR-12 Option B
passed, repeat if backups change materially.

## 6. Codex independent audit: disposition of every finding

| Finding | Disposition | Entry |
|---|---|---|
| Home items (name, logo, signature, introduction, favourites, activation, header, polish, responsive) | Recorded | HOME-01–10 |
| Catalogue checks (latest, duplicates, omissions, protected, covers, openings, order, empty, long titles, Nepali, phones, completion, Recently published filters) | Resolved by P7-4/P7-5 B evidence; completion → activation; long titles → verification | CAT-00–02 |
| COL-01–08 | Confirmed missing (01–05, 07, 08 partial); 06 already accepted | 3.3 |
| READ-01–11 | 01 missing (= COL-07); 02 resolved by the newer short-date decision; others accepted or verification | 3.4 |
| STORY-01–08 | 01–04 partial/missing; 05–07 accepted; 08 activation | 3.5 |
| CHAPTER-01–10 | 01–05 missing (sidebar, phone list, chapter time); 06, 08, 10 accepted; 07 verification; 09 accepted | 3.5 |
| MANGA-LANDING-01–08 | Partial or design-only; 08 investigation | 3.6 |
| MANGA-01–04 | 01 verification; 02, 03 owner decisions; 04 accepted | 3.6 |
| PDF-01–09 | Hosted items verification; 07 investigation; 08 partial (agree the test does not use an extreme cover image); 09 accepted | 3.6 |
| Phone menu, returning header, search, polish | Recorded as the P7-5 E scope | 3.7–3.10 |
| COMMENT-01–06 | Confirmed: no avatars beside comments | 3.11 |
| Protected states | Recorded; key show/hide confirmed missing | PROT-01 |
| **Registration return path** | **Confirmed defect** (section 3.12 evidence) | AUTH-01 |
| Sign-in, D7, resend, recovery | D7 confirmed missing; show/hide and "Continue as guest" missing; email retention owner decision | AUTH-02–07 |
| Reader account (sidebar, valid grants, deletion, avatars) | Confirmed: single column; ended grants listed | ACCT-01–04 |
| No Contact/Privacy/Terms routes | **Confirmed** (route list, 2026-12-18) | INFO-02–04 |
| System states, 404s | 404s accepted; matrix recorded | STATE-00/01 |
| Database and open issues | Recorded | Sections 7, 9 |

**Disagreements or refinements:** none of Codex's findings was found wrong. Three are refined:
(1) READ-02 is settled by the newer short-date decision, not open; (2) COL-06 (previous/next in
collections) already exists in Read next; (3) MANGA-LANDING-08's "quieter footer" conflicts with
nothing accepted but needs a proposal, not a fix.

## 7. Activation pending: migrations 17 and 18

| | Migration 17: home favourites (D3) | Migration 18: completion status (D5) |
|---|---|---|
| File | `supabase/migrations/20261216120000_home_favourites.sql` (SHA-256 bbb7f23b…99ca) | `supabase/migrations/20261217120000_work_completion.sql` |
| Implemented | Admin panel (`FavouritesPanel.tsx`), home section hidden when empty, at most three, explicit order, add/remove/reorder, audit, ineligible works drop out | Not set / Ongoing / Complete; existing works stay Not set; admin control; catalogue labels; D5 placement; protected works; no duplicates |
| Tested | pgTAP and E2E in CI | pgTAP 180; E2E for the pre-migration fallback **to confirm before activation** |
| Reviewed | P7-4 report section 4 (security) | `docs/security/migration-18-review.md` |
| Order | First | After 17 |
| Before applying | Owner approval; a current verified Backup (49803667549 valid only if nothing changed on dev since); compatibility check | The same; fallback coverage confirmed |
| After applying | Permissions, dashboard, public presentation, regression, audit records, post-migration Backup | The same |
| Status | **ACTIVATION PENDING** | **ACTIVATION PENDING** |

A feature is never reported as hosted and working only because its migration and code exist.

## 8. Owner registers

### 8.1 Decisions (grouped, highest priority first)

| ID | Decision | Needed by | Recommendation / note |
|---|---|---|---|
| OD-06 | Link hover: thin scarlet underline or colour only | P7-5 E Part 1 | Show both side by side; focus and current-page marks stay either way |
| OD-13 | Search page: keep or trim the introduction, decorative line and Browse by form | P7-5 E Part 3 | Proposal with pictures |
| OD-09 | Keep the email after a failed sign-in | P7-7 A | Keep email, clear password (owner's preferred option) |
| OD-10 | Account protected works: valid grants only, or keep ended ones marked | P7-7 B | Valid only (original design) unless the owner finds the history useful |
| OD-08 | Manga completion on tall final pages (MANGA-03) | P7-6 A | Proposal first |
| OD-07 | Default manga layout on desktop and phones | P7-6 A | Reference proposed one page (desktop), scroll (phones); saved choices win |
| OD-14 | Long reading-page dates ("17 December 2026") | Optional | Short dates are accepted; change only if wanted |
| OD-11 | Author Studio layouts (dashboard, works, editor, focus mode) | Before P7-7 C | Proposals shown before implementation |
| OD-15 | Migrations 17 and 18: when to apply | Any time | Separate approvals and Backups |
| OD-16–20 | Domain; hosting; transactional email provider; Turnstile; monitoring | Phase 8 E | Costs approved separately |
| OD-21 | Launch and its costs | Phase 8 G | — |
| OD-22 | Publishing the saved owner brief | Before the next push | Section 12 |

### 8.2 Material only the owner can supply

Website name · original smiley/logo · signature · favicon (from the logo) · homepage
introduction · favourites heading · the three favourite works · About (author and site) ·
contact information · privacy text · terms · copyright wording · final Nepali wording (337
strings in `docs/i18n/ne-ui-review.md`, including completion, reader, About and the two comment
strings) · remaining English wording · owner-approved representative real works for the final
content check.

### 8.3 Language review (OI-08)

Navigation, home, footer, forms, search, Start reading, dates, reading times, completion,
reactions, comments, manga and PDF controls, authentication, account, errors, admin terms.
Check Devanagari substitution, conjuncts, punctuation, wrapping, clipping and mixed-language
lines; correct `lang` declarations.

### 8.4 Content-fidelity matrix (release gate)

Indented poetry · multiple stanzas · empty lines · Nepali punctuation and conjuncts · mixed Nepali
and English · long stories · chaptered stories · essays with literary blocks · figures and
captions · image-only works · translation-linked works · protected works · image manga · PDF
manga · imported HTML manga · export and restore fidelity. Fabricated during development; the
owner's real works only with separate authorisation, never in CI. OI-43 stays closed unless a
real regression appears.

## 9. Open issues register (technical, security, verification)

The ROADMAP OI register remains the detailed history; this is the current list.

| ID | Issue | Status | Phase |
|---|---|---|---|
| Finding 7 | Firefox (Playwright) page crash at C2 and other points; never skipped or reported as passed | OPEN | 8 D (released-Firefox manual check) |
| Finding 11 | Firefox crash during the admin sign-in scan (2/40) | OPEN | 8 D |
| OI-28 | Autosave crashed-tab test intermittent; owner-approved context-level blocking in place (6319ab0); passed since; not closed by passes | OPEN (watch) | 8 D |
| OI-S1 | Manga sandbox intermittent failure (seen once, P7-0 run 1) | OPEN | 8 D |
| OI-S2 | Manga `ECONNRESET` on a media request (Batch B, once) | OPEN (watch) | 8 D |
| OI-37 / PDF-07 | TBT; PDF work 148–307 ms (reported target 200 ms) | INVESTIGATION | 8 D |
| OI-39 / OI-41 | Devanagari font swap and Latin subset (230 KB allowance on Nepali work pages) | OPEN | 8 D |
| OI-02 | 120 KB JS objective (V1 limit 160 KB) | DEFERRED | after V1 |
| OI-42 | Work pages `no-store` for everyone; page-level caching design | OPEN | 8 E (never weakening protected access, revocation or privacy) |
| OI-40 | Hosted media publication and revocation (covers, PDFs, manga, chapter figures) | OPEN gate | 8 B |
| OI-06 / OI-18 | Public CSP `'unsafe-inline'`; HSTS and headers on the real domain | OPEN | 8 C/E |
| OI-07 | Transitive install scripts (supply chain) | OPEN | 8 C |
| OI-09 | Screen-reader listening (NVDA, TalkBack, VoiceOver) | OPEN gate | 8 D |
| OI-13 | Site-wide `noindex` during preview | Intentional | 8 H |
| OI-14 | Dev-server "Could not validate instant" warning | Known, dev only | 8 C review |
| OI-10/19/20 | Dependabot #6 held, #9 and Next 16.5 deferred, TypeScript 7 blocked | OWNER DECISION when relevant | 8 C |
| OI-23/24 | Advisor warnings accepted (leaked-password check needs Pro; unused indexes) | Accepted | 8 C re-check |
| ACCT-05 | Phone theme persistence | INVESTIGATION | P7-5 E |
| STUDIO-12 | Editor toolbar band near the end of chaptered works | OPEN | P7-7 E |
| AUTH-01 | Registration return path | OPEN DEFECT | P7-6 B / P7-7 A |
| Skips | 10 documented `skip(` calls in e2e and e2e-auth; each must keep its written justification | VERIFICATION ONLY | 8 F |
| iOS | Safari iOS 16+ (NFR-10) on a real iPhone | VERIFICATION ONLY | 8 D |
| Dev branch | `diag/p75-batch-c-249fffb` kept for housekeeping review | OWNER (no deletion) | housekeeping |

## 10. Phase 8 and launch checklist

**8 A Branding and content:** section 8.2; final footer links; About/Contact/Privacy/Terms
designs, navigation and indexing proposed after the owner's text.

**8 B Database and hosted verification:** MIG-17, MIG-18 (approvals, Backups before and after);
hosted C1 registration and reset; protected positive path, revocation and key change; media
publication and revocation (OI-40), PDFs, manga, covers, chapter figures; AUTH-07 phone link;
`docs/runbooks/phase-5-owner-live-check.md`.

**8 C Security, privacy, recovery:** server-side auth, RLS and grants re-audit, MFA and aal2,
draft/revision and reader isolation, admin-only publishing, password policy, email verification,
sessions, recovery, deletion, audit logging; media (private originals, authorised serving, type
validation, metadata removal, limits, SVG complexity, HTML/CSS sanitisation, sandbox, original
integrity, self-hosted fonts, no third-party reading requests); protected works (unlock, failure,
revocation, key change, rate limits, abuse alert, private caching, media access, nothing sensitive
in logs); key logging condition on production (migration 14 F3, extended to analytics);
headers, CSP, HSTS (OI-06, OI-18); secret scanning; `npm audit` (no high/critical); supply chain
(OI-07); analytics privacy (DNT, GPC, identifier expiry, no raw IP, no search queries, admin and
test exclusion, export, retention); hosting access-log review (search URLs, analytics requests);
trusted client-address header and analytics settings (Phase 6 F2, A8); backups: scheduled,
encrypted, recovery key available, migrations 17/18 included after activation, originals and
security configuration restorable, the source-less disaster variant
(`docs/runbooks/backup-restore.md` section 9); Option B passed (2026-12-13), repeated only if
backups change materially. No destructive test against live data.

**8 D Accessibility and performance:** WCAG 2.2 AA on every template; NVDA, TalkBack, VoiceOver;
physical phones; released-Firefox manual journeys (finding 7, 11); OI-28, OI-S1, OI-S2; budgets
with exact bytes; INP lab measurement (theme, language, menu, manga and PDF turns, reactions,
comments, editor typing) via the Event Timing API; slow network and long content; PDF-07.

**8 E Production infrastructure and SEO:** separate production project and keys; domain and
redirects; HTTPS; production email; Turnstile decision; monitoring (free tier, approved); OI-42
caching; canonical URLs, `hreflang`, sitemap, robots, structured data, social metadata, favicon;
published/unpublished behaviour; true 404s; no protected content in metadata; About exclusions
until approved; `noindex` removed only at the authorised production stage.

**8 F Final integrated verification:** owner-approved real content in a non-public check;
content-fidelity sign-off; every automated suite together on the release candidate (unit, pgTAP,
E2E with accessibility and performance, Admin auth in three browsers, backup restore test and
drill); reader and author journeys; branding and informational pages; final security checks.

**8 G Owner launch approval:** consolidated readiness report, remaining limitations, costs.

**8 H Authorised launch and monitoring:** deployment only after explicit approval; live smoke
tests; domain, HTTPS, email; search eligibility; analytics; backup monitoring; real-user Web
Vitals (first-party, daily histograms per page kind, no per-reader data, needs its own reviewed
migration and must fit the JS limit; p75 over the first 28 days with at least 100 views per page
kind, fewer reported as insufficient data); post-launch corrections.

## 11. Superseded decisions (newer wins; history kept in the reports)

| Older | Newer (date) |
|---|---|
| Lora (and OI-03 synthesised italics) | Gelasio with true italic + Noto Serif Devanagari (D1, 2026-12-16) |
| Batch A ending: Read next before reactions and comments | Reactions, comment field, comments, then Read next (2026-12-17) |
| Comments oldest first, all shown | Newest three threads, rest behind "Show all comments (N)", label unchanged when open |
| Pre-moderation | Post-moderation (ADR-018, 2026-12-10) |
| Latest chapter treated as final | Explicit completion status, set by the author only (D5) |
| Master reference: no engagement on the manga landing | D5: ongoing/not-set chaptered works (manga included) keep engagement on the work page (owner, 2026-12-17) |
| Full-screen phone search overlay (Open Decisions, 2026-12-17 proposal) | The search icon opens the existing search page (owner, 2026-12-17) |
| Search language-filter row (accepted P7-4) | Removed; both languages searched; old `lang` links still open |
| Search empty state: four category cards and four recent works (reference) | Six newest of the chosen kind, with conditional See all |
| Phone header: logo, search, menu, language, theme, account | Logo, ने/EN, Search, Menu; theme and account in the menu |
| Author Studio paused indefinitely | Part of V1 (P7-7 C–F) |
| No About route (D8 pending) | Placeholder routes authorised (Batch C) |
| Soft delete for 30 days | Trash, explicit permanent deletion (M4, 2026-12-03) |
| Public media | Private originals, publication-aware media route (SR-04) |
| Search over body text (FR-22 original) | Metadata search in V1; body after V1 |
| JS 120 KB as the V1 limit | 160 KB V1 limit; 120 KB long-term objective |
| Full dates on reading pages (26-section brief, 7D) | Short dates everywhere (Batch A review); long dates optional (OD-14) |
| "Explore all collections" omitted (no index route) | Collections & Series index exists (D9, P7-4) |
| "Both" work language (mockup) | Not adopted: per-work language and manual translation links |
| ROADMAP Phase 7: "proposed, awaiting approval", Lora italic | Updated by this reconciliation (ROADMAP Phase 7 note) |

FR-07 and FR-19 acceptance (2026-12-14) and the Option B pass (2026-12-13) stand.

## 12. Repository and publication notes

- **The repository is public.** The saved owner brief
  (kept on the owner's laptop; local commit) names two of the
  owner's private chat conversations and contains a laptop path with the Windows user name. The
  same path already appears in the pushed CLAUDE.md. **Before the next push the owner decides
  (OD-22):** publish as is, publish with the conversation titles (and optionally paths) removed,
  or keep the brief untracked. This checklist itself contains no private material beyond the
  evidence path already public in CLAUDE.md.
- The local design references (`docs/design/`) are excluded from git (`.git/info/exclude`) and
  stay local; their decisions are recorded here in words.
- `.codex/` stays untracked and untouched.
- Local commits waiting for the next authorised push: the Batch C report (7f84aa6), the part-list
  test fix (e3c2fcf), the acceptance notes and saved brief (8eec16a), and this reconciliation.

## 13. Post-V1 backlog

**Approved deferrals (owner decisions):** BL-01 Novel category · BL-02 Drama category · BL-03
RSS/Atom (FR-23) · BL-04 scheduled publishing (FR-09) · BL-05 full-body search (FR-22) · BL-06
fuzzy or spelling-tolerant search · BL-07 Bikram Sambat dates (OI-11) · BL-08 remembered visitor
locale (OI-11) · BL-09 "on hiatus" status · BL-10 panel-by-panel manga · BL-11 editable homepage
introduction · BL-12 uploaded collection covers (option a, recorded as a later idea) · BL-13 120 KB
JS optimisation (OI-02) · BL-14 Devanagari subsetting beyond V1 (OI-01).

**Listed in ROADMAP "Later" (not separately approved):** BL-15 audio readings · BL-16 print
stylesheet / EPUB export · BL-17 real-reader reading-time calibration (OI-38) · BL-18 reader
bookmarks / highlights · BL-19 opt-in newsletter (also listed as out of scope in REQUIREMENTS
section 7: needs the owner's decision before any work) · BL-20 additional import formats.

**Outside V1 (not to be introduced):** multiple authors · paid subscriptions · advertising ·
reader-submitted works · native apps · real-time chat · machine translation · public reader
profiles · followers and social features · direct messaging.

## 14. The owner's instructions behind this checklist

- **26-section brief (2026-12-17; private, kept on the owner's laptop only).** Sanitised summary
  of what it requires, all carried into this checklist:
  1. Finish Batch C, then reconcile the whole project before further development (sections 1, 6).
  2. One permanent checklist reconciled with every project document (this file).
  3. Preserve the vision: Nepali default, English second, per-work language, separate
     translations, poetry, stories, writings, manga, collections and series, protected works, a
     private author environment, a quiet reading-first site; the warm paper look, dark theme,
     Gelasio with true italic, Noto Serif Devanagari, restrained scarlet; phones designed for
     phones; nothing of the owner's identity or literature invented.
  4. Batch C evidence and the review concerns A–F (done; Batch C report).
  5. Keep every accepted manga and PDF reader decision (MANGA-00, PDF-00).
  6. Interaction polish in three parts (sections 3.7–3.10; P7-5 E).
  7. Reading-page reconciliation: chaptered stories, manga landing, collections, metadata
     (sections 3.3–3.6).
  8. Keep the accepted ending and comments design (END-00, COMMENT-00).
  9. Protected and special reading (P7-6; section 3.12).
  10. Authentication, wrong-email recovery and the reader account (sections 3.13–3.14).
  11. System states (section 3.16).
  12. Migrations 17 and 18: implementation and activation kept separate (section 7).
  13. The Author Studio redesign stays in V1 (section 4).
  14. Branding, About and owner material (sections 3.15, 8.2).
  15. Language and literary-content acceptance (sections 8.3, 8.4).
  16. A permanent issue register (section 9).
  17. Accessibility, performance and responsiveness (section 2.3; Phase 8 D).
  18. Security, privacy and production readiness (section 10).
  19. Analytics and real-user performance, activation separate (sections 9, 10).
  20. SEO and public presentation (Phase 8 E).
  21. Final artistic acceptance (P7-8).
  22. A post-V1 backlog (section 13).
  23. Superseded decisions recorded (section 11).
  24. A recommended development order (section 2.1).
  25. Working rules (section 2.2; CLAUDE.md).
  26. The reconciliation report A–N.
- **P7-5 D instructions (2026-12-18):** working arrangement (Claude Code sole developer; Codex
  Desktop independent planner and reviewer); authorisation limited to inspection and
  documentation; statuses (section 1 rules); FR review (section 5); Codex's reader-facing audit
  (section 6); the owner's visual references for the phone menu and search (3.7, 3.9); the
  working roadmap (2.1); page inventory (section 15); milestone rules (2.2); testing and memory
  rules (2.3); registers (8, 13); deliverables A–N (returned in the reconciliation report).

## 15. Page acceptance inventory

Status per surface: F = function, D = design, then the open verification. "✓" accepted, "◐"
partial, "✗" missing, "—" not applicable. Evidence is shared for identical behaviour (for
example the header on every page).

| # | Surface | F | D | Open (IDs) |
|---|---|---|---|---|
| 1 | Home | ✓ | ◐ | HOME-01–10 |
| 2–5 | Poetry, Stories, Writings, Manga catalogues | ✓ | ✓ | CAT-01–02, HDR-01, POL |
| 6 | Recently published | ✓ | ✓ | HDR-01 |
| 7 | Collections index | ✓ | ✓ | HDR-01 |
| 8–9 | Collection, series | ✓ | ◐ | COL-01–05, 07, 08 |
| 10–13 | Poem, standalone story, writing/essay, image-only | ✓ | ✓ | COL-07, POL |
| 14 | Chaptered story landing | ✓ | ◐ | STORY-01–04, 08 |
| 15–17 | Chapter, intermediate, final complete chapter | ✓ | ◐ | CHAPTER-01–05, 07; MIG-18 |
| 18 | Ongoing publication | ◐ | ◐ | MIG-18 |
| 19 | Manga landing | ✓ | ◐ | MANGA-LANDING-01–08 |
| 20–22 | Image, HTML, PDF manga | ✓ | ✓ | MANGA-01–03 |
| 23 | Standalone PDF | ✓ | ✓ | PDF-01–08 |
| 24 | Translation-linked works | ✓ | ✓ | — |
| 25–29 | Locked, key form, unlocked, protected chapter, protected manga/PDF | ✓ | ◐ | PROT-01–03, AUTH-01 |
| 30–33 | Search: initial, results, filtered, empty | ✓ | ◐ | SEARCH-02–08 |
| 34 | Phone menu | ◐ | ◐ | NAV-01–02 |
| 35 | Desktop search panel | ✗ | ✗ | SEARCH-08 |
| 36–38 | Reactions, comments and replies, guest prompt | ✓ | ◐ | COMMENT-01–06, POL-06, AUTH-01 |
| 39–40 | Sign-in, registration | ✓ | ◐ | AUTH-02, AUTH-05 |
| 41–42 | Registration confirmation, wrong-email correction | ◐ | ✗ | AUTH-03 |
| 43 | Email verification and return | ◐ | ◐ | AUTH-01, AUTH-07 |
| 44–46 | Password recovery, new password, invalid/expired links | ✓ | ◐ | AUTH-06 |
| 47–53 | Account: overview, profile and avatar, preferences, protected works, security, export, deletion | ✓ | ◐ | ACCT-01–05 |
| 54 | About | ◐ | ◐ | INFO-01 (owner) |
| 55–57 | Contact, Privacy, Terms | ✗ | ✗ | INFO-02–04 (owner) |
| 58 | Footer | ✓ | ◐ | POL-04, POL-05, FOOT-01 |
| 59–60 | Loading, empty, missing and error states | ◐ | ◐ | STATE-01 |

Each row is accepted only when: function and design complete; English and Nepali; light and dark;
desktop and phone; keyboard and touch; accessibility; performance budgets; security checks;
automated tests; physical-device check (Phase 8 D); and the owner's acceptance.
