# Phase 4 (reading experiences): implementation plan

Status: **approved by the owner 2026-12-07; verification of R1–R6 complete 2026-12-10** ; **accepted by the owner and hosted completion 2026-12-10** (migration 12 applied and verified, Backup 48482291147; open: the NVDA/TalkBack listening pass, a launch gate); OI-11 deferred to after V1; artistic refinement deferred to Phase 7. Scope and acceptance criteria are
taken from ROADMAP.md, Phase 4. Nothing here adds scope; the open items are the ones the register
already assigns to Phase 4.

## Constraints carried forward

- Placeholder works only. Existing dev works stay untouched and unread.
- Major visual redesign is still deferred (OI-12). Phase 4 builds the reading layouts in the
  current design tokens.
- No new dependency without approval. `react-pdf` is **not** proposed: the PDF viewer reuses
  the installed `pdfjs-dist` (already in the reader's on-demand chunk), which keeps one PDF stack.
- No deployment. Option B (a hosted database and media restoration) and the OI-26 fix both stay
  gates before any deployment.
- Automation-first verification and bounded CI waits, as before.

## Milestones (each CI-green before the next)

| | Milestone | Content | Closes |
|---|---|---|---|
| R1 | Correct status codes and caching | Real HTTP 404 for unknown, unpublished and trashed public addresses under Cache Components. Check that publishing still updates pages within 5 s through cache tags | ✅ **Complete 2026-12-09**: OI-26 resolved (proxy existence check; status may lag up to 5 s after unpublishing, content never). CI 47672567928, Admin auth 47672567868 |
| R2 | Home and listings | Homepage (selected and recent), form listings, collections and series pages, reading-time display (validated within ±20% on placeholder samples) Hybrid full-width layout primitives (owner, 2026-12-09) | ✅ **Complete 2026-12-09** (CI 48307076083: 309 unit, 211 E2E; Admin auth 48307075917: 92/92). Layout primitives, database-backed catalogue, ThemeScript fix. Owner decisions 2026-12-10: Selected = three newest works for V1 (manual curation and its migration deferred); reading-time accuracy measured with fabricated samples (R6) |
| R3 | Text readers | Poem (book layout, previous and next in a collection), story (chapters, table of contents, resume position), essay (side-notes). Native `<details>` contents menu without JavaScript | OI-17. ✅ **Complete 2026-12-10**: delegated technical and visual acceptance (owner directive 2026-12-10; artistic approval reserved for Phase 7). Final runs f9a68e5: CI 48446668901 (315 unit, 215 E2E), Admin auth 48446668844 (94/94). Found and fixed a pre-existing defect: note references had a zero-height hit area (now 24 px). Record: `docs/runbooks/r3-owner-acceptance.md` |
| R4 | Manga and PDF readers | Scroll, paged and spread modes with the per-work reading direction from M6. Keyboard and swipe navigation, next-3 preload, no layout shift on page change, alt text on every page. Interactive HTML pages in the sandbox. PDF viewer (lazy pdf.js) honouring `pdf_download_allowed`. Public cover display (deferred from M5) | Manga AC (FR-24 to FR-26, SR-14) ✅ **Verification complete 2026-12-10** (delegated acceptance, owner directive 2026-12-10). Public cover and PDF reader (lazy pdf.js, 0 reader code in first-load chunks), FR-11 downloads through migration 12 (pgTAP 100: Database 48460663887), axe en/ne and 320 px reflow on the PDF page; manga chapter LCP 760 ms, CLS 0.015. final runs d4e76ba: CI 48478400999 (256 E2E), Admin auth 48478401085 (97/97). Migration 12 applied by the owner 2026-12-10 and verified read-only (`docs/runbooks/apply-migration-12.md`) |
| R5 | SEO and metadata | Metadata, JSON-LD, sitemap, robots, hreflang, and OG images with Devanagari. The site stays `noindex` during preview (OI-13 is Phase 8, renumbered 2026-12-11) | — ✅ **Complete 2026-12-10**: metadata, JSON-LD (escaped), sitemap, robots, hreflang; a single static sharing image for V1 (owner; per-work images deferred); site stays `noindex` |
| R6 | Performance, accessibility, review | Font subsetting and static weights, client-island strings as props, Lora italic on reading pages only. Lighthouse (Slow 4G) budgets on poem, chapter, essay and manga pages. axe on every template and reflow at 320 px. Screen-reader pass with NVDA and TalkBack (the owner's or a scripted check where possible). Phase 4 security review | OI-01, OI-02, OI-03, OI-09; performance and a11y AC ✅ **Verification complete 2026-12-10** against the owner's provisional V1 limits (LCP ≤ 2.5 s, CLS ≤ 0.1, JS ≤ 160 KB, fonts ≤ 205 KB), asserted in Admin auth on `/ne`, `/en`, listings, poem (ne, en), story chapter and essay: LCP 772–844 ms, CLS ≤ 0.003, JS 155–157 KB, fonts 199 KB in 3 files, TBT 81–102 ms. The long-term 120 KB / 160 KB targets are **not met** (OI-02). Essay CLS 0.133 found and fixed (Lora `display: optional` and a Latin system-serif fallback; OI-39 for Devanagari). OI-01 closed; OI-03 deferred to Phase 7 (owner); OI-09 automated part done, NVDA/TalkBack listening pass open (launch gate); OI-37 TBT reported, owner decision. Reading time ±20% on fabricated samples; security review `docs/security/phase-4-review.md`. final runs d4e76ba: CI 48478400999 (256 E2E), Admin auth 48478401085 (97/97) |

OI-11 (Bikram Sambat dates and a remembered locale) is assigned to Phase 4 in the register. It
was **deferred to after V1** by the owner (2026-12-07); Nepali-default routing stays.

## Owner involvement

Only these points need the owner:
1. Approval of this plan.
2. A short review of the reading layouts at the end of R3 and R4, which is subjective.
3. The NVDA/TalkBack pass, if it cannot be scripted.

No migration is foreseen. If one becomes necessary (for example a resume-position table), it is
written and CI-tested, and the owner applies it as before.

## Risks

- **OI-26:** resolved in R1 with the documented proxy check (Next.js 16.4 `notFound` docs).
- **Budgets:** reader JS is about 166 KB against the 120 KB target (OI-02). The manga reader must
  not add to the initial bundle.
- **OI-28** (intermittent autosave test) stays tracked; it does not block Phase 4.
