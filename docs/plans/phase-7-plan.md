# Phase 7 plan: artistic design and refinement (for the owner's review)

Status: **proposed 2026-12-13, not approved.** Nothing in this plan is implemented. Artistic
implementation starts only after the owner approves the design direction (section 5). Option B,
the gate before Phase 7, passed on 2026-12-13.

Scope (ROADMAP Phase 7): the visual and typographic refinement deferred from earlier phases. That
means making the existing site beautiful and coherent. It adds **no new features**, **no
dependencies**, no paid services and no external accounts.

## 1. Review of the site as it is today

### Evidence

- **Screenshots.** CI screenshots of the placeholder site from Admin auth 49072475304 on
  `develop`, all with fabricated content:
  - home at 1920 and 390 px, with the menu open at 390;
  - the Poetry listing at 1920;
  - a series at 1920;
  - a Nepali poem and a Nepali story at 1280;
  - an essay at 1600;
  - a chapter at 390.
- **Sources.** `DESIGN.md`, still marked "Proposed" since 2026-12-02; `src/styles/globals.css`
  and `src/styles/fonts.ts`; the components in `src/components/literary`.
- **Open items.** ROADMAP OI-02, OI-03, OI-39, OI-41 and the Phase 6 review F3.
- **Not yet seen.** Dark theme, manga, PDF, account and admin pages, and 320 px. Milestone P7-0
  captures these before any decision.

### What already works

These strengths are worth keeping:
- **A coherent identity.** "A book, a magazine, a library" reads clearly:
  - a masthead with an issue line and double rules;
  - an index of recent works with numbered rows and dotted leaders;
  - a "browse by form" table of contents;
  - spines on a shelf for collections;
  - a fleuron in the footer.
- **Quiet chrome.** The navigation is calm, and reactions and comments sit after the text.
- **Width primitives.** The hybrid full-width layout uses four primitives (`layout-full`,
  `layout-wide`, `layout-reading`, `layout-viewport`) and holds from 360 to 3440 px.
- **Verse fidelity.** Indentation is preserved, wrapped lines hang, and Devanagari is never
  justified. Golden tests protect all of this.
- **Equal treatment of the two scripts.** The Nepali interface, Devanagari numerals and dates,
  and both scripts in one title.
- **Contrast.** Body text is AAA in both themes, and axe is clean on every template.

### What is weak

This is the reviewer's assessment. Whether each point matters is the owner's call.

- **A familiar look.** Cream paper, a serif display face, hairline rules, small-caps labels and
  middle-dot metadata are elegant but common: the Frontend Design evaluation (2026-12-10) named
  this exact combination a generated-design "tell". The site has no visual signature of its own
  yet, nothing that says Nepal, this author, this library.
- **Large pages feel empty.**
  - At 1920 px, the collection shelf on the home page holds three thin spines in a wide empty
    band.
  - A series page lists two works in two far-apart columns.
  - The lead "Selected" work has a large title over almost no text.
- **Two scripts, unequal weight.** In mixed titles, Devanagari in Noto Serif sets visibly
  heavier and larger than Playfair beside it, as in "नमुना श्रृङ्खला (placeholder series)". The
  scripts sit side by side instead of being balanced.
- **Inconsistent catalogue objects.** Collections appear as **spines** on the home page but as
  **index cards** on the Poetry page. Works appear as rows on the home page and as large-title
  tiles on listings.
- **Generic reactions.** The pill buttons are the most "app-like" element on the reading pages.
- **Reading pages are correct but plain.** There is no end ornament, no drop cap, no chapter
  title page, no "page N of M" and no styled contents (all deferred here by DESIGN.md
  section 4).

### Objective defects found in the review

- **The note back-link draws as a colour emoji.** It is the bare `↩` character at
  `src/lib/content/doc/render.tsx:182`. It needs a text-presentation selector (U+FE0E) or an
  inline SVG.
- **Synthetic italic on Devanagari.** The Nepali form label under "Poetry" (`कविता`) is slanted
  by the browser. Devanagari has no italic, so it should be set upright, with a different colour
  or size if emphasis is needed.
- **Prose excerpts wrap with the verse hanging indent.** Listing cards render every excerpt
  through `VerseBlock`, so a wrapped prose excerpt or description looks like authored
  indentation. Prose excerpts should be set as prose. The owner confirms in decision O2.
- **Synthetic Lora italic** (OI-03). Italic text is slanted by the browser, not drawn from
  Lora's real italic.

