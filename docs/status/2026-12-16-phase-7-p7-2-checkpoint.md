# Phase 7 P7-2: design foundations (checkpoint)

Date: 2026-12-16.
- **Branch:** `design/p7-2-foundations`, draft PR #15, stacked on #14 (P7-0/P7-1, accepted). Not
  merged.
- **Authorisation:** P7-2 only, granted by the owner on 2026-12-16. P7-3 waits for the next
  authorisation.
- **Unchanged:** no migration, no new dependency, no deployment. No literary content or
  artwork changed.

## 1. What was implemented

| Foundation | Implementation |
|---|---|
| Colour tokens, both themes | Paper, surface, ink, accessible muted, rule and rule-strong, **control border (3:1, WCAG 1.4.11)**, signature scarlet `#FF0018`, the accessible text variants `#C8001A` / `#FF5A66`, and the focus ring. The earlier names stay as aliases, so every existing component already uses the new palette. The flat paper replaces the earlier grain |
| Typography | **Gelasio** (true italic), replacing Playfair Display and Lora, and **Noto Serif Devanagari**. `font-synthesis: none`: no fake italic, bold or small capitals in either script. Nepali emphasis is a change of ink. System sans token for interface labels |
| Two scales | **Compact browsing** and **comfortable reading**, each with phone and desktop values switched at 64rem. Tailwind utilities from `text-hero` to `text-prose` |
| Reading (option B, D12) | Prose 18 / 21 px (Nepali 19 / 22 px, more leading) on a **40rem measure**. **Verse, figures and section breaks keep the full 46rem column**; essay margin notes moved clear of it. Work titles 30 / 44 px. The home masthead and form headings use the scale |
| Spacing, sizing, components | Section and block spacing, the 44 px and 24 px target sizes, icon size and stroke, radii, rule widths, control height. Form controls get a 3:1 boundary by default |
| Icons | One outline set (`src/components/ui/`): `Icon` for server components; `Glyph` with named paths for client components, so each ships only the icons it uses. Decorative unless labelled. Used by the theme toggle and the menu |
| Labels | Kicker style (interface sans, tracked capitals at small-capital size), in the utilities layer so the size applies everywhere |
| Documentation | DESIGN.md sections 2 and 3 describe the implemented tokens (status: approved direction). Plan sections 9a/9b and the feature decisions Q1–Q12 are recorded |

**Changed files (18):**
- `src/styles/globals.css`, `src/styles/fonts.ts`;
- `src/components/ui/{Icon,Glyph}.tsx`, `src/components/ui/icon-paths.ts`,
  `src/components/ui/icon.test.ts`;
- `src/components/layout/{ThemeToggle,SiteNav}.tsx`;
- `src/features/reading/ReadingHeader.tsx`, `src/features/catalogue/FormPage.tsx`,
  `src/app/[locale]/page.tsx`;
- `messages/{en,ne}.json` (the colophon) and `docs/i18n/ne-ui-review.md`;
- `tests/unit/contrast.test.ts`;
- `DESIGN.md`, `docs/plans/phase-7-plan.md`, `docs/plans/phase-7-feature-proposals.md`.

**Commits:** 2ebc5ba (documents), 35dd2f7 (foundations), and the fixes 9c1c021, 9c3e8a3,
65ce408, a47ede2 and f6f20f7 (section 2).

## 2. Regressions found and fixed

All were found by the existing tests or the rendered screenshots. No test was weakened.

| Found by | Regression | Fix |
|---|---|---|
| Admin auth `publishing.spec.ts:471` | Essay margin notes overlapped the column under the new prose measure | Offset by the measure difference; full-column blocks keep the earlier offset (9c1c021) |
| Screenshots | Synthesised small capitals spaced unevenly ("RE ACTI ONS"); the colophon still named the old fonts | Kicker-style labels; colophon in both languages (9c3e8a3) |
| Lab measure | JavaScript at the 160 KB budget | Tree-shaken icon paths for client components (9c3e8a3) |
| `foundation.spec.ts`, `reader-account.spec.ts`, `publishing.spec.ts` | Header 1–5 px too wide at 320 and 768 px | Label size; navigation padding below 1024 px (65ce408, a47ede2) |
| Design review 49738960085 | `/en/poetry` scrolled sideways at 320 and 390 px: component size utilities overrode the label size | Label rule in the utilities layer (f6f20f7) |

