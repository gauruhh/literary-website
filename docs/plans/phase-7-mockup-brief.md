# Mockup brief: references and approved visual rules

**Date:** 2026-12-26. **For:** the owner and the owner's technical lead, who design and approve the
remaining Phase 7 interfaces together. Nothing in this brief is an implementation authorisation.

**When sources disagree, the newest owner decision wins:** (1) decisions in `phase-7-plan.md` 9a and 9b and
the master checklist; (2) the accepted, built site; (3) the accepted specimens; (4) the reference pictures.
The pictures are the oldest source. Section 2 lists what in them is out of date.

## 1. Existing references

The pictures are on the owner's laptop only, in `docs/design/references/`. They are not in the repository.

| Folder | Pictures | Use for new mockups |
|---|---|---|
| 01 brand identity | palette and typography; poetry heading | Colours, and the character of the type |
| 02 shared components | navigation and footer; reactions and comments; guest prompt; continue reading; **avatar placement** | Avatar placement: approved, set 3. The others are built |
| 03 homepage, 04 catalogues, 05 reading pages, 06 collections, 08 search | 11 pictures (two are marked as earlier concepts) | Built and accepted: match the site, not the pictures |
| 09 authentication | sign in (phone); create an account (desktop) | **Set 2**: reviewed direction |
| 10 reader account | Profile; Privacy (both desktop) | **Set 3**: reviewed direction |
| 11 protected works | locked page for a guest | **P7-6 C**: compare with the built screens |
| 12 Author Studio | dashboard (two), works list, actions menu and favourites, new work, editor, focus mode | **Sets 4 to 6**: concepts only, not approved |
| 13 system states | page not found | **P7-6 C** |

Also available, on the laptop:

- **Specimens** (accepted 2026-12-16) in the design evidence folder, "P7-0 and P7-1 accepted": both languages,
  both themes, four widths. Among them: sign in, create an account, account (Profile), protected work, 404 and
  a system sheet.
- **Pictures of the built protected screens** for the P7-6 C review: folder "P7-6 B", 16 states in four views.
- **The live design** of the accepted pages: the best source for spacing, cards, headings and buttons.

No reference exists for: error, loading, offline and confirmation; password recovery; Preferences, Protected
works and Security in the account; Studio pages other than the seven pictures; any Studio phone or dark view.

## 2. Out of date in the pictures: do not copy

| In a picture | Now |
|---|---|
| Sketched smiley, name and signature | Placeholder ring and "Untitled", until the owner supplies the original artwork and final name (D2) |
| Footer links to About, Contact, Privacy, Terms | Not shown until the pages and the owner's texts exist (D8) |
| Search as a plain word in the header | Desktop: a rounded search field that opens the search page. Phone: an icon |
| Phone header in another order | Mark · Search · Menu · ने / EN · Theme · Account (NAV-01, frozen) |
| Theme, account or search inside the phone menu | Never: four forms and Collections & Series only |
| Long dates ("3 December 2026") | "3 Dec 2026"; "३ डिसेम्बर २०२६" |
| Fully rounded buttons (404 picture) | 4 px corners. Only the search field, filter chips and round icon buttons are fully rounded |
| Muted text #71695F | #685F56 (the old one is too weak on panels) |
| Text sizes in the pictures | The sizes in 3.2 |

## 3. Approved visual rules

### 3.1 Colour

| Role | Light | Dark |
|---|---|---|
| Page | #F7F4EC | #161616 |
| Panel, card, footer | #EDE7DB | #24221F |
| Text | #292620 | #EFE9DE |
| Secondary text | #685F56 | #B3AA9C |
| Thin lines / stronger lines | #D5CDC0 / #B9AE9D | #49443D / #6A6359 |
| Border of a form field | #8A8073 | #7D756A |
| Signature scarlet: lines, icons, marks, large text only | #FF0018 | #FF0018 |
| Small scarlet text; focus ring | #C8001A | #FF5A66 |
| Error text | #9B1C1C | #F2A7A7 |

Flat colour: no gradients, textures or glass effects. Artwork keeps its own colours in the dark theme.

### 3.2 Type

- **English:** Gelasio, with its true italic. **Nepali:** Noto Serif Devanagari, **never italic**.
  **Labels, buttons, dates:** the device's own sans-serif.
- No other font.

| Text | Phone | Desktop |
|---|---|---|
| Interface text | 17 px | 17 px |
| Large home heading | 40 px | 68 px |
| Page heading / smaller heading | 28 / 22 px | 40 / 26 px |
| Section heading | 22 px | 28 px |
| Card title | 18 px | 20 px |
| Title of a work | 30 px | 44 px |
| Reading text, English / Nepali | 18 / 19 px | 21 / 22 px |
| Buttons and small labels | 14–15 px | 14–15 px |

