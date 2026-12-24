# P7-5 E: interaction polish, the approved plan

**Status: approved by the owner 2026-12-18** with the decisions and conditions in section 0.
E1, E2 and E3 are built one at a time, and each stops for the owner's review. This document is
the recorded scope of E2 and E3, so the planning is not repeated. Master checklist entries:
sections 3.7–3.10 (NAV, HDR, SEARCH, POL), plus ACCT-05.
**Visual comparisons (local, not published):**
`..\Phase 7 design evidence\P7-5 E proposal\comparisons.html` and `comparisons-full.png`
(OD-06 link hover; OD-13 search introduction; a sketch of the desktop search panel).

## 0. The owner's decisions and conditions (2026-12-18)

- **OD-06, option A:**
  - the thin scarlet underline on link hover;
  - the original text colour, a subtle 150 ms animation, visible keyboard focus and the existing
    current-page marks are kept;
  - with reduced motion the underline shows at once;
  - no layout shift, excess decoration or unnecessary movement.
- **OD-13, option S2:**
  - the heading and the literary introduction are kept;
  - the scarlet rule and the repeated "Browse by form" are removed, but "Browse by form" stays in
    the no-results state;
  - the rounded field, category filters, collapsible tips and Recently published are kept.
- **Placeholders approved (provisional):** "Search titles and collections" / "शीर्षक वा सङ्ग्रह
  खोज्नुहोस्". They go on the owner's Nepali review list and are checked at 320 px in both
  languages, with no clipping or unintended wrapping.
- **E3 details from the owner's interaction brief (2026-12-17), kept:** the "See all" links name
  their kind ("See all poems" / "सबै कविता हेर्नुहोस्", and so on, reusing existing wording
  where it exists).
- **Technical conditions:**
  - no added JavaScript on text work or chapter pages: the accepted Batch C bytes (work
    163,819 B, chapter 163,799 B) are preserved, and the script composition is checked as well
    as the total;
  - nothing is compensated by removing unrelated functionality;
  - no raised limits or weakened tests;
  - E2's script loads only on the approved listing and search pages;
  - E3's phone menu genuinely prevents background scrolling and keyboard access, restores focus
    and the scroll position, and works without JavaScript;
  - the desktop panel is tested for keyboard, focus, Escape, outside click and fallback;
  - protected-work restrictions and search privacy are preserved.
- **Evidence:** before and after pictures under
  `..\Phase 7 design evidence\P7 Interaction Review` (owner's brief).
- **Publication:** the safe local preparation (section 9) is approved and done (2026-12-18). The
  prepared commits go out with E1's push. The squash-merge recommendation still needs its own
  approval.

## 1. The constraint that shapes the whole milestone

The header's interactive code (`src/components/layout/SiteNav.tsx`: the phone menu, the search
link, the account picture) is one shared script loaded on **every** page, text reading pages
included. Anything added to it would add script to work and chapter pages, which the owner's
standing rule forbids. The proposal therefore builds:

- **the phone menu** on the existing native `<details>` element and its existing small script
  (Escape, outside tap, focus return). Full screen, scroll lock and hiding the page behind it are
  done in CSS (`:has(.site-menu[open])`). Hidden content (`visibility: hidden`) also leaves the
  keyboard order and the screen-reader tree, so focus cannot wander behind the menu, without any
  script;
- ~~**the desktop search panel**~~ (SUPERSEDED by the owner 2026-12-18: no panel; the pill opens
  the search page) with the browser's native popover. Opening, Escape, outside click,
  focusing the field (`autofocus`) and returning focus to the pill all come from the browser, with
  no script. Where a browser lacks popovers (for example Safari before 17), CSS
  (`@supports selector(:popover-open)`) shows a plain link to the search page instead;
- **the theme switch and the account picture inside the phone menu** with the existing
  components, placed a second time and shown per screen width. The same code means no new bytes;
- **the returning header** as a separate small script that **only** the listing pages load;
- **all hover, press and motion feedback** in CSS only.

