# Cover corrections (COVER-01 to COVER-03) and the Firefox workaround

**Status (2026-12-26): built and tested locally; committed, not pushed, not yet checked in CI; waiting
for the owner.** P7-6 B was accepted for development progression on 2026-12-26 with finding 13 open.
This is not production release approval.

No migration, dependency, raised limit, merge or deployment. Migrations 17 and 18 stay unapplied. No
existing work was changed and no cover was set on one: all pictures and works here are fabricated.

## 1. What changed

| Item | Before | Now |
|---|---|---|
| **COVER-01** whole artwork | Tall covers ran out of their box and were cut off at the bottom | Every cover is seen whole, in proportion, in the same card shapes as before |
| **COVER-02** description | A saved description stayed old for readers until the cache ran out | Readers get it at once, on every work with that cover |
| **COVER-03** shared images | No way to use a shared image as a cover | "Use as the cover of a work" with a list of works, and a removal button for each work that uses it |

**COVER-01.** The cause was one missing size rule in two style sheets (`chrome.css`, `pages.css`). How
much of a cover could be seen, measured on 36 page views (desktop and phone, both themes, both
languages):

| Place | Before | Now |
|---|---|---|
| Home and Recently published: very tall / portrait / square / landscape | 21% / 42% / 63% / 94% | 100% |
| Story and manga cards, portrait | 90% / 94% | 100% |
| Search rows: very tall / portrait | 34% / 68% | 100% |
| Work pages, feature pictures, very wide covers | 100% | 100% |

Pages without covers are pixel-identical to before in all three browsers (36 of 36 pictures).

**COVER-02.** Saving looks up every work with that cover and refreshes each. If the lookup fails, nothing
is saved and the author is asked to try again, so readers never keep an old text unnoticed.

**COVER-03.** No second upload: only the chosen work's reference changes, through the existing audited
database function, which still refuses another work's own picture.
- The list says whether a work is published and whether it has a cover.
- It asks first when the work is published or a cover is replaced. It names the work and the earlier file,
  which stays in the library.
- Removing or replacing one work's cover leaves the others alone. Drafts stay private, originals are never
  served, and a protected work still shows no artwork on cards.

## 2. Tests

| Check | Result |
|---|---|
| Unit tests | 823 passed (2 new for COVER-02) |
| Types, lint, format | Pass |
| New browser test `covers.spec.ts` (local stand-in) | 10 of 10 in each of Chromium, WebKit and Firefox |
| Same test with the old code | Fails for COVER-01 (474 px picture in a 197 px box) and COVER-02 (old text), as it should |
| Accessibility of the Media page, desktop and phone | No finding (Chromium, WebKit) |
| Script on readers' pages | Not changed (within 3 bytes between builds) |

The test found one fault in the new form while it was being built: a work chosen before the page was ready
was forgotten. Corrected: the list opens only once it can keep the choice.

**Not checked yet:** the real database, storage and existing test suites. They run in CI after a push.

## 3. Pictures (fabricated data)

`..\Phase 7 design evidence\Cover fixes 2026-12-26 (fabricated data)`: four comparison sheets, and folders
`before` and `after` with every page.

## 4. Firefox findings 7 and 13: a workaround, not a fix

Both now reproduce on demand on the laptop, and behave alike:

| Steps in Playwright's Firefox | Finding 7 (language change) | Finding 13 (unlock) |
|---|---|---|
| No accessibility scan | 6 of 6 pass | 6 of 6 pass |
| Scan, no reload (the original steps) | **0 of 6 pass** | **0 of 6 pass** |
| Reload after the scan only | 11 of 21 pass | 19 of 21 pass |
| Fresh load before and after the scan | 15 of 15 pass | 15 of 15 pass |

- **A reload after the scan, as first proposed, is not enough.** Firefox sometimes crashed during the scan.
- **Workaround:** in Firefox only, `reader-account.spec.ts` and `protected-works.spec.ts` load the page
  afresh before and after a scan. Every scan and assertion stays; Chromium and WebKit are unchanged.
- **Original steps kept** as two diagnostic tests (`firefox-diagnostics.spec.ts`). They fail while Firefox
  crashes, so the Firefox job stays red. Nothing is skipped, retried or marked as expected.
- **What this does not show:** why Firefox crashes. No crash was seen without the scan, which readers never
  run, but that is not proof for a normal Firefox. Findings 7, 11, 12 and 13 stay open.
- **Before launch:** manual testing in a normal Firefox, including unlocking a protected work and
  accessibility interactions (keyboard, zoom, screen reader).

## 5. Remaining limits

- In the wide tiles of the home page, a portrait cover now stands small in the middle. That follows from
  showing it whole in the approved shape; a different tile shape would be a design decision.
- Collection, series and chapter covers stay deferred. STUDIO-13 is not begun.
- The Firefox retention and 200 MB limit proposals wait for separate approval.
