# Phase 7 design and implementation audit

**Date:** 2026-12-26. **For:** the owner and the owner's technical lead. **Status: waiting for the owner's
review.** An inventory only: nothing was built, pushed, merged, deployed or migrated for it.

**Checked:** every route and screen component in the code, the master checklist, the Phase 7 plan
(sections 9a, 9b, 13), the local design references and specimens, the accepted reports and the saved
pictures of the current site.

## 1. Summary

1. **Everything a reader reads or browses is built and accepted in its look:** header, menu, home,
   catalogues, collections, search, reading pages, manga and PDF readers, comments and reactions. The open
   point there is the size of the cover tiles.
2. **The reader's account and sign-in pages work, but their look is not done.** Drawings exist for part of
   them.
3. **The whole Author Studio works, but none of it has an approved look.** Seven concept
   pictures exist, desktop and light theme only. They were reviewed, not approved.
4. **P7-6 C has never been defined.** No plan, checklist or message says what it contains. It appears only as
   "stop before P7-6 C". Section 5.2 has the choices.
5. **System screens** (error, loading, offline, confirmation boxes) have no batch in which to be built. They
   are listed only in the final review, P7-8 A.

## 2. How to read the tables

**Works** (the function): **Yes** · **Part** (something approved is missing) · **No**.

**Look** (the visual design; never inferred from "Works"):

| Mark | Meaning |
|---|---|
| **Approved** | The owner accepted the built screen |
| **Built, not approved** | Built in the Phase 7 style; no separate acceptance of its look is recorded |
| **Drawing** | A reference picture or a specimen exists; the site does not look like it yet |
| **Concept** | A reference picture was reviewed but not approved (all Author Studio pictures) |
| **None** | No design. The screen is plain and working |

**Desktop / phone** and **light / dark** say what *design* exists. "All" means both sizes and both themes
were checked and accepted. Every existing screen already works in both themes, except where noted.

"Delegated" means that the owner's design reference lets Claude design routine details and show working
screenshots for review.

## 3. Inventory: reader side

### 3.1 Public pages

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Home | Yes | **Approved** (P7-4), except the cover tiles | All | All | Tile proportions (section 6); introduction; final responsive check | P7-8 A; texts 8 A |
| Home: favourites | Code only; migration 17 not applied | Drawing | All in specimens; never seen on the hosted site | Specimens | Heading, three works, when to apply migration 17 | 8 A, 8 B |
| Poetry, Stories, Writings, Manga | Yes | **Approved** (P7-4, P7-5 B) | All | All | Long titles to check | P7-8 A |
| Recently published | Yes | **Approved** (P7-4), except the tiles | All | All | Tile proportions | P7-8 A |
| Collections & Series index | Yes | **Approved** (P7-4) | All | All | — | — |
| Poem, story, writing, image-only work | Yes | **Approved** (P7-5 A) | All | All | Longer dates, optional (OD-14) | — |
| Opening pages of stories and manga | Yes | **Approved** (P7-5 F) | All | All | Long Continue labels (VIS-01) | P7-8 A |
| Chapter page and chapter list | Yes | **Approved** (P7-5 F) | All | All | Sidebar legibility (VIS-04) | P7-8 A |
| Completion labels ("Ongoing", "Complete") | Code only; migration 18 not applied | Specimens | Specimens | Specimens | When to apply migration 18 | 8 B |
| Manga reader, PDF reader | Yes | **Approved** (P7-5 C, P7-6 A) | All | All, with own reader themes | — | Devices: 8 D |
| Search and results | Yes | **Approved** (P7-5 E3) | All | All | — | — |
| Protected work's public page | Yes | **Built, not approved** (P7-6 B) | Built for both | Built for both | Confirm the look | See 5.2 |
| About | Placeholder | Placeholder accepted | Placeholder | Placeholder | The text, then the design | 8 A |
| Contact, Privacy, Terms | **No** (no pages) | None | None | None | The texts, then the pages | 8 A |
| Print version of reading pages | **No** | None (a short rule in the plan) | — | — | V1 or later: the records disagree (7, item 4) | Not assigned |
| Browser icon and link-preview picture | Placeholders in the old colours | None | — | — | Name and logo (D2) | 8 A |

### 3.2 Reader account and private profile