## 2. Fixed constraints (not up for redesign)

| Constraint | Source | Effect on Phase 7 |
|---|---|---|
| Hybrid full-width layout (four primitives) | Owner, 2026-12-09; DESIGN.md 5a; width tests | Refine inside the primitives; never reintroduce a global container |
| Verse rules | Hard rule 2; DESIGN.md 3 | No justification, hyphenation or quote substitution in Nepali; hanging indent only for verse; golden tests unchanged |
| **JavaScript ≤ 160 KB** compressed | V1 limits | **Work and chapter pages are at 159 KB.** Phase 7 adds **no client JavaScript** to reading pages: ornaments, drop caps, contents and page counts are HTML, CSS and inline SVG only. Anything interactive must first save the bytes it costs |
| **Fonts ≤ 205 KB** (Nepali work pages ≤ 230) | V1 limits; OI-41 | Today 199 KB and 227 KB. **No new font family unless bytes are removed first**; a new face must be paid for by subsetting (OI-02) or replace one |
| LCP ≤ 2.5 s, CLS ≤ 0.1 (Slow 4G, 4× CPU) | V1 limits | Measured on every milestone; decorative images and grain must be tiny and never the LCP element |
| WCAG 2.2 AA in both themes | DESIGN.md 7; axe on every template | All colours checked; 24 px targets; visible focus; 320 px reflow; reduced motion |
| Security | CSP with nonces; no `dangerouslySetInnerHTML`; allow-listed renderer | No external fonts, images or CDNs (`font-src 'self'`); ornaments as inline SVG components; no new inline scripts |
| Privacy and protected works | Phase 5 C7, Phase 6, OI-42 | No visual change may expose protected text (catalogue cards show the description only), add per-visitor HTML, or alter caching |
| No dependencies, services or accounts | Owner | Fonts only through the existing self-hosted `next/font`; no icon or animation libraries |
| Literary content | Hard rule 1 | Specimens use fabricated, labelled placeholders only. The owner may preview with their own works in the development app, privately, under their own session |

## 3. How the design is decided

1. **Baseline (P7-0, objective).** Extend the existing CI screenshot set to cover both themes,
   both languages, 320 / 390 / 1280 / 1920 / 3440 px, manga (both modes), PDF, a protected
   landing page, account pages and the admin dashboard. The images are produced in CI, so no
   local browser is needed, and they are reviewed in the run's artifact. This is a test-only
   change.
2. **Direction specimens (P7-1).**
   - Claude builds the 2 or 3 directions in section 5 (C1) as a **specimen page**: one route,
     available only in development and CI builds (`noindex`, excluded from production). It
     shows the home masthead, a listing row, a poem, a story opening, an essay note, a
     collection object, reactions, both themes and both scripts, with placeholder text.
   - CI screenshots it, and the page reports each direction's font bytes.
   - The live pages do not change.
3. **Owner decisions.** The owner chooses a direction and answers the creative questions in
   section 5, against the specimen screenshots.
4. **Implementation milestones (P7-2 to P7-7).** Each milestone goes through a PR with:
   - before and after screenshots;
   - axe, contrast, width, verse-golden and performance checks;
   - the owner's look at the screenshots before the merge.
5. **Artistic acceptance (P7-8).** The owner approves the whole design. DESIGN.md moves from
   "Proposed" to "Approved", with the final tokens.

## 4. Objective improvements (technical; no taste involved)

These follow from standards, budgets or defects. Implementation still waits for the owner's
approval of this plan; they need no artistic choice.

| # | Improvement | Why |
|---|---|---|
| O1 | Note back-link as text, not emoji (U+FE0E or SVG) | Defect: inconsistent rendering across systems |
| O2 | Prose excerpts set as prose; hanging indent only for verse excerpts | Defect: verse rule applied to prose (owner to confirm) |
| O3 | No synthetic italic for Devanagari (`font-synthesis: none` under `:lang(ne)`); upright emphasis instead | Typographic correctness |
| O4 | Real Lora italic (OI-03), only if its bytes fit the font limit | Correct italics. Otherwise italics are limited to where they matter |
| O5 | Metric-adjusted Devanagari fallback (OI-39) | Less layout shift while fonts load |
| O6 | Stop loading the Latin subset of Noto Serif Devanagari on Nepali work pages (OI-41, 28 KB) | Restores font headroom (227 → about 199 KB) |
| O7 | Font subsetting and axis review (OI-02): fewer weights, unicode-range | Room for any typographic addition; towards the 160 KB font target |
| O8 | Optical balance of Devanagari beside Latin in mixed titles: per-script `size-adjust` and line-height | The scripts look the same size and weight (the metric part; the final feel is reviewed in C3) |
| O9 | Token audit: no raw colours; every colour pair checked in both themes; contrast table regenerated | DESIGN.md accuracy; AA proof |
| O10 | Reduced-motion and focus audit of any new motion | WCAG 2.3.3 and 2.4.11/2.4.13 |
| O11 | Empty and sparse states: one item, two items, no items, at 1920 and 3440 px | Pages should not look broken with little content (the visual answer is C6 and C8) |
| O12 | Print stylesheet for reading pages: text and verse only, no chrome | Readers print poems; small CSS-only cost (owner may decline) |
| O13 | Visual regression: P7-0 screenshots kept as the baseline for every later milestone | Proof of "no unintended change" |

