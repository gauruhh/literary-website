# The second independent review: five findings corrected, and the cause of the Firefox crash

**Date:** 2026-12-30 · **Phase:** 7, P7-8 B, nothing accepted.
**Reviewed by Codex:** `5b78d50`. **Corrected and tested:** `61f4373` (recovery) and `374c683` (Firefox checks). Local, **not pushed**.
Only invented data and throwaway databases were used. Nothing was pushed, merged, deployed or applied; your website, works, readers
and backups were not touched.

## In short

- **All five findings (A to E) were right.** I made each fault happen first, corrected it, and ran the same again.
- **One of them was my own wrong statement:** I had written that the way "copy → sealed → stored → opened → applied" passed. That check went
  round the website's own check of the list. With it, copies of an existing database would never have been sent.
- **The Firefox crash has an established cause.** It is a known fault in Firefox (Mozilla bug 2090055), corrected in Firefox 163. It is not in
  our website, and it needs testing tools that readers do not have.
- No page, wording, policy or approved decision has changed. **RECOVER-03 stays open and blocks the launch.**

## The five findings

| | Finding | Before | After |
|---|---|---|---|
| A | Copies outside fail for a database that already exists | The website refused the database's own number; nothing was sent, and the Studio would have warned | Accepted and sent. A copy counts as arrived only when the place names the very file. A new test goes the whole way with an upgraded database; it fails on the old code |
| B | The wrong or an older list could be chosen | A missing file was not noticed; of two databases that both went on, the later one was taken (3 of 3) | The copies are compared with the newest list from GitHub. A missing copy or two databases **stop** the reading; a person decides |
| C | Policies after a restore could be the old ones | Withdrawn versions came back, missing ones gave only a warning | Withdrawn ones go again, with their notices. If a published text is missing or different, the copy **stays closed** until the exact text is put back |
| D | A restore could delete what should stay | A reader who had confirmed after the backup was deleted | A restore ends no period. Deleting is **off in every restored copy** until you switch it on; what is in doubt is kept back by name |
| E | A test script removed other people's rows | It did, in a database with other rows | It touches only its own rows, also when it is stopped or killed |

**Three smaller ones, corrected too:** a database that nobody could use before is not opened for visitors; a work that was to appear by
itself comes back as a draft; a backup from before an administrator existed is refused clearly, and the guide says so.

**What this means for you after a restore:** you switch deleting on again yourself, after a look (guide, section 5 E). Until then old records
stay longer than the policy says. After a complete loss, unconfirmed registrations get their 30 days once more, counted from the restore.
The other choice would be to delete people who had confirmed.

## Firefox: what was found

| Question | Answer | How it was shown |
|---|---|---|
| Where does Firefox die? | Always in the same function (it reads which text names a button) | 10 of 10 crash records, on the journeys of findings 7, 12, 13, the keyboard journey and a public page (OI-S27) |
| Why? | The scanner and the test tool both ask for it. Firefox then writes to a place that does not exist | Mozilla's own report; a tiny page **without our site**: crashes when both read it, never when one reads it alone |
| Is it corrected? | Yes, in Firefox 163 (planned for 8 January 2027) | Our journeys in the 163 beta: no crash in 20, and 0 of 16 on the public pages (162.0.2: 2 of 8) |
| Can a reader meet it on our site? | Not through our site: none of its scripts asks for this. Somebody with two add-ons that both ask could, on any website | Search in the finished website files; 10 of 10 journeys without the scanner did not crash in 162.0.2 |
| Why did our tests start to crash? | The test tool asks for it since its version 1.65, the one we use | The maker's own report (Playwright 43967) |
| Does a newer test tool help? | **Yes.** With 1.66.1 the three tests that always failed pass, unchanged | Tried in a separate folder; the project is not changed |

**I have to correct myself:** I had written that the crash needs the tool's simulated theme. It does not; it also came with the website's own button.

**Not proven:** finding 11 (the author's sign-in page, seen once in CI) did not happen again, so I can only call the same cause likely. For the
public page the second reader of the value was not found; the place of the crash and the cure are the same.

**Prepared for GitHub** (`released-firefox.yml`): the same journeys five times each, with and without the scanner, in Firefox 162.0.2 **and** the
163 beta. Mozilla's signature is checked first. **The 162.0.2 row will be red.** That is honest: it shows the fault. No existing test was
changed, skipped or taken away.

**One small thing found on the way (OI-S28):** after signing in with the keyboard in Firefox, the next Tab lands in the footer instead of the top
of the page. Everything can still be reached. I changed nothing because of the freeze.

## What was run

| Check | Result |
|---|---|
| Database tests, all files, on the final version | 1,816 passed, 0 failed (56 more than before) |
| Scenarios of the first review / of this one, with the real scripts | 76 of 76 / 27 of 27 |
| Rehearsal: all right, wrong data, wrong file | 3 of 3 as expected, always closed |
| Changed steps of the GitHub workflows, with stand-ins | Passed |
| An upgraded database, its copy outside and back | Passed; fails on the old code |
| Two things at once; other people's rows stay | Passed; the old script loses rows |
| Tests of the website's code | 1,107 passed |
| Production build (separate folder), types, code rules, formatting | Passed |
| Generated database types | The same as the committed ones |
| Ordinary Firefox 162.0.2, each journey once in four ways | 11 of 20 went through, 8 crashed (all with the scanner), 1 stopped through a mistake in my new test, now corrected |
| Firefox 163 beta, the same | No crash; every journey went through in every way after that correction |

**Not run, and not counted as passed:** the changed and new GitHub workflows on GitHub itself, the registration test in real browsers
(`zy-terms.spec.ts`), the whole signed-in browser suite, and anything on a hosted project. The first three need the push.

## What still blocks the launch

1. **RECOVER-03.** What readers delete after the newest surviving list comes back after a complete loss, today up to a day. The plan needs your
   choice of a place outside (`docs/plans/recovery-gap-solution.md`).
2. **Firefox**, until it is shown on GitHub as well and you accept it. The cause is known; it no longer looks like a danger to readers.
3. **These corrections were not reviewed by anybody but me.** Migrations 17 to 32 should not be applied before that.
4. The steps of `docs/plans/phase-8-activation-checklist.md`: email, hosting, the professional's look at the policies, real devices and
   screen readers, the content check, your permission to deploy. Your artistic and wording approval is open as well.

## Your decisions

| Question | My recommendation |
|---|---|
| The third push, for testing only | Yes. Storage is fine (at most 84 of 300 MB). The last Backup counts until 01:26 UTC on 31 December; after that a new one is needed |
| Update the test tool from 1.65.2 to 1.66.1 | Yes, as a change of its own after the push. It would let every Firefox test run to its end; readers get nothing of it |
| A third look by Codex at `61f4373` | Yes, before anything is applied. The package is ready |