- Compact when browsing, comfortable when reading. No oversized headings or large empty areas.
- Few labels in capitals; Nepali labels have no capitals or wide letter spacing.

### 3.3 Layout

- **Draw for 390 px (phone) and 1440 px (desktop).** The site must also work from 320 to 3440 px without
  sideways scrolling. The main change from phone to desktop is at 1024 px.
- A phone page is arranged for the phone, not a smaller desktop page.
- Header, footer, manga and Studio use the full width; lists are wide; reading and system pages use a centred
  column of at most 736 px.
- Space at the sides: 16 px on phones, up to 48 px on desktops. Between sections: 40 / 56 px.

### 3.4 Components

- **Buttons:** 44 px high, 4 px corners. Main: ink background with paper text. Second: outline. One main button
  in each group.
- **Form fields:** at least 44 px high, always with a visible label above; hint below; the error next to the
  field in words, not by colour only.
- **Panels:** surface colour, 6 px corners, no shadow. Only a box above the page (guest prompt) has a soft
  shadow, on a lightly darkened page; at most 416 px wide.
- **Notices:** a surface strip with a scarlet line at its left.
- **Short scarlet line** (48 × 2 px) under a page heading.
- **Icons:** the site's own outline set, 24 px grid, 1.5 line. The four forms: feather, open book, pen, panels.
  A new icon must be simple enough to draw in the same style; no icon library.
- **Reactions:** ❤️ 💔 🤔 ✨ 🥹. No other emoji in the interface.
- **Avatar:** round, with the first letter as its fallback; no public profile and no avatar on reactions.
- **Covers:** always whole, never cropped, stretched or dimmed.

### 3.5 Behaviour and accessibility

- Links: scarlet under the mouse and while pressed, no line (owner, 2026-12-28; it was a thin scarlet underline). A press shrinks a button very slightly.
- Movement at most 200 ms and never needed to understand the page; with "reduce motion", nothing moves. So a
  loading design must also make sense when still.
- Text contrast at least 4.5:1; touch areas 44 px where possible and never below 24 px; visible keyboard
  focus; meaning never by colour alone.
- Both themes and both languages for every reader screen. Nepali is the default and often longer. The Studio
  is in English only.
- No layout may alter a literary text: line breaks, spaces and spelling stay exact.

### 3.6 Safety rules that shape a design

- Registration and recovery answer the same way whether or not an address has an account.
- A failed sign-in never says which part was wrong.
- A locked work shows only its public title, description and cover: never chapter titles, text, pages,
  comments or reactions. "Not found" and errors never reveal that a private work exists.
- Reading public works never needs an account.
- No footer or menu link to a page that does not exist; no invented legal or contact text.

### 3.7 Technical limits for P7-6 C

1. **No added script on poem, story, writing and chapter pages** (standing rule; about 0.3 KB is left below
   the limit). Loading and 404 designs need none. The confirmation box can be loaded only when it is used.
2. **Offline:** a message on an already open page needs script; opening a new page while offline shows the
   browser's own page. Changing that needs an offline service (a new technical part, not in the V1 scope). The
   mockup should therefore first show **a message beside the action that failed** (comment, sign-in, key,
   account), with its "back online, try again" state.
3. **Reader confirmation:** on the reader side only one action asks today: **removing a comment**. The other 13
   boxes are in the Studio and can take the same design in P7-7 C to F. Deleting an account has its own form
   and is part of set 3.
4. **Loading:** pages are mostly prepared in advance, so loading is short. A quiet line or still placeholder
   shapes fit; avoid full-screen loading pages.
5. **Error page:** its code belongs to every page's download, so text, one icon and one or two buttons.

## 4. What to deliver for each screen

1. Phone (390 px) and desktop (1440 px), light and dark; one Nepali version for reader screens.
2. All its states: normal, focus, error, waiting, finished, empty, as they apply.
3. The English wording; Nepali wording or a request for a proposal for the owner's review.
4. A clear mark: **"Approved for implementation"**. A concept without it stays a concept.

### P7-6 C checklist

| Screen | States to draw |
|---|---|
| 404 | One page: message, Home, Search. Existing drawing; confirm or change |
| Error page | General error with "Try again" and Home; the same for the account |
| Loading | A list page; a work page; a button that is waiting |
| Confirmation box | "Remove this comment?": normal and waiting; a version for a permanent action |
| Offline and reconnected | A failed action while offline; back online |
| Protected work (review) | Public page, sign in, key form, wrong key, too many tries, paused, unlocked, ended access: approve the built pictures or mark changes |