## 5. Creative decisions for the owner

Each decision lists options and Claude's recommendation. Nothing is chosen until the owner
decides.

| # | Decision | Options | Recommendation |
|---|---|---|---|
| **C1** | **Visual identity direction** | **(a) Refined library:** today's book, magazine and library identity, perfected (balance, ornament, spacing), with no new motifs. **(b) Nepali letterpress:** the same structure with a Nepal-rooted signature: lokta-paper warmth, ornaments drawn from Devanagari calligraphy and traditional borders, a deep red or indigo accent, Devanagari leading in the masthead. **(c) Modern literary quarterly:** bolder contrast, larger type, fewer rules and ornaments, a more contemporary magazine | **(b)**, built on (a). It keeps every structure the owner has accepted and gives the site a signature no template has. The specimen shows all three |
| C2 | Name and wordmark | The site name is still TBD (`{{SITE_NAME}}`). The masthead can carry a temporary wordmark or wait | Design the masthead **system** now (sizes, rules, issue line) and set the wordmark once the name is chosen |
| C3 | Typography | Keep Playfair Display + Lora + Noto Serif Devanagari and refine them; or test a Devanagari **display** face for large Nepali titles, only if bytes allow; or change the English pair | Keep the three families and refine them. Evaluate one Devanagari display face in the specimen **with its byte cost shown**; adopt it only if O6/O7 pay for it |
| C4 | Colour palette | Keep paper, ink and sepia; add **one** accent (sindoor red, indigo or deep green) for ornaments and the selected state only; or a cooler palette | Keep the base and add one accent, never for body text. All pairs computed for AA |
| C5 | Light and dark themes | Dark as a warm "night ink" (today) or a neutral charcoal; paper grain in light only (DESIGN.md 8) or none | Warm night ink. A tiny grain (≤ 8 KB SVG) in light only, if the specimen shows it is worth it |
| C6 | Homepage composition | Magazine cover (a lead work with its opening lines, large); index-first (recent works first); "issue" framing (a curated set per issue) | A magazine cover with a stronger lead (opening lines visible), the index kept, and the shelf redesigned (C8). Sparse at ultrawide resolved in all cases |
| C7 | Navigation and header | Today's calm bar; the hide-on-scroll header and reading progress line promised in DESIGN.md (zero-JS CSS scroll-driven effects in supporting browsers; no effect elsewhere); or none of these | **CSS-only:** progress hairline and quieter header on reading pages where the browser supports it. No JavaScript is added (work pages are at 159 of 160 KB) |
| C8 | Catalogue design | Unify collections as **spines** everywhere, as **cards** everywhere, or spines on the home shelf and an index elsewhere; works as rows or tiles | One collection object (spines on the shelf, the same object enlarged on listings) and one work object per density. Decided from the specimen |
| C9 | Poetry reading | A page frame (subtle margins and running head), "page N of M" inside a collection, an end ornament (which fleuron: ❦, or a custom SVG drawn for the site), title treatment | Running head, "page N of M" and a custom fleuron (inline SVG, a few hundred bytes) |
| C10 | Story reading | A chapter title page (number in small caps); a drop cap for Latin and a larger first line for Devanagari (DESIGN.md 4); contents as a book-style `<details>` drawer | All three, CSS and HTML only |
| C11 | Essay reading | Side-note style, pull quotes (if the author uses them), note markers | Quiet side notes in the margin from 90 rem (already built); restyle only |
| C12 | Manga and PDF | The manga canvas stays dark in both themes (DESIGN.md 4); chrome styling; the PDF "paper frame" | Keep the dark canvas; restyle the chrome to the new identity; a thin paper frame for PDFs |
| C13 | Reactions and comments | Keep pills; typographic reactions (words with a small mark, no boxes); or icons with labels | Typographic, keeping the provisional Nepali labels pending the wording review. Text and state are never conveyed by colour alone |
| C14 | Reader and administrator interfaces | Reader account pages follow the public identity; the admin follows it lightly or stays utilitarian (system stack for dense tables, DESIGN.md 3) | Reader pages fully styled; the admin lightly themed (colours and type) but dense and functional |
| C15 | Motion | None; ≤ 200 ms fades for state changes (DESIGN.md 1); a page-turn transition for poems in a collection (CSS view transitions, reduced-motion aware) | State-change fades only. The page turn is optional: Claude shows it in the specimen, and the owner decides |
| C16 | Ornament and imagery | Fleurons and rules only; typographic covers for text-only works (also for social images, DESIGN.md 8); illustrations | Fleurons plus typographic covers. No photography or stock imagery |