**Byte rule for this milestone:** first-load JavaScript on the work page and the chapter page
must not exceed the accepted Batch C figures (163,819 B and 163,799 B). Any rise is reported as a
failure of the rule, never accepted silently. Listing pages may grow by the returning-header
script only, within the 160 KB limit (the check passes up to 164,351 B; home is 160,493 B and
search is 160,779 B today).

## 2. Sub-batches

Three sub-batches, in the order of the owner's brief. Each one has targeted local checks, **one
push**, the required CI checks, pictures saved locally, a short report, then a stop for review.

### E1: small feedback (Part 1). CSS only on every page

| What changes | Entries |
|---|---|
| One consistent set of states for buttons and icon buttons: hover, focus, pressed (a 0.98 scale), disabled, busy | POL-01 |
| Cards and Read next: the title takes the hover treatment, the arrow moves 3 px, the cover rises 2 px; no zoom, no new shadows | POL-02 |
| The link hover the owner chooses (OD-06), applied the same way to the header, footer, cards, Read next and text links | POL-03 |
| Footer (Option C kept): alignment, spacing, wrapping at 320 px, a 4° logo tilt on hover | POL-04 |
| "Back to top" / "माथि जानुहोस्": a plain footer link to the top of the page that moves focus there; no floating button | POL-05 |
| Reaction acknowledgement on the tapped reaction only. A CSS transition runs only when the state changes, so it never plays on page load. No script change in the reactions island | POL-06 |
| Hover only on devices with a real pointer (`@media (hover: hover) and (pointer: fine)`); touch targets checked toward about 44 px where practical | POL-07 |
| Motion ≤ 200 ms (the 300 ms reaction exception stays as recorded in DESIGN.md); none with reduced motion; no endless, scroll-linked or page-wide theme animation | POL-08 |

### E2: the returning header (Part 2)

- **Pages:** home, the four catalogues, Recently published, the Collections & Series index,
  collection and series pages, and Search. All other pages keep today's header and **download
  none of this script**.
- **Behaviour:** on those pages the header sticks to the top. It slides away after a deliberate
  downward scroll and returns after a deliberate upward scroll. The threshold is 12 px (the brief
  asks for more than 10 px; recorded in the report). The slide lasts 200 ms with an ease curve.
  The preview line scrolls away with the page.
- **Never:**
  - hides while the menu or search panel is open, or while focus is inside the header;
  - covers a focused element or an anchor target (scroll padding follows the header);
  - reacts to overscroll bounce;
  - flickers, shifts the layout, or does work on every scroll event (one passive listener and
    one animation frame);
  - animates with reduced motion: it shows or hides instantly.
- **Entry:** HDR-01.

### E3: navigation and search (Part 3)