## 3. Results

Final runs on f6f20f7, the head of the branch:

| Workflow | Run | Result |
|---|---|---|
| CI | 49743816950 | ✅ Unit 668 passed; E2E and accessibility 280 passed, 24 skipped; production build has no specimen route |
| Admin auth, Chromium and WebKit | 49743816937 | ✅ 168 passed, 8 skipped (includes the essay margin-note test) |
| Admin auth, Firefox | 49743816937 | ❌ **Firefox finding 7 only**: `reader-account.spec.ts:507` C2 "Page crashed"; the other 18 + 26 passed. Not skipped, not reported as passed |
| Design review (full scope) | 49743809240 | ✅ Artifact `design-review` (id 16973919835, kept to 2026-12-30) |

**Design review findings:**
- **P7-1 specimens:** 0 axe findings and 0 overflow; coverage complete (92 of 92 states).
- **P7-0 baseline:** 10 states with axe findings and 6 with overflow. All are present before P7-2 and assigned in section 4: the bookshelf spines' label mismatch (`home`, `home-final`), the fabricated manga chapter's dark contrast, and the admin pages at 320–390 px.
- **No new findings:** P7-2 fixed every finding it introduced. The P7-0 baseline had 10 axe states, and the specimens 0.

**Lab measurements** (mobile 412 px, Slow 4G, 4× CPU):

| Measure | Result |
|---|---|
| CLS | 0 on every page |
| LCP | 780–1440 ms |
| TBT | 71–83 ms |
| JavaScript | 156–159 KB (budget 160) |
| Fonts | 198 KB in 3 files; 226 KB in 4 files on the Nepali poem (one more Devanagari file) |

Fonts are within the Phase 7 limits (205 / 230 KB). The 120 KB JavaScript and 160 KB font targets are unchanged Phase 8 goals, not P7-2 regressions.

**Screenshots** (`design-review` artifact, `baseline/`): every public page, both languages, both themes, at 390, 820, 1440 and 3440 px. Reviewed:
- poem `ne-light-1440`;
- essay `en-dark-390`;
- poetry `en-light-390`.

The reviewed pages show:
- Gelasio and Noto Serif Devanagari;
- 44 / 30 px titles and 21 / 18 px prose;
- even tracked labels;
- the scarlet accents and accessible link colour in both themes;
- no sideways scrolling.

**Unit tests added:** contrast (20 token pairs, both themes, aliases resolved) and icons (4).

**Accessibility:**
- no new axe finding;
- focus ring 2 px in the accessible scarlet;
- form-control borders at 3:1;
- 24 / 44 px targets kept;
- icons hidden from assistive technology unless labelled;
- `lang` unchanged on every work container.

**Literary formatting:** verse, indentation and line breaks are unchanged; `publishing.spec.ts` checks that readers see the verse exactly. Artwork and figures are unchanged.

## 4. Deferred to later milestones (owner, 2026-12-16)

None of these is a functional, security or accessibility regression.

**To P7-3 and P7-4, where the components are replaced:**
- the current header, footer and catalogue layouts;
- the site name truncated in the 390 px header;
- the bookshelf spines' label mismatch (P7-0, unchanged);
- the old translation line and rules.

**Unchanged from P7-0:**
- admin overflow at 320–390 px (P7-7);
- the fabricated manga chapter's speech-bubble contrast in dark mode (author content, not site
  chrome).

**Kept open:**
- Firefox finding 7, the manga sandbox finding, and every pre-launch gate.

## 5. Readiness for P7-3

The P7-2 foundations are complete and verified. P7-3 (navigation, footer and cards) can start from these tokens, scales and icons once the owner authorises it. Until then:
- PR #15 stays a draft and unmerged;
- PR #14 stays unmerged;
- nothing is deployed;
- no migration is prepared or applied.