## 6. Milestones

| Milestone | Content | Owner involvement | Visual change to the live site |
|---|---|---|---|
| **P7-0** Baseline | Extended CI screenshot set (section 3.1); measurements of current fonts and JavaScript per template | None (results reported) | None |
| **P7-1** Directions | Specimen route with directions (a), (b) and (c); byte costs; contrast tables | **Choose C1–C16** | None (development and CI only) |
| **P7-2** Foundations | Tokens (palette, accent, dark theme), typography (O3–O8), the objective fixes (O1, O2, O9) | Screenshot review in the PR | Global: colours, type, spacing |
| **P7-3** Navigation, home, catalogue | Header and footer, masthead system, home composition, listings, collections and series, search results, empty states (O11) | Screenshot review | Public browsing pages |
| **P7-4** Reading | Poem, story and chapter, essay; ornaments, running heads, "page N of M", drop caps and first lines, contents drawer; print (O12) | Screenshot review **with the owner's own works in their session** (private) | Reading pages |
| **P7-5** Manga and PDF | Reader chrome, frames, the protected landing page | Screenshot review | Manga and PDF pages |
| **P7-6** Reader and admin | Sign-in, sign-up, account, comments and reactions (C13), admin theme (C14) | Screenshot review | Account and admin |
| **P7-7** Motion and details | Fades, optional page turn, grain, typographic covers and social images (C15, C16) | Screenshot review | Small |
| **P7-8** Acceptance | Full screenshot set against P7-0; all gates; DESIGN.md approved with final tokens | **Artistic approval** | – |

**Every milestone must keep, unchanged and checked in CI:**
- axe clean in both themes and languages;
- the width tests from 360 to 3440 px;
- the verse golden tests;
- JavaScript ≤ 160 KB, fonts ≤ 205/230 KB, LCP ≤ 2.5 s and CLS ≤ 0.1, measured;
- the protected-work, privacy, analytics and search suites;
- no new dependencies.

Firefox finding 7 stays open, as before. Phase 7 changes nothing in the account-deletion
journey.

## 7. Risks

- **JavaScript headroom on work pages (1 KB).** Any interactive idea must be CSS or HTML, or
  first find savings. The plan assumes zero new JavaScript on reading pages.
- **Font budget.** A new face is affordable only through O6 and O7. The specimen shows bytes
  beside each option.
- **Taste drift.** Each milestone shows before and after screenshots; the owner can stop or
  redirect at any PR.
- **Placeholder content.** Placeholders hide how real poems look. The owner judges P7-4 with
  their own works privately. Claude never reads them.
- **Laptop limits.** All screenshots and measurements run in CI; no local browsers.
- **Unsupported CSS features** (scroll-driven effects, view transitions). These are progressive
  enhancements only: unsupported browsers get today's behaviour, never a broken page.

## 8. Decisions requested now

1. Approve this **process and the milestones**, P7-0 to P7-8.
2. Allow **P7-0 and P7-1** to start. They add test screenshots and a development-only specimen
   route, with no change to the live site.
3. Say whether the **objective improvements O1–O13** may be implemented within P7-2 once the
   direction is chosen, or each separately. Confirm O2 (prose excerpts) and say whether O12
   (print) is wanted.
4. Optionally, an early preference on **C1** (a, b or c), which focuses the specimens.

Outstanding pre-launch gates are unchanged (CLAUDE.md, ROADMAP Phase 8).