There is no public profile, by rule. The account is one long page with every section below each other.

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Account layout (section list on desktop, selector on phones) | **No** (one column) | Drawing (Profile and Privacy pictures; one specimen) | Desktop drawn; phone in the specimen only | Dark in the specimen only | Approve the layout | P7-7 B |
| Profile (display name; email shown only) | Yes | Drawing | Desktop drawn; phone specimen | Dark in the specimen only | — | P7-7 B |
| Protected works list | Yes | None | None | None | Show ended access or only valid works (OD-10) | P7-7 B |

### 3.3 Account settings and avatar

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Upload, replace and remove the avatar | Yes | Drawing (inside Profile) | Desktop drawn | Light drawn | — | P7-7 B |
| Avatar in the header | Yes | **Approved** (P7-3) | All | All | — | — |
| Preferences (language, theme) | Yes | None | None | None | — | P7-7 B |
| Security (change password, sign out) | Yes (a link and a button) | None | None | None | — | P7-7 B |
| Privacy: download my data | Yes | Drawing | Desktop drawn | Light drawn | — | P7-7 B |
| Privacy: delete the account | Yes (form always open) | Drawing (opens on a deliberate click) | Desktop drawn | Light drawn | — | P7-7 B |

### 3.4 Sign-in and recovery

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Sign in | Part: no show/hide password, no "Continue as guest" | Drawing (phone); specimen | Phone drawn; desktop specimen | Dark in the specimen only | Keep the email after a mistake (OD-09) | P7-7 A |
| Create an account | Part: same two missing | Drawing (desktop); specimen | Desktop drawn; phone specimen | Dark in the specimen only | — | P7-7 A |
| "Check your email" and "Use a different email" | Yes | **Built, not approved** (P7-6 B) | Built for both | Built for both | Confirm the look; resend button (AUTH-04) | P7-7 A |
| Forgotten password: request and "sent" | Yes | None (delegated) | None | None | — | P7-7 A |
| New password | Part: no show/hide, no second field | None (delegated) | None | None | — | P7-7 A |
| Invalid or expired link; success message | Yes (a line of text) | None (delegated) | None | None | — | P7-7 A |
| Emails (confirm address, reset password) | Yes, plain | None | None | — | Whether they need a design; sender name | 8 A / 8 E |

To investigate in P7-7 A: account pages show nothing when JavaScript is off (OI-S8), and the language
switch forgets where the reader came from (OI-S9).

### 3.5 Comments, replies and reactions

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Five reactions | Yes | **Approved** | All | All | Nepali wording review | 8 A |
| Comment form, list, replies, "Show all" | Yes | **Approved** (2026-12-17) | All | All | — | — |
| Avatars beside comments and replies | **No** | Placement approved; drawing | Desktop drawn | Light drawn | See the note below | P7-7 B |
| Edit, remove, report a comment | Yes | Accepted with the comments; removal uses the browser's own box | All | All | Confirmation box design (3.8) | See 5.2 |
| Prompt for guests | Yes | **Approved** (P7-5 A) | All | All | — | — |

*Avatars in comments need no migration: the database already lets a comment show its writer's picture. The
picture's web address contains the reader's internal account number, not a name or an email. This is to be
confirmed as acceptable (COMMENT-06).*

### 3.6 Reader features

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Start, Continue, Start from the beginning | Yes | **Approved** (P7-5 F) | All | All | — | — |
| Reading times, Read next, previous and next | Yes | **Approved** | All | All | — | — |
| Key form, wrong key, too many tries, paused, unlocked, ended access | Yes | **Built, not approved** (P7-6 B) | Built for both; one desktop drawing of the locked page | Built for both | Confirm the look | See 5.2 |
| Comments and reactions on an unlocked protected work | Yes | The approved comment design; no separate review recorded | As above | As above | — | See 5.2 |
| Links to translations | Yes | **Approved** | All | All | — | — |

### 3.7 Navigation, menus and footer

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Header, search, language, theme, account | Yes | **Approved**, frozen (NAV-01) | All | All | Logo and name | 8 A |
| Phone menu | Yes | **Approved** (E3) | Phone only | All | — | — |
| Header that returns when scrolling up | Yes | **Approved** (E2) | All | All | — | — |
| Footer, and the short manga footer | Yes | **Approved** | All | All | Phone link spacing (VIS-02); signature; links to information pages | P7-8 A; 8 A |

