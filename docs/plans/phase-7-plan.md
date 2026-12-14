# Phase 7 plan: artistic design and refinement (for the owner's review)

**Status: revision 2, 2026-12-14. Proposed, not approved.** Revision 1 (2026-12-13) was written
before FR-07 and FR-19 existed. This revision reviews the site as merged (`develop` 25eb13d).

**Authorised now (owner, 2026-12-14):** Phase 7 planning and assessment only.
- No artistic redesign starts before the owner approves the creative direction (section 13).
- Examples and demonstrations use fabricated content only.
- No valuable original work is accessed, modified or uploaded.

**Scope:** make the existing site beautiful and coherent.
- It adds no new features, **no dependencies**, no paid services and no external accounts.
- It keeps the owner-approved **hybrid full-width layout** (four width primitives).

Every proposal below is marked as one of two kinds:
- **Objective:** it follows from a defect, a standard or a budget. No taste is involved.
- **Creative:** it is a matter of taste, so the owner decides.

---

## 1. Evidence

| Source | What it shows |
|---|---|
| CI screenshots (Admin auth, fabricated content) | Home at 1920 and 390 px, menu open at 390, Poetry listing at 1920, series at 1920, Nepali poem and story at 1280, essay at 1600, chapter at 390 |
| CI performance log, Admin auth 49143179932 on 25eb13d (merged FR-07 and FR-19) | Work pages: JS **159 KB** (limit 160), fonts 199 KB (Nepali work pages 227 KB of 230), LCP 0.83–0.93 s, CLS ≤ 0.003. Home and listings: JS 156 KB. Manga: fonts 229 KB in 5 files, reported only (the work's own approved fonts, D6). PDF: JS 338 KB after pdf.js loads lazily, TBT 313 ms |
| Hosted check, 2026-12-14 | Image-only work page: one `<figure>` with three WebP copies (480, 960 and 1600 px) and alt text. Translation lines "Translated from Nepali:" and "मा पनि:" sit between the title block and the cover |
| Code | `DESIGN.md` (still "Proposed"), `src/styles/globals.css`, `src/styles/fonts.ts`, `src/components/literary`, `src/features/reading` (`TranslationLinks`, `WorkView`), `src/lib/content/doc/render.tsx` |
| Not yet seen as images | Dark theme, 320 and 3440 px, manga in both modes, PDF frame, the protected landing page, account and admin pages, and **figures and translation links in a screenshot**. Milestone P7-0 captures all of these before any creative decision |

**FR-07 and FR-19 added no client JavaScript.** The figure renderer and translation links are
server-rendered. The 1 KB of JavaScript headroom on work pages is unchanged.

## 2. The site today

### Strengths, worth keeping

- **A coherent identity.** "A book, a magazine, a library":
  - a masthead with an issue line and double rules;
  - a numbered index of recent works with dotted leaders;
  - a "browse by form" contents table;
  - spines on a shelf for collections;
  - a fleuron in the footer.
- **Quiet chrome.** Reactions and comments come after the text, never inside it.
- **Hybrid full-width layout.** It holds from 360 to 3440 px; the width tests guard it.
- **Verse fidelity.** Indentation is preserved, wrapped lines hang, and Devanagari is never
  justified. Golden tests protect this.
- **Two scripts.** Nepali is the default interface, with Devanagari numerals and dates.
- **Contrast.** Body text is AAA in both themes, and axe is clean on every template.
- **Fast pages.** LCP is under 1 s in lab conditions on every page type.
- **New features are already correct in structure:**
  - figures have alt text, real dimensions (no layout shift) and responsive `srcset`;
  - translation links name each title's own language, and the JSON-LD
    (`translationOfWork` and `workTranslation`) is in place.

### Weaknesses

*Creative assessment by Claude: the owner decides whether each matters.*

- **A familiar look.** Cream paper, a serif display face, hairline rules, small-caps labels and
  middle-dot metadata are elegant but generic. Nothing yet says *this* author, *this* library or
  Nepal.
- **Large screens feel empty.**
  - At 1920 px the shelf holds three thin spines in a wide band.
  - A series shows two works far apart.
  - The lead "Selected" work has a large title over almost nothing.
- **Unequal scripts.** In mixed titles such as "नमुना कविता (placeholder poem)", Devanagari in Noto
  Serif looks heavier and larger than the Playfair beside it.
- **Inconsistent catalogue objects.**
  - Collections are spines on the home page and cards on the Poetry page.
  - Works are rows on the home page and large tiles on listings.
- **Generic reactions.** The pill buttons are the most "app-like" element on reading pages.
- **Plain reading pages.** There is no end ornament, drop cap, chapter title page, "page N of
  M" or styled contents yet; all were deferred here.
- **Figures are bare.** An image sits in the 48rem column at full measure, with a small muted
  caption. There is no frame, no rhythm with the text around it and no treatment for dark
  theme, where a light image on near-black can glare.
- **An image-only work has no presence in the catalogue.** Its card shows a title and "1 min
  read" with no opening lines, and nothing tells a reader that the work is an image.
- **The translation line is easy to miss, and easy to confuse.**
  - It is a plain sentence between the title block and the cover.
  - It sits on a page whose header also offers "नेपाली / English". That control switches the
    *interface* language, not the work. Two different language controls look alike.

### Defects found (objective)

| # | Defect | Fix |
|---|---|---|
| D1 | The note back-link `↩` draws as a colour emoji on some systems (`render.tsx`) | Text presentation selector (U+FE0E) or an inline SVG |
| D2 | Synthetic italic on Devanagari (the form label "कविता" under "Poetry") | `font-synthesis: none` under `:lang(ne)`; emphasis by colour or size |
| D3 | Prose excerpts wrap with the verse hanging indent (listing cards use `VerseBlock` for all) | Set prose excerpts as prose (owner confirms, O2) |
| D4 | Synthetic Lora italic (OI-03) | A real italic if its bytes fit, otherwise limit italics |
| D5 | Two "language" controls look alike: the interface switch in the header and the translation link in the page | Label the translation line as being about *the work*, styled differently from the interface switch (O15) |

## 3. Fixed constraints (not up for redesign)

| Constraint | Source | Effect on Phase 7 |
|---|---|---|
| Hybrid full-width layout (four primitives) | Owner 2026-12-09; DESIGN.md 5a | Refine within the primitives; no global container returns |
| Verse rules | Hard rule 2; DESIGN.md 3 | No justification, hyphenation or Nepali quote substitution; hanging indent for verse only; golden tests unchanged |
| JavaScript ≤ 160 KB on first load | V1 limits | **Work pages are at 159 KB.** No new client JavaScript on reading pages: ornaments, drop caps, contents, page counts, figure frames and translation styling are HTML, CSS and inline SVG |
| Fonts ≤ 205 KB (≤ 230 KB on Nepali work pages) | V1 limits; OI-41 | Today 199 and 227 KB. A new face only if bytes are removed first (O6, O7) |
| LCP ≤ 2.5 s, CLS ≤ 0.1 (Slow 4G, 4× CPU) | V1 limits | Measured on every milestone. Ornaments and grain must be tiny and never the LCP element. An image-only work's LCP is its figure, so frames must not delay it |
| WCAG 2.2 AA in both themes | DESIGN.md 7 | Every colour pair computed; 24 px targets; visible focus; 320 px reflow; reduced motion |
| Security | CSP with nonces; no `dangerouslySetInnerHTML`; allow-listed renderer | No external fonts, images or CDNs; ornaments as inline SVG components; no new inline scripts |
| Media privacy | SR-04, FR-27, OI-22; migration 16 | Styling never changes which file is served. Originals are never shown. Figure copies stay behind `/media/<id>` and its per-request check |
| Protected works and caching | Phase 5 C7, Phase 6, OI-42 | Catalogue cards of protected works show the description only, with no figure or opening. No per-visitor HTML; caching unchanged |
| Translation links | FR-19, T1–T4 | Drafts, Trash and unpublished partners are never shown. `hreflang` keeps listing only the page's own locales |
| No dependencies, services or accounts | Owner | Fonts only through the existing self-hosted `next/font`; no icon or animation libraries |
| Literary content | Hard rule 1 | Specimens use fabricated, labelled placeholders. The owner may preview their own works privately, in their own session |

## 4. Artistic directions (creative, decision C1)

All three keep the same structure: masthead, index, contents, shelf, reading column. They differ
in signature.

| Area | **(a) Refined library** | **(b) Nepali letterpress** (recommended, built on (a)) | **(c) Modern literary quarterly** |
|---|---|---|---|
| Idea | Today's identity, perfected: balance, spacing, ornament. No new motifs | The same structure, with a Nepal-rooted signature: lokta-paper warmth, ornaments drawn from Devanagari calligraphy and traditional borders, Devanagari leading in the masthead | A contemporary magazine: bolder contrast, larger type, fewer rules and ornaments |
| Typography | The three current families, tuned | The same families; optionally one Devanagari **display** face for large Nepali titles, only if bytes allow | The same families at a larger scale; heavier display weights |
| Colour | Paper, ink, sepia | Paper, ink, sepia **plus one accent**: sindoor red, indigo or deep green | Near-white and near-black, with one strong accent |
| Ornament | Fleurons and rules | A custom fleuron and border motifs (inline SVG, a few hundred bytes each) | Almost none; whitespace and scale |
| Risk | Stays familiar | Must stay restrained, not folkloric | Can feel like any modern magazine |

**Recommendation: (b).** It keeps every structure the owner has accepted, and it gives the site
a signature no template has. The specimen shows all three side by side.

## 5. Typography and bilingual presentation

**Objective:**
- **O3:** no synthetic Devanagari italic.
- **O4:** a real Lora italic, only within the font limit.
- **O5:** a metric-adjusted Devanagari fallback (OI-39).
- **O6:** stop loading the Latin subset of Noto Serif Devanagari on Nepali work pages (OI-41,
  about 28 KB back).
- **O7:** subsetting and an axis review (OI-02).
- **O8:** optical balance of Devanagari beside Latin in mixed titles: per-script `size-adjust`
  and line-height.

**Creative (C3):**
- Keep Playfair Display, Lora and Noto Serif Devanagari and refine them (recommended).
- Or test one Devanagari display face for large Nepali titles, **with its byte cost shown**,
  adopted only if O6 and O7 pay for it.
- Or change the English pair.

**Bilingual rules kept:**
- Devanagari body text is set 6% larger, with line-height 1.75.
- Each title carries its own `lang`.
- Devanagari numerals and dates appear in the Nepali interface.
- Mixed titles are balanced, never merely adjacent.

## 6. Colour and light/dark themes

The base stays as it is (paper `#F5F0E6`, ink `#302C28`, night `#141414`). Candidate accents
were computed today with the WCAG formula. The accent is for ornaments, rules, the selected state
and large text; **never for body text** (C4).

| Accent | Light | On paper | On surface | Dark-theme form | On night |
|---|---|---|---|---|---|
| Sindoor red | `#9E2A1E` | 6.59:1 | 6.14:1 | `#E0806F` | 6.57:1 |
| Indigo | `#2E3F73` | 8.91:1 | 8.30:1 | `#9DB0E8` | 8.61:1 |
| Deep green | `#2F5D46` | 6.66:1 | 6.21:1 | `#8CC3A2` | 9.16:1 |
| Lokta ochre | `#8C5A17` | 5.15:1 | 4.80:1 | `#D9A45A` | 8.25:1 |
| *Current sepia-text* | `#76603F` | 5.26:1 | 4.90:1 | `#C4A27E` | 7.73:1 |

All of them pass AA even at body size.

**Themes (C5):**
- Dark as today's warm "night ink" (recommended).
- Or a neutral charcoal (`#E6E3DD` on `#1E1F22`, 12.87:1).
- A paper grain (≤ 8 KB SVG) in the light theme only, kept only if the specimen shows it is
  worth it.

**Objective:**
- **O9:** a token audit. No raw colours; every pair re-computed in both themes; the contrast
  table regenerated in DESIGN.md.

## 7. Homepage and catalogue

**Objective:**
- **O11:** empty and sparse states (no items, one, two) at 1920 and 3440 px.
- **O16:** an image-only work's card states its form in text, for example "Illustrated · 1
  image", so a work with no opening lines is not mistaken for an empty one.

**Creative:**
- **C6, homepage.** A magazine cover with a stronger lead, its opening lines visible
  (recommended); or the index first; or "issue" framing.
- **C8, catalogue objects.** One collection object (spines on the shelf, the same object
  enlarged on listings) and one work object for each density.
- **C17, image-only works in the catalogue:**
  - **(i)** a typographic treatment only: the title and the text marker (recommended for V1; no
    data change);
  - **(ii)** a small thumbnail of the first figure.
  - **(ii) is a functional change:** the catalogue query would have to return a served copy,
    never for protected works. It needs its own reviewed plan, so it is not proposed for
    Phase 7.

## 8. Reading layouts

| Form | Objective | Creative (recommendation) |
|---|---|---|
| Poem | D1; verse golden tests unchanged | **C9:** a page frame with a running head, "page N of M" inside a collection, and a custom fleuron at the end (inline SVG) |
| Story and chapter | — | **C10:** a chapter title page (number in small caps); a drop cap for Latin and a larger first line for Devanagari; contents as a book-style `<details>` drawer. All HTML and CSS |
| Essay | — | **C11:** quiet side notes in the margin from 90 rem (already built); restyle only |
| All | **O12:** a print stylesheet (text and verse, no chrome), if wanted | **C7:** a CSS-only progress hairline and a quieter header on reading pages where the browser supports scroll-driven CSS. No JavaScript |

## 9. Illustrated works, figures, captions and translation links (new in revision 2)

**Figures, objective:**
- **O14, dark theme.** A light image on near-black glares. Proposal: a 1 px rule-coloured frame
  and a slightly reduced image brightness in dark theme only (`filter: brightness(.92)`, never
  on manga, never changing the file).
- **O17, LCP.** The first figure already loads eagerly. Add `fetchpriority="high"` only when it
  is the first element of the text, which helps image-only works. Measured before and after.
- **O18, spacing.** Figures follow the vertical rhythm of the text: the same baseline unit as
  stanza and paragraph gaps, and no orphaned caption at a page break in print.

**Figures, creative (C18):**
- **Caption style:**
  - small text below the image, left-aligned with the text (recommended);
  - or centred, in small caps;
  - or in the margin on wide screens.
- **Frame:**
  - none (light) with the dark-theme frame from O14 (recommended);
  - or a thin paper mat in both themes;
  - or a hairline rule above and below.
- **Image-only work page:**
  - the title page as for a poem, then the image centred, then the end fleuron (recommended);
  - or the image first, with the title below as a caption-like plate.
- **Not proposed:** a "wide" figure breaking out of the 48rem column. Per-figure widths would
  need a document-model change, which is a feature, not styling. If wanted, it would be planned
  separately after V1.

**Translation links, objective:**
- **O15:** set the translation line apart from the interface language switch:
  - its own small heading or label ("This work in other languages" / "यो रचना अन्य भाषामा", the
    wording going to the Nepali review);
  - the partner's language name written in that language;
  - a style distinct from the header control.

**Translation links, creative (C19):**
- **Placement:**
  - a quiet line under the byline (recommended);
  - or a small "also in" plate after the text, before the reactions;
  - or both.
- **Form:**
  - text links (recommended);
  - or a typographic "language pair" marker, for example "नेपाली ⇄ English".
- **Not proposed:** a side-by-side parallel reading view. It is a new feature.

## 10. Manga and PDF

**Objective:**
- Keep the dark canvas in both themes.
- Keep the 24 px targets and visible focus on all reader controls.
- No new JavaScript. The PDF page's TBT (313 ms after pdf.js loads) is a Phase 8 INP topic,
  not styling.

**Creative (C12):**
- Restyle the reader chrome (bars, page counter, mode switch) to the chosen identity.
- A thin paper frame for PDF pages.
- The protected landing page in the same identity as a book's title page.

## 11. Desktop and mobile responsiveness

**Objective:**
- The width tests from 360 to 3440 px stay green.
- 320 px reflow is checked in P7-0.
- No horizontal scroll except manga spreads, which have an alternative.
- Touch targets are at least 24 px.
- Reading pages keep the 48rem measure.

**Creative:**
- How the home grid and the shelf use width at 1920 and 3440 px (C6, C8).
- Whether ornaments scale down or drop out at 390 px.
- The mobile menu's styling (it stays a native `<details>`).

## 12. Technical refinements (objective; no taste involved)

| # | Refinement | Why |
|---|---|---|
| O1 | Note back-link as text, not emoji | D1 |
| O2 | Prose excerpts set as prose | D3 (owner confirms) |
| O3 | No synthetic Devanagari italic | D2 |
| O4 | Real Lora italic, only within the font limit | D4, OI-03 |
| O5 | Metric-adjusted Devanagari fallback | OI-39, less layout shift |
| O6 | Drop the Latin subset of Noto Serif Devanagari on Nepali work pages | OI-41, about 28 KB |
| O7 | Font subsetting and axis review | OI-02, room for typography |
| O8 | Per-script optical balance in mixed titles | Equal visual weight |
| O9 | Token audit and contrast table | AA proof, DESIGN.md accuracy |
| O10 | Reduced-motion and focus audit of any motion | WCAG 2.3.3, 2.4.11, 2.4.13 |
| O11 | Empty and sparse states at wide widths | Pages never look broken |
| O12 | Print stylesheet for reading pages | Readers print poems (owner may decline) |
| O13 | P7-0 screenshots as the visual-regression baseline | Proof of no unintended change |
| O14 | Dark-theme figure frame and brightness | Glare on near-black |
| O15 | Translation line distinct from the interface language switch | D5 |
| O16 | Text marker on image-only work cards | Clarity in the catalogue |
| O17 | `fetchpriority` for a leading figure | LCP of image-only works |
| O18 | Figure spacing on the text's rhythm; print keeps caption with image | Typographic consistency |

## 13. Creative decisions for the owner

| # | Decision | Recommendation |
|---|---|---|
| **C1** | **Direction:** (a) refined library, (b) Nepali letterpress, (c) modern quarterly | **(b)**, built on (a) |
| C2 | Name and wordmark (the site name is still TBD) | Design the masthead system now; set the wordmark when the name is chosen |
| C3 | Typography | Keep the three families; evaluate one Devanagari display face with its byte cost |
| C4 | Accent colour | One accent: sindoor red, indigo or deep green (section 6) |
| C5 | Dark theme and grain | Warm night ink; grain in light only, if worth it |
| C6 | Homepage | Magazine cover with a stronger lead; index kept; shelf redesigned |
| C7 | Header and progress | CSS-only progress hairline and a quieter header on reading pages |
| C8 | Catalogue objects | One collection object and one work object per density |
| C9 | Poem page | Running head, "page N of M", custom fleuron |
| C10 | Story page | Chapter title page, drop cap or larger first line, contents drawer |
| C11 | Essay page | Restyle the existing side notes |
| C12 | Manga and PDF | Dark canvas kept; chrome restyled; paper frame for PDFs |
| C13 | Reactions | Typographic (words with a small mark), Nepali labels pending the wording review |
| C14 | Reader and admin pages | Reader pages fully styled; admin lightly themed, still dense |
| C15 | Motion | State-change fades only; page turn optional, shown in the specimen |
| C16 | Ornament and covers | Fleurons and typographic covers (also for social images); no stock imagery |
| C17 | Image-only works in the catalogue | Typographic treatment only (no thumbnail, no data change) |
| C18 | Figures: caption, frame, image-only page | Caption below, left-aligned; dark-theme frame only; title page, then the image, then the fleuron |
| C19 | Translation links: placement and form | A labelled line under the byline; text links |
| C20 | Specimen review mode | Screenshots from CI (recommended, no local browser), or a dev-only route the owner opens locally |

## 14. Milestones and acceptance criteria

| Milestone | Content | Owner | Live change |
|---|---|---|---|
| **P7-0** Baseline | CI screenshots: both themes and languages; 320, 390, 1280, 1920 and 3440 px; manga (both modes); PDF; protected landing; account; admin; **a figure, an image-only work, a translation link**. Byte and timing measurements per template | Results reported | None (test-only) |
| **P7-1** Specimens | Development and CI-only specimen route (`noindex`, excluded from production builds): directions (a), (b) and (c); both themes and scripts; placeholder text and the fabricated placeholder image; byte costs; contrast tables | **Decide C1–C20** | None |
| P7-2 Foundations | Tokens, typography (O3–O8), objective fixes (O1, O2, O9) | Screenshot review in the PR | Global |
| P7-3 Navigation, home, catalogue | Header, footer, masthead, home, listings, collections and series, search, empty states, O11, O16 | Screenshot review | Browsing pages |
| P7-4 Reading | Poem, story, chapter, essay; ornaments; running heads; drop caps; contents; **figures (O14, O17, O18, C18)**; **translation line (O15, C19)**; print (O12) | Screenshot review; **owner previews their own works privately** | Reading pages |
| P7-5 Manga and PDF | Reader chrome, PDF frame, protected landing | Screenshot review | Manga and PDF |
| P7-6 Reader and admin | Sign-in, account, reactions and comments (C13), admin theme (C14) | Screenshot review | Account and admin |
| P7-7 Motion and details | Fades, optional page turn, grain, typographic covers and social images | Screenshot review | Small |
| P7-8 Acceptance | Full screenshot set against P7-0; all gates; DESIGN.md "Approved" with the final tokens | **Artistic approval** | — |

**Every milestone keeps, checked in CI:**
- axe clean in both themes and languages;
- the width tests from 360 to 3440 px;
- the verse golden tests;
- JavaScript ≤ 160 KB, fonts ≤ 205/230 KB, LCP ≤ 2.5 s and CLS ≤ 0.1;
- the protected-work, media-privacy (originals never served), translation, privacy, analytics
  and search suites;
- unit coverage ≥ 80% lines;
- no new dependencies.

Firefox finding 7 stays open and is reported as it is.

**Each milestone's PR shows:**
- before and after screenshots;
- the byte and timing table;
- the contrast table for any new colour.

## 15. Accessibility, security and performance constraints (summary)

- **Accessibility:**
  - WCAG 2.2 AA in both themes;
  - alt text unchanged, and decorative images stay empty;
  - captions are real `<figcaption>`;
  - no information by colour alone;
  - 24 px targets, visible focus, 320 px reflow, reduced motion.
- **Security:**
  - CSP unchanged;
  - no external assets;
  - no `dangerouslySetInnerHTML`;
  - ornaments as inline SVG components;
  - no new inline script.
- **Privacy:**
  - no change to what is served, cached or recorded;
  - protected works expose nothing new;
  - originals never shown.
- **Performance:**
  - zero new client JavaScript on reading pages;
  - fonts only within the limits, paid for by O6 and O7;
  - every milestone measured.

## 16. Risks

- **JavaScript headroom of 1 KB on work pages.** Everything must be CSS or HTML.
- **Font budget.** A new face is affordable only through O6 and O7; costs are shown beside each
  option.
- **Taste drift.** Before and after screenshots at every PR; the owner can stop or redirect.
- **Placeholders hide real texture.** The owner judges P7-4 with their own works, privately.
  Claude never reads them.
- **Laptop limits.** Screenshots and measurements run in CI; no local browsers.
- **Progressive CSS features** (scroll-driven effects, view transitions). Unsupported browsers
  get today's behaviour, never a broken page.

## 17. Decisions requested now

1. Approve this **process and the milestones**, P7-0 to P7-8.
2. Allow **P7-0 (baseline screenshots, test-only) and P7-1 (dev-only specimen route)** to start.
   Neither changes the live site; both use fabricated content only.
3. Approve the **objective refinements O1–O18** for implementation within P7-2 to P7-4 once the
   direction is chosen. Confirm O2 (prose excerpts), O12 (print) and O14 (dark-theme figure
   brightness).
4. Optionally, an early preference on **C1** (a, b or c) and **C4** (accent), to focus the
   specimens.

The outstanding release gates are unchanged (CLAUDE.md; ROADMAP Phase 8;
`docs/status/2026-12-13-phase-0-6-completion-audit.md`, "Official closure").
