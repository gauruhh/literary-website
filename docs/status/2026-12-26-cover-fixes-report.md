# Cover corrections (COVER-01 to COVER-03) and the Firefox workaround

**Status (2026-12-26): pushed (ff425df, PR #21, draft) with the owner's approval; checked in CI (section 6);
accepted by the owner 2026-12-26 for functional completion and development progression. The visual acceptance
of the home page's cover proportions stays open (P7-8).** P7-6 B was accepted for development progression on 2026-12-26 with
finding 13 open. This is not production release approval.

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

The real database, storage and the existing suites were checked in CI: section 6.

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

## 6. CI results (commit ff425df)

Before the push: Backup 51775554798 (2 h 38 min old, with originals; no media added or changed since),
storage 217.9 MB, migration 16 still the last one applied.

| Check | Result |
|---|---|
| Types, lint, format, unit | Pass (823) |
| Build, E2E, accessibility | Pass: 511 passed, 85 skipped |
| Database (started by hand): all migrations from scratch, pgTAP, lint, types | Pass: 1,009 |
| Admin auth, Chromium and WebKit, with the real local Supabase | Pass: 289 passed, 8 skipped; covers 20 of 20 |
| Admin auth, Firefox | **Fail:** 65 passed, 4 failed, 3 skipped; covers 10 of 10 |
| Design review | Pass: 227; no accessibility finding; the same 6 overflow notes as before |

With the workaround, the finding-7 and finding-13 journeys (C2; protect and unlock) ran to the end in
Firefox with every scan and assertion. The workaround is not a root-cause resolution.

**The 4 Firefox failures:**
1. and 2. **The two diagnostics, for the wrong reason (a fault in the new test).** They stopped at sign-in:
   a new reader's saved language is Nepali, and the test waited for the English page. The local stand-in
   used English, which hid it. So in this run the original failing steps **did not run**. Corrected
   locally (test only): the stand-in now shows the same fault with the pushed version, and the corrected
   version reaches the real crash in 10 of 10 runs.
3. **A protected manga test (`manga-layouts.spec.ts:588`), new: OI-S10.** The security policy blocked a
   harmless probe by the validation library on the page after sign-in. Firefox reported it 16 ms after
   the test had moved on, so it was counted against the manga page. A timing fault in an older test: no
   file it uses was changed here. A test-only correction was approved and made on
   2026-12-26 (586bc32); it goes with the next approved push.
4. **Finding 12**, as before.

## 7. Portrait covers in the wide home tiles (assessment only; nothing changed)

The tile is 16:10. A 2:3 portrait cover fills 42% of its width: about 131 × 197 px on a desktop, 107 × 160
on a phone's home page and 71 × 106 in a phone's Recently published list. The hosted site has 11
published works: 9 without a cover and 2 with a portrait cover (counted by shape only).

| Option | Portrait fills | Desktop cover height | Cost |
|---|---|---|---|
| Keep 16:10 | 42% | 197 px | None |
| Taller tile, 4:3 | 50% | 237 px | Rows 40 px taller; landscape falls from 94% to 89% |
| Square tile | 67% | 316 px | Rows 119 px taller; landscape falls to 67% |
| Fill and crop | 100% | 197 px | Cuts the artwork: COVER-01 again |

**Recommendation: keep 16:10 now.** It is readable and even, and most works have no cover yet. Look again in
P7-8 with the real covers in place; 4:3 is then the first option to try.

**Owner, 2026-12-26:** 16:10 stays for now. The picture comparison with 4:3 for P7-8 is in
`docs/plans/phase-7-design-audit-2026-12-26.md`, section 6.