### 3.8 Loading, empty, error and offline states

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Page not found (404) | Yes, in an **older style**, with only a Home link | Drawing and specimen | Both | Specimen in both | — | See 5.2 |
| 404 outside both languages | Yes, old colours, light only | None | None | Light only | — | See 5.2 |
| General error page | Yes, plain; none for the account or the Studio | None (delegated) | None | None | — | See 5.2 |
| Loading | Yes, a line of text | None (delegated) | None | None | — | See 5.2 |
| Empty catalogues, collections, search | Yes | **Approved** (P7-4, E3) | All | All | — | Final check P7-8 A |
| Reader offline | **No** message | None | None | None | Whether V1 needs one | See 5.2 |
| Picture that does not load | Browser's own behaviour | None | None | None | — | See 5.2 |
| Confirmation boxes (14 places) | Yes, the browser's own box | None | None | None | Own design, or keep the browser's | See 5.2 |

## 4. Inventory: Author Studio

**One look for all of it is missing.** It is in English only, by design. It uses the site's fonts and
colours, a row of text links, no phone menu, no theme button and no link back to the website. **All
functions below are accepted (Phase 3, 5, 6); no look is approved** (OD-11). The seven concept pictures are
desktop and light only. No Studio picture exists for phones or the dark theme.

### 4.1 Dashboard (area 9)

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Studio frame: sidebar and phone navigation | Part (a row of links) | Concept | Desktop / none | Light / none | Layout; phone navigation; theme button | P7-7 C |
| Dashboard | Part: session details, favourites, audit list. No welcome, quick create, counts, recent drafts | Concept | Desktop / none | Light / none | Layout; order of the sections | P7-7 C |
| Favourites panel | Yes, after migration 17 | Concept | Desktop / none | Light / none | — | P7-7 C |
| Audit activity and session security | Yes | Concept (inside the dashboard) | Desktop / none | Light / none | — | P7-7 C |

### 4.2 Writing and editing (area 10)

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Create a work | Part: no suggested address; form and language are drop-down lists | Concept | Desktop / none | Light / none | Layout | P7-7 D |
| Work editor | Yes. The writing area is far down, below publishing, access and details | Concept (writing first, five sections) | Desktop / none | Light / none | Layout; which section holds what | P7-7 E |
| Toolbar, footnotes, links, figures, word count | Yes | Concept | Desktop / none | Light / none | Empty band under the toolbar (STUDIO-12) | P7-7 E |
| Save status, offline and recovery messages, conflict | Yes | None | None | None | — | P7-7 E |
| History and restore | Yes | None | None | None | — | P7-7 E |
| Focus (distraction-free) mode | **No** | Concept | Desktop / none | Light / none | Layout; phone behaviour | P7-7 E |
| Chapter editor; parts; order of chapters | Yes | None | None | None | — | P7-7 E |
| Preview of a work or chapter | Yes | Uses the reading design | — | — | — | P7-7 E |

### 4.3 Drafts and publishing (area 11)

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Works list | Part: no search, filters, sorting, row actions; too wide for phones (320, 390 px) | Concept (list and actions menu) | Desktop / none | Light / none | Layout; phone cards | P7-7 D |
| Publish, unpublish, update | Yes | Concept (inside the editor) | Desktop / none | Light / none | — | P7-7 E |
| Description, translations, completion | Yes; completion after migration 18 | None | None | None | — | P7-7 E |
| Protection: key, pause, readers with access | Yes | None | None | None | — | P7-7 E or F: decide with the editor layout |
| Export | Yes | None | None | None | — | P7-7 D |
| Trash and permanent deletion | Yes | None | None | None | — | P7-7 F |

### 4.4 Media and covers (area 12)

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Media library: upload, list, descriptions, storage | Yes, **file names only, no thumbnails** | None | None | None | STUDIO-13: proposed improvements, not authorised | P7-7 F |
| Work cover: choose, remove, shared images | Yes (COVER-01 to 03) | None in the Studio | None | None | STUDIO-13 (upload in the editor, preview, current cover shown) | P7-7 F, or E for the editor part |
| Unused files; PDF files | Yes | None | None | None | — | P7-7 F |
| Manga import, page order, history, check page | Yes | None | None | None | — | P7-7 F |

