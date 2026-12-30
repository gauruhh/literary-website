# The second GitHub test run: comparison and what is left

30 December 2026, for the owner. **One push was made, for testing only.** Nothing was merged, deployed, applied to a hosted
database, sent, bought or deleted. Phase 7 is not accepted and Phase 8 has not begun.

**In short:** of 1,788 browser test runs 1,657 passed at the first try, 2 at a second one, 125 belong to another browser and
**4 failed** (21 before). The restored database is closed and proven closed, the database checks and the design review pass
completely. Left are one quarter of a pixel in the footer (corrected on the laptop, not pushed) and the crash of the test
Firefox (open).

## 1. The push

`ca443c03420b6172bd79da007e1a38b5b835af4d` on `design/p7-author-studio`, draft pull request
[#23](https://github.com/gauruhh/literary-website/pull/23); six commits, `976bf2f..ca443c0`, plain fast-forward. All seven
checks before it passed: contents, destination, Backup of the same day (52654507948), storage, no private information, no
original uploaded since the last originals Backup, migration 31 (`e18e518f…b012`), nothing that deploys or migrates.

## 2. Both runs side by side

| Check | First run (`976bf2f`) | Second run (`ca443c0`) |
|---|---|---|
| Repository guard | Passed | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52687656818) |
| Types, code rules, format, unit | 1,089 passed | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52687656820), 1,090 |
| Public pages, all browsers (904) | 775 passed, 9 at a second try, **10 failed**, 110 skipped; 64 min | 791 passed, 2 at a second try, **1 failed**, 110 skipped; 15 min |
| Signed in, Chromium and WebKit (432) | 418 passed, **2 failed**, 10 skipped, 2 did not run | [**All passed**](https://github.com/gauruhh/literary-website/actions/runs/52687656787): 422, 10 skipped |
| Signed in, Firefox (18 + 127) | 135 passed, **4 failed**, 5 skipped, 1 did not run | 137 passed, **3 failed**, 5 skipped |
| Database: rules and permissions | 1,671 passed | [1,671 passed](https://github.com/gauruhh/literary-website/actions/runs/52687656799) |
| Database: check of the functions | **Failed** | **Passed**, no error found |
| Database: comparison of the types | Did not run | **Passed**, identical |
| Backup restore test (encrypted) | **Failed** at its last step | [**Passed**](https://github.com/gauruhh/literary-website/actions/runs/52687684628): open database refused, closed, visitor refused, list applied, repeatable |
| Recovery rehearsal | Passed | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52687656876), and it now ends **closed**; hosted part skipped on purpose |
| Design review | 348 page states clean; tests 282 passed, **5 failed**, 20 did not run | [**Passed**](https://github.com/gauruhh/literary-website/actions/runs/52687651865): 348 states clean, all 307 tests |

"Skipped" tests say themselves in which browser they belong. Nothing required was left unfinished this time.

**Limits, unchanged and kept:** work page 163,318 B and chapter 163,346 B of script (limit 164,352), home 159,940 B, search
160,227 B; largest content after 1.1 to 1.5 s. **WebKit header:** passed; the hidden header after a reload (OI-S28) did not
come back. **Storage:** 63.2 MB of 300 MB.

## 3. Every failure of the second run

| | A. Footer, 320 px | B. Firefox crash |
|---|---|---|
| Where | `interaction.spec.ts:185`, English, desktop Chromium, 3 tries | `firefox-diagnostics.spec.ts:86` (finding 7) and `:100` (finding 13); `reading-navigation.spec.ts:543` (finding 12) |
| Previous result | Failed in all four browsers, both causes together: 5 failures | The same three, plus `branding.spec.ts:303` three times |
| Current result | 1 failure; the other seven pass | 3 failures; `branding` and `consent` pass; `help.spec.ts:82` crashed once, then passed |
| Cause | **Established.** GitHub's machine uses a wide font, "Help & Support" needs two lines and is 2.5 px higher, so its top edge is 0.25 px above its neighbour's. The test rounds that to two rows. The links do stand two and two | **Narrowed, not established** (section 4): a memory fault inside the test Firefox (signal 11) |
| Reader impact | None visible | None seen. A crash was only ever produced with the scanner, which readers do not have. Unknown for an ordinary Firefox |
| Severity | Very low | Medium until an ordinary Firefox was tried |
| Solution | **Corrected on the laptop:** both links of a pair get the same height. The test is unchanged | Scan the same pages in an ordinary Firefox (section 5) |
| Blocks Phase 7? | No, once pushed and passed | Recommended: no. Finding 7 by the owner's decision of 13 December; for 12, 13 and OI-S27 the owner has to say so |
| Blocks the launch? | No | **Yes, until the check in an ordinary Firefox passed** |

**Needed a second try, not counted as clean**

- `menu-and-search.spec.ts:325` (Chromium): test mistake. It counted moving things while the list behind the menu was still
  arriving; that waiting picture has a short delay that counts as an animation. No reader impact. The test now waits for the
  list (local); nothing it checks was removed. Blocks nothing.
- `help.spec.ts:82` (Firefox): row B.

**Found while reading passed runs**

- The recovery test asked its last question through a pipe, which hid how the script itself ended ("write error: Broken
  pipe"). In a real recovery nothing is wrong. The test now also reads the script's own result and that the database is open
  at the end (local, not proven on GitHub).
- GitHub's machines were refused some image downloads ("Data limit exceeded") at first and got them after trying again.
  No test was affected; on a bad day this could stop a run without any fault of the site.

## 4. The Firefox crash, examined further

**Correction, later the same day: an ordinary Firefox 162.0.2 from Mozilla crashed as well** (2 of 5 and 2 of 6 tries, with scanner
and simulated theme). Where this report says that this is unknown, it is out of date: `docs/security/phase-5-review.md`, finding 13,
last paragraph of the evidence. The issue stays open and blocks the launch.

Tried on the laptop with Playwright's Firefox 159 and the production version of the site, invented data only:

| Tried | Result |
|---|---|
| The steps of `branding.spec.ts:303` | Crash 3 of 3, always at the first scan of a new page |
| One theme only, or the same theme scanned twice | No crash (90 scans) |
| **The site's own theme button** instead of the tool's simulated system theme | **No crash** (over 100 scans) |
| A plain page that is not ours, same steps | No crash |
| Without our stylesheet, `:has()`, transitions or fonts | Crash: not caused by our design |
| Firefox's compilers, memory cleaner or page cache switched off | Crash |
| The scanner as ordinary code of the page instead of through the tool | Crash: so it is not only the way the tool starts it |
| One rule of the scanner at a time (five tried) | Only `target-size` crashes; `color-contrast`, `label` and two others do not |
| The browser functions behind that rule, called directly | No crash |
| Findings 7 and 13 without the simulated theme | Crash all the same: a scan, then a step without a reload |

**What this proves:** a page can never be allowed to bring a browser down, so the fault is in this Firefox build. On the
public pages it needs the scanner **and** the simulated theme. **What it does not prove:** that all places share one cause, or
that an ordinary Firefox is free of it. Findings 7, 11, 12, 13 and OI-S27 stay open. Two states (a returning reader at 1440 and
390 px) have no accessibility result in Firefox; they are clean in Chromium and WebKit.

**Not done, because it would only hide the failures:** leaving out `target-size`, recording a trace all the time (the crash then
disappears on the public pages), or reloading in more places.

## 5. Local corrections, waiting for approval to push

| Commit | What | Tested here |
|---|---|---|
| `e2317c7` | Footer: both links of a pair equally high | Chromium and WebKit, 320 to 430 px, both languages, normal and wide font: 2 + 2 + 2; pictures in both themes looked at |
| `4dc1e4e` | Menu test waits for the list; recovery test reads the script's own result | Types and code rules; the tests themselves need GitHub |
| last one | This report, findings, checklist | — |

**Proposed for the same push, needs the owner's yes:** one additional check that scans the same pages in the **ordinary
Firefox** that GitHub's machines bring along. No cost, no new dependency. It answers the open question of section 4 by itself; it
replaces no existing test.

## 6. The footer

The two-column arrangement of the six Information links is in place on phones. Looked at in both languages, both themes, at
320 and 390 px, in Chromium and WebKit: logo, colours, letters, icons, links and "Back to top" are as before.

## 7. What still blocks

**Phase 7 acceptance:** the owner's artistic and wording approval (also the About sentence); the independent review of
migrations 17 to 31; the decision on Firefox (row B); a green run with the local corrections.

**Launch, besides Phase 7:** **RECOVER-03, open:** after a complete loss, what a reader deleted after the last surviving list
comes back (`docs/plans/recovery-gap-solution.md`; nothing bought or switched on). The ordinary-Firefox check. Applying migrations
17 to 31 with Backups. Real devices and screen readers. The professional's 25 questions. Phase 8.

## 8. For the independent review

A package for Codex lies outside the public repository: migrations 17 to 31 with their tests and reviews, the recovery
scripts and workflows, who may call which function, the known limits, and the questions to answer. Claude built and checked
these parts itself; that is not an independent review.