| What changes | Entries |
|---|---|
| ~~Phone top bar becomes Logo · ने/EN · Search · Menu; theme and account move into the menu~~ **SUPERSEDED (owner, 2026-12-18): the existing header stays as it is (Logo · Search · Menu · ने / EN · Theme · Account); theme and account are never moved into or duplicated in the menu** | NAV-01 |
| Full-screen phone menu below the preview line: logo and close; large rows कविता, कथा, लेखन, चित्रकथा, सङ्ग्रह र शृङ्खला with scarlet outline icons, thin separators and scarlet arrows, the whole row tappable. Bottom area on a slightly different background: account (picture or initial) and theme. Scroll lock, focus kept inside, Escape and focus return, position kept, no-script fallback, 320 px, reduced motion. No nested menus | NAV-02 |
| The search icon shows the scarlet active state on the search page (the page itself is unchanged as the phone's search destination) | SEARCH-01 |
| One rounded field: magnifier, a short placeholder that is never cut off, clear button, round scarlet submit arrow inside with an accessible name; the separate large button is removed | SEARCH-02 |
| The language row is removed and both languages are always searched. Old `?lang=` addresses still open without error, the parameter simply ignored | SEARCH-03 |
| "See all" only when more than six works of the chosen kind exist (All → Recently published; a form → its catalogue). Collections keeps showing all | SEARCH-05 |
| Results: compact rows with covers or form icons, time or chapter count, thin separators, scarlet diagonal arrows, the result count, a helpful no-results state, less empty space. The existing collapsible tips are kept | SEARCH-06 |
| The search introduction the owner chooses (OD-13) | SEARCH-07 |
| ~~Desktop: a cream pill (dark version in dark theme) with a magnifier and "Search" / "खोज". It opens a small panel with the focused field, shortcuts to the four forms and Collections & Series, and a close button. Escape, outside click and focus return work; Enter opens the results page; the plain link remains where popovers are not supported. No live results, history, popular searches or tracking~~ **SUPERSEDED (owner, 2026-12-18, E3 decision update):** the pill stays and opens the search page directly, like the phone's search icon; no popover panel | SEARCH-08 |
| Phone theme persistence: reproduce the owner's observation (an icon tap with no effect; the device theme applied after a refresh). Fix it only if it is real and the fix is byte-neutral; otherwise report it | ACCT-05 |

## 3. What already exists and is preserved

- **Header and menu:**
  - the P7-3 desktop header (logo, four forms with the scarlet current mark, ने/EN, theme,
    account picture);
  - the menu works without script;
  - the `/search` link.
- **Footer:** the Option C footer.
- **Search:**
  - the engine, ranking and protected-work rules, with no query logging (FR-22);
  - the sideways filter row and the selected filter kept in view (P7-5 B);
  - the six newest works, Collections showing all, the collapsible tips;
  - the "Find something *to read*." heading.
- **Reading pages:**
  - the reactions and comments behaviour;
  - the ending order (accepted 2026-12-17).
- **Every accepted reading, manga and PDF behaviour.**
- **Rules:** the true 404s, the analytics page-kind beacon, the JavaScript and font budgets.

## 4. Outside this milestone

These are untouched in P7-5 E:

- **Reading features (P7-5 F):** the chapter sidebar and phone chapter list, Start/Continue
  reading, reading times, collection membership and discovery, the manga landing.
- **P7-6:** the manga and PDF items, the protected pages, AUTH-01 and AUTH-03.
- **P7-7:** sign-in and account presentation (P7-7 A and B), comment avatars, the Author Studio.
- **Phase 8 and the owner:**
  - About, Contact, Privacy and Terms content, and the final brand;
  - migrations 17 and 18;
  - physical devices, screen-reader listening, hosted checks.
- **Not authorised in any sub-batch:** a migration, a dependency, a raised limit, a merge, a
  deployment, a deletion.

## 5. Acceptance criteria (each sub-batch)

1. **Scope:** only the entries listed for the sub-batch change; nothing accepted is rebuilt.
2. **Script:** no added script on text reading pages (exact bytes on the work and chapter
   pages). The returning-header script is absent from every non-listing page, checked by the
   scripts each page loads. Every page stays within the budgets.
3. **Matrix:** English and Nepali, light and dark and the device theme, at 320, 390, 487, 820,
   1440 px and the ultra-wide width, short windows and 200% zoom.
4. **Input and motion:** keyboard only, touch and reduced motion.
5. **Accessibility:** axe clean, visible focus, no focus hidden behind sticky or full-screen
   layers (WCAG 2.4.11), targets of at least 24 px.
6. **Without script:** the menu, search and links still work with JavaScript disabled.
7. **CI:** the required checks are green. Firefox finding 7 is reported as it stands, never
   skipped; any new Firefox failure is a defect.
8. **Evidence:** before and after pictures saved locally under `..\Phase 7 design evidence`. A
   short report lists the limitations carried forward.

## 6. Testing strategy

- **Locally (8 GB laptop):** one heavy task at a time. Typecheck, lint and unit tests, then only
  the affected Chromium specs with one worker. No lingering servers.
- **New end-to-end checks:**
  - **E1:** computed hover and pressed styles under a real-pointer media setting; no hover style
    under touch emulation; reduced motion removes transitions; Back to top moves focus; the
    reaction acknowledgement does not play on page load.
  - **E2:** hide after scrolling down, return after scrolling up, stays visible with the menu
    open or focus inside, anchors not covered; the script is absent on work, chapter, manga, PDF
    and account pages.
  - **E3:**
    - the full-screen menu: the page behind is hidden from keyboard and screen readers; Escape
      and focus return; scroll position kept; the no-script fallback;
    - the desktop panel: opens with the field focused; Escape and outside click; Enter reaches
      the results page;
    - search: an old `?lang=` address opens without error, and "See all" appears only above six
      results.
- **In CI:** the required checks plus the design review, with a storage check first (the 300 MB
  artifact limit). Pictures are kept locally if storage is short.
- **Budgets:** an exact byte comparison for the work, chapter, home, search, manga and PDF pages
  against Batch C.

## 7. Decisions (answered 2026-12-18; see section 0)

| ID | Question | Options | Recommendation |
|---|---|---|---|
| OD-06 | Link hover | **A:** thin scarlet underline drawn in for 150 ms · **B:** colour only | **A:** a second cue beyond colour, and less red on the page (comparison picture) |
| OD-13 | Search page introduction | **S1:** as today · **S2:** keep the heading and the introduction line; remove the scarlet rule and "Browse by form" · **S3:** heading only | **S2:** keeps the page's literary voice and removes repetition. "Browse by form" stays in the no-results state in every option |
| — | Shorter search placeholder (it must never be cut off) | "Search titles and collections" / "शीर्षक वा सङ्ग्रह खोज्नुहोस्" | Accept as provisional; it joins the Nepali wording review |
| — | Approval of P7-5 E | All three sub-batches, or only E1 first | Approve all three; each still stops for review |

Routine choices are made during implementation and reported: the exact threshold, the easing
curve, the spacing and the icon sizes.

## 8. New wording (provisional, for the Nepali review)

"Back to top" / "माथि जानुहोस्" · the shorter placeholder · the labels of the menu's bottom area
("Theme" / "थिम", "Account" / "खाता", reusing existing strings where they exist). Each new string
is added to `docs/i18n/ne-ui-review.md`.

## 9. Safe publication method (approved and done 2026-12-18)

### 9.1 Findings: the complete outgoing history, checked 2026-12-18

- **Local commits not yet on GitHub:**
  - 7f84aa6 (Batch C report);
  - e3c2fcf (test fix);
  - **8eec16a (acceptance notes, and the private brief added)**;
  - 7b3b450 (reconciliation);
  - the clarification commit that follows.
- **The private brief and the conversation names are in 8eec16a only.** They have never been
  pushed. Later commits remove every reference to the brief, but 8eec16a would still carry it if
  pushed as it is.
- **The laptop path with the Windows user name** was already pushed in the PR branch
  `design/p7-5-reading` (8 commits, 7 files). It is **not on `develop`**. The current documents
  now use the relative `..\Phase 7 design evidence`.

### 9.2 Proposed method (no force-push, no change to anything already on GitHub)

1. **Keep the original safely.** Create a local-only branch, `local/p7-5-d-with-brief`, at
   today's tip. It is never pushed. Add the brief's path to `.git/info/exclude` so it can never
   be added again. The file itself stays where it is, untouched.
2. **Rebuild only the unpushed commits** on a new local branch from
   `origin/design/p7-5-reading`, in the same order and with the same messages:
   - 7f84aa6 and e3c2fcf unchanged;
   - 8eec16a **without the brief file**, and with the private brief referred to only by
     description;
   - the reconciliation and clarification commits unchanged.
3. **Verify before any push:**
   - the final file tree must be identical to today's, minus the brief;
   - a scan of every outgoing patch must find none of the private markers: the conversation
     names, the assistant's name, the Windows user name and the brief's file name (the exact
     list stays local);
   - every scan must be empty.
4. **Push normally.** The rebuilt branch extends the GitHub branch, so the push is a plain
   fast-forward: no force-push and nothing published is rewritten. It goes with the first
   authorised push of P7-5 E (E1), not as a push of its own.
5. **Already-published path:**
   - The path stays in the earlier PR #18 commits.
   - Removing it there would need a force-push and GitHub's help to clear cached copies. That is
     disproportionate for a folder name, so it is **not recommended**.
   - **Recommended:** merge PR #18 into `develop` later as a single squashed commit, so the
     permanent history of `develop` never contains the path.
   - The merge needs its own approval.

**Approval requested:** steps 1–4, a rewrite of **local, unpushed** history only, and the squash
recommendation in step 5, to be decided when PR #18 is merged.