### 4.5 Series and collections (area 13)

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| List and create | Yes; too wide for phones | None | None | None | — | P7-7 F |
| Edit: details, works, order, publish, delete | Yes | None | None | None | — | P7-7 F |

Covers for collections, series and chapters are deferred by your earlier decisions.

### 4.6 Analytics and administration (area 14)

| Interface | Works | Look | Desktop / phone | Light / dark | Owner decisions | Batch |
|---|---|---|---|---|---|---|
| Analytics overview and one work | Yes; no data until hosting is set up | None | None | None | — | P7-7 F |
| Comment moderation and reports | Yes | None | None | None | — | P7-7 F |
| Author sign-in, two-step code, two-step set-up | Yes | None | None | None | — | P7-7 F |

### 4.7 Remaining dialogs and forms (area 15)

Of the Studio's own boxes, only "paste formatting" is a designed box. The others use the browser's
(13 of the 14 places in 3.8): restoring or discarding text, importing manga, changing covers and PDFs,
publishing, permanent deletion, removing parts and translations. One shared design covers them all.

## 5. Remaining Phase 7 roadmap, in order

### 5.1 The order

| # | Batch | Contains | Status | Needs from you first |
|---|---|---|---|---|
| 1 | P7-6 B and covers | Built | Accepted for progression; the next approved push carries four local commits (test corrections and records) | Approval of the push |
| 2 | **P7-6 C** | **Undefined** | On hold | Choice in 5.2 |
| 3 | P7-7 A | Sign in, registration, recovery; check AUTH-01 and AUTH-03; investigate OI-S8, OI-S9, resend | Planned | Mockup set 2; OD-09 |
| 4 | P7-7 B | Account sections, avatar in comments, preferences, protected works, security, privacy | Planned | Mockup set 3; OD-10 |
| 5 | Reader checkpoint | One review of the whole reader side | Planned | Your review |
| 6 | P7-7 C | Studio frame and dashboard | Planned | Mockup set 4 (OD-11) |
| 7 | P7-7 D | Works list, new work | Planned | Mockup set 5 |
| 8 | P7-7 E | Editor, focus mode, chapters, history | Planned | Mockup set 6 |
| 9 | P7-7 F | Collections, media, manga, PDF, moderation, analytics, Trash, author sign-in | Planned | Mockup set 7; STUDIO-13 |
| 10 | P7-8 A | Review of every screen and state; VIS-01 to VIS-04; long titles; tile proportions | Planned | Tile choice |
| 11 | P7-8 B | Your artistic acceptance; DESIGN.md marked "Approved" | Planned | Your acceptance |

Phase 8 (A to H: branding and texts, migrations, security, devices, hosting, final checks, launch) follows.

### 5.2 P7-6 C: your choice

| Option | Contents | Effect |
|---|---|---|
| **1 (recommended)** | **Reader system screens**, all already on the state list (STATE-01): 404 in the approved drawing, error page, loading, failed picture, offline message if you want it, the confirmation box; plus your look at the P7-6 B protected screens | Gives these screens a place to be built. Today they are only in a final review |
| 2 | Only your look at the protected screens, with any small corrections | Very small; system screens need another place |
| 3 | Remove P7-6 C and go to P7-7 A | System screens then go into P7-7 A or before the reader checkpoint |

Option 1 adds no feature beyond the recorded list. It is a suggestion, not an approved scope.

## 6. Home cover tiles: 16:10 now, 4:3 compared

The current size stays for now. The comparison for P7-8 A is saved on the laptop, in the design evidence
folder, as "P7-8 tile comparison 2026-12-26 (fabricated data)": four sheets and 16 pictures. It uses made-up
artwork in five situations: tall 9:16, portrait 2:3, square, landscape and no cover. It affects Home and
Recently published only; the four catalogues use other shapes.

| | 16:10 (now) | 4:3 |
|---|---|---|
| Portrait cover on a desktop | 132 × 197 px, fills 42% | 158 × 237 px, fills 50% |
| Portrait cover on a phone's home page | 107 × 161 px | 129 × 193 px |
| Portrait cover on a phone's Recently published page | 71 × 107 px | 85 × 128 px |
| Square cover fills | 62% | 75% |
| Landscape 3:2 cover fills | 94% | 89% |
| Desktop home page | — | 40 px longer |
| Phone Recently published page (11 works) | — | 128 px longer |

