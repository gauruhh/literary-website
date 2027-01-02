# Fourth push, RECOVER-03, and what is left before Version 1

31 December 2026, for the owner. **One push was made, for testing only** (`0962f0a`, draft pull request
[#23](https://github.com/gauruhh/literary-website/pull/23), 9 commits). Nothing was merged, deployed, applied to the real database, bought, switched
on or deleted. No account was opened. Phase 7 is not accepted.

## In short

- **Every browser test passed on GitHub, in all three browsers, without a repeat.** The slow policy pages are corrected there, too.
- **One check failed, and it was the test, not the website:** a comparison did not know the new numbers of migration 33. Corrected here, passes here,
  **not on GitHub yet.** Because it stopped early, three small database checks after it did not run there.
- **RECOVER-03 is built and tested with made-up data.** It still blocks the launch until Phase 8 has set it up and tried it for real.
- **Two things are ready for others:** your last look (one page with pictures and answers), and the small package for Codex.

## 1. GitHub, every workflow

| Workflow | Result |
|---|---|
| Repository guard | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52847093401) |
| Types, rules, format, unit tests, build | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52847093046): 1,137 unit tests |
| Public pages, three browsers | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52847093046): 794, 110 are for other browsers |
| Signed in, Chromium and WebKit | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52847093075): 432, 10 for other browsers |
| Signed in, Firefox | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52847093075): 18 + 127, 5 for other browsers |
| Restore from an encrypted backup | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52847123785) |
| Recovery rehearsal | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52847093259); its hosted part is skipped on purpose |
| Design and accessibility review | [Passed](https://github.com/gauruhh/literary-website/actions/runs/52847085500): 312 tests, 348 page states, all clean |
| Database | [**Failed**](https://github.com/gauruhh/literary-website/actions/runs/52847093067). The 1,885 rule tests passed; see below |
| Ordinary Firefox | [162.0.2 **red on purpose**](https://github.com/gauruhh/literary-website/actions/runs/52847093030): 0 crashes in 60 journeys without the scanner, 55 in 65 with it. 163 beta: 0 in 125 |

**The database failure.** One test runs two connections at once and then compares every row of every table. Writing a list now gives each deletion its number,
so two rows were different, as they should be. The test now expects exactly those three fields, still compares everything else, and also checks that a
number never changes again. It passes on a real PostgreSQL here (11 of 11). Not run on GitHub because of the stop: the check of the
database functions, the comparison of the types, and the way of a list to the place outside and back. I ran the last two here: both right. The first
cannot run on this laptop.

**Limits, not raised:** a reading page downloads 163,319 bytes of script, a chapter 163,346 (limit 164,352): the same as before. Largest content after
1.2 to 1.3 s. Backup at the push: 20 hours old. No original uploaded since the last originals Backup. Storage: 85 of 300 MB at most.

## 2. RECOVER-03: a deletion is known outside before the reader is told

- After a comment, reaction or account is deleted, the site writes a small sealed note to the private place outside. It waits 2 seconds at most.
- **Arrived:** the usual sentence. **Not yet:** "Deleted. It may take a few minutes for this change to be recorded in our recovery system." That is said
  only after the deletion has really succeeded. A deletion that fails still says so. The regular job tries again every minute.
- Every deletion has a number, so a missing note is noticed. Your Studio warns after 15 minutes.
- The site refuses a storage key that can also read or delete, and a place outside the EU region.

| Tested, with made-up data | Result |
|---|---|
| Comment deleted and noted, database lost, older backup restored | It does not come back |
| Storage unreachable: comment, reaction, account, in three browsers | Deleted, the true sentence, caught up later |
| Answer lost, note twice, late, changed, foreign, missing | Nothing comes back, or the copy stays closed |
| All restore scenarios again with migration 33 | 151 of 151 |

**What stays, whatever we do:** if the database is lost before a late note arrives, that one deletion can come back. The Privacy Policy already says so.

**The storage was only imitated.** Phase 8 looks up Backblaze's price, key rights, region and privacy terms again before an account is opened, then
tries the real bucket. Three points Backblaze's pages leave open are written down in `docs/plans/recovery-gap-solution.md`.

## 3. Policy, Firefox, Version 1.1

- **Privacy Policy, section 6,** now names registrations that are not confirmed yet and when help requests were resolved or closed, in both languages.
- **Firefox** is recorded as accepted for Phase 7. The check with the stable 163 stays before the launch. No test was removed.
- **New creative ideas** are recorded as Version 1.1. No feature was added.

## 4. For Codex

`Gauruh Codex review 2026-12-31 migration 32` (folder and zip, beside the project): only commit `6456203` and the final migration 32, with the
difference to the version Codex saw, eight questions and an answer sheet. Migration 33 is not in it; it needs a look of its own before it is applied.

## 5. Your last look

The page `review.html` in "P7-8 B last look 2026-12-31", with the design evidence. **Five texts** to confirm, **50 pages in 528 pictures** (phone, tablet,
computer; English, Nepali; light, dark), every word of the site, both policies, and three decisions at the end. "Copy my answers" makes one text to send back.

## 6. What blocks the launch

1. **RECOVER-03:** the storage set up and tried in Phase 8, one rehearsal with a lost database, and a look by somebody other than me.
2. **Your artistic and wording approval** (part 5). It also ends Phase 7.
3. **A green database run** with the corrected test: one more push.
4. **Codex's answer** on migration 32, and a look at migration 33.
5. **Phase 8 itself:** Backup, then migrations 17 to 33 (29 to 33 in one go), hosting, email, the regular job, deleting after the periods, statistics.
6. **The professional review** of the policies (25 questions), then their date.
7. **Firefox 163, stable** (planned for 8 January), and real phones and screen readers.
8. **Your own texts and works** in place of the placeholders, and your permission to launch.

## 7. Smaller things, which block nothing

- **Dates:** works and comments show the day in UTC, the Studio in Nepal time. Something published before 05:45 in Nepal (11:00 in Sydney now) shows the day
  before. New, found while making the pictures (OI-S31). It needs your choice of one clock.
- PDF pages are busy for up to about 0.3 s while loading (PDF-07).
- The tab's title can be missing for 0.3 s after a reaction (OI-S19); an old list page can show shortly after a restart (OI-S21).
- WebKit on this laptop starts pages late (OI-S25), so four tests ran out of time here; all passed on GitHub.
- Rare test failures of earlier runs did not appear this time (OI-28, OI-S1, OI-S6, OI-S26, OI-S29). Watched, not closed.

## 8. What I need from you

1. Your answers from the review page.
2. **One more push, for testing only?** I recommend yes, together with whatever your answers change. It carries the corrected test and this report.
3. Give the package to Codex.