In both, the whole picture is visible and nothing is wider than the screen. 4:3 makes portrait covers 20%
larger; empty space at their sides remains.

## 7. Disagreements found in the records

1. **P7-6 C** has no scope (5.2).
2. **Avatar in the phone menu:** some older lines still ask for it. Your later decision (NAV-01) keeps the
   account out of the menu. *Corrected in the checklist: the newest decision wins.*
3. **Checklist rows behind the facts** (P7-6 B "not pushed", P7-5 F and P7-6 A "owner review", covers).
   *Corrected.*
4. **Print version:** "approved in principle" in the Phase 7 plan (O12), but listed as after V1 in the
   checklist (BL-16). Not built, in no batch. **Your decision.**
5. **System screens** are in the final review but in no building batch (5.2).
6. **Old colours remain** in the address-bar colour, the browser icon, the link-preview picture and the
   global 404. Small; suggested with the 404 work, except the icon and picture, which wait for the logo.
7. **Two out-of-date sentences in the Studio** say that collections, media, chapters, manga and PDF
   "arrive in later milestones". They exist. To remove in P7-7 C and D.

## 8. Mockups needed from you

**Every set: desktop and phone, light and dark.** Reader screens also with Nepali text. You may delegate any
of them; Claude then designs in the approved system and shows screenshots before acceptance.

| Set | For | Draw | Already available |
|---|---|---|---|
| 1 | P7-6 C (if option 1) | Error page · loading · confirmation box · offline message, if wanted | 404 drawing and specimen: use as they are |
| 2 | P7-7 A | Forgotten password · "email sent" · new password · expired link and success | Sign in (phone) and registration (desktop) drawings, and specimens of both: confirm them, or draw the missing size and dark theme |
| 3 | P7-7 B | Account on a phone with its section selector · Preferences · Protected works · Security · dark theme · comments with avatars on a phone | Profile, Privacy and avatar-placement drawings (desktop, light) |
| 4 | P7-7 C | Studio on a phone · dark theme | Dashboard concept (desktop, light): approve or change |
| 5 | P7-7 D | Works list as phone cards · new work on a phone · dark theme | Works list, actions menu and new-work concepts: approve or change |
| 6 | P7-7 E | Details, Access, Translations and History sections · chapter editor · save and conflict messages · editor and focus mode on a phone · dark theme | Editor and focus-mode concepts: approve or change |
| 7 | P7-7 F | Collections list and editor · Media library with covers · manga import and page order · comment moderation · analytics · Trash · author sign-in and two-step code | Nothing |

**Most useful first:** sets 1 to 3 finish the reader side. For the Studio, set 4 decides the frame for all
the others. In set 7, Media and the collection editor matter most; the rest can follow the frame.

**No mockup needed:** header, menu, footer, home, catalogues, collections, search, reading pages, manga and
PDF readers, reactions and comments.

## 9. Decisions waiting for you

| Decision | Needed before | Suggestion |
|---|---|---|
| P7-6 C contents | Any further implementation | Option 1 |
| Look of the P7-6 B screens (protected work, key form, "Check your email") | End of P7-6 C, or P7-7 A | Review the saved pictures |
| OD-09: after a failed sign-in | P7-7 A | Keep the email, clear the password |
| AUTH-04: a "send again" button | P7-7 A | Decide after the assessment |
| OD-10: ended access in the account | P7-7 B | Show valid works only |
| OD-11: Studio layouts | P7-7 C | Sets 4 to 7 |
| STUDIO-13: cover and media improvements | P7-7 E and F | Decide with set 7 |
| Confirmation boxes: own design or the browser's | P7-6 C | Own design, one for all |
| Reader's offline message | P7-6 C | Optional |
| Print version: V1 or later | P7-8 A | — |
| Cover tiles: 16:10 or 4:3 | P7-8 A | Decide with real covers |
| Migrations 17 and 18 | Before favourites or completion labels can be seen on the hosted site | Separate approval |
| Name, logo, signature, introduction, favourites, information pages, Nepali wording | Phase 8 A | — |

Firefox findings 7, 11, 12 and 13 and every release gate stay open.
