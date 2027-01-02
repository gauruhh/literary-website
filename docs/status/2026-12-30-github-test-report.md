# The complete test run on GitHub: report

30 December 2026, for the owner. **One push was made, for testing only.** Nothing was merged, deployed, applied to a
hosted database, sent, bought or deleted. Phase 7 is not accepted and Phase 8 has not begun.

**In short:** 1,610 of 1,788 browser test runs passed at the first try and 9 at a second one; 21 failed. The failures have seven causes.
Six are corrected on the laptop; **they are not proven on GitHub, because that needs a second push.** The seventh is the
known crash of the test Firefox. The most important find was a real fault in the recovery script (section 3, number 1).

## 1. The pushed commit

`976bf2f87d7d50fe20b440b1634b327e24ccffa1` on `design/p7-author-studio`, draft pull request
[#23](https://github.com/gauruhh/literary-website/pull/23), still a draft, not merged. 35 commits, `388693a..976bf2f`.

## 2. The runs and all counts

| Workflow | Result | Counts |
|---|---|---|
| [Repository guard](https://github.com/gauruhh/literary-website/actions/runs/52670398398) | Passed | Secrets and forbidden files |
| [CI](https://github.com/gauruhh/literary-website/actions/runs/52670398495) · types, code rules, format, unit | Passed | 1,089 unit tests; 84.3% of lines covered (80% needed) |
| CI · build, public pages, accessibility | **Failed** | 904: 775 passed, 9 at a second try, **10 failed**, 110 skipped |
| [Admin auth](https://github.com/gauruhh/literary-website/actions/runs/52670398494) · Chromium and WebKit, signed in | **Failed** | 432: 418 passed, **2 failed**, 10 skipped, 2 did not run |
| Admin auth · Firefox, signed in | **Failed** | Preparation 18 passed; 127: 117 passed, **4 failed**, 5 skipped, 1 did not run |
| [Database](https://github.com/gauruhh/literary-website/actions/runs/52670398387) | **Failed** at the last check | Migrations 1 to 31 applied to an empty database; **1,671 rules and permissions passed**; the check of the functions failed; the comparison of the types did not run |
| [Design review](https://github.com/gauruhh/literary-website/actions/runs/52670396573) | **Failed** in the repeated tests | 348 page states: no accessibility finding, nothing sticks out, none missing. Tests: 307: 282 passed, **5 failed**, 20 did not run |
| [Backup rehearsal](https://github.com/gauruhh/literary-website/actions/runs/52670398419) | Passed | Fabricated data; the hosted part was skipped on purpose |
| [Backup restore test](https://github.com/gauruhh/literary-website/actions/runs/52670475980) | **Failed** at its last step | Encryption, wrong key, tampering, restore: passed; 53 tables, the schema and 8 files identical |

"Skipped" are tests that say themselves in which browser they belong. "Did not run" are tests that follow a failed one in
the same file. No memory shortage and no failure of GitHub's machines occurred.

**Speed and size, all inside the limits:** work page 163,317 B and chapter 163,345 B of script (limit 164,352), home
159,940 B, search 160,227 B; largest content after 1.2 to 1.3 seconds. Moderation, notifications, privacy, Terms, deletion
of an account and help were tested in all three browsers; all passed except where section 3 says so. Two tests that failed in the previous run (themes in the manga
reader; instant colours, K1) pass. No visitor address was found in any log.

## 3. Every failure, its cause and its weight

| # | What failed | Kind | Weight | What a reader notices | State |
|---|---|---|---|---|---|
| 1 | Backup restore test, last step | **Real defect**, found while reading it | **High** for a recovery | Nothing today. After a real restore the database would have been **open** although the script said it was closed, so deleted things could have been visible again | Corrected; the script now proves that nobody gets in, and fails otherwise |
| 1b | The same step's comparison of rights | Test mistake | None | Nothing: the same lines in another order | Corrected |
| 2 | Database: check of the functions | **Real, harmless defect** in migration 31 | Low | Nothing | Corrected; 1,671 rules pass on the laptop. Migration 31 has a new checksum; it is applied nowhere |
| 3 | Footer on phones, 5 failures (all browsers) | **Real defect** | Low, appearance | With a wide or enlarged font one link stood alone at 320 px | Corrected: six links always two and two on phones. **Please look:** Nepali phones from 360 px showed four and two before |
| 4 | Cookie answer, 4 failures, and 7 tests that needed a second try | Test environment | None | Nothing with a working database. The public tests have none on purpose, and each question waited 7 seconds | Corrected: errors are answered at once (7,052 → 58 ms); no limit was raised |
| 5 | Privacy reminders after 7, 14, 21 days, 3 failures (each browser once) | Test mistake | None | Nothing. The rule itself was checked again: 7, 14 and 21 days are right | Corrected |
| 6 | Design review, 5 failures | Test settings missing (4); test too quick (1) | None | Nothing. The same tests passed in Admin auth | Corrected; a unit test keeps the settings equal |
| 7 | Firefox: 4 failures, and 2 tests that needed a second try | **Known, open:** the test browser crashes during accessibility scans | Unknown until tried by hand | Unknown; no crash outside such scans was seen | **OPEN**, see below |

**Number 7 in detail.** Findings 7 (`firefox-diagnostics.spec.ts:86`), 13 (`:100`) and 12
(`reading-navigation.spec.ts:543`) as in the last run. **New place of the same crash:** `branding.spec.ts:303`, three times out
of three. Once each and then passed: `consent.spec.ts:264` and `help.spec.ts:82`. The same pages are clean in Chromium and
WebKit. Not counted as passed, and nothing was switched off.

**One of the seven second tries in number 4 is not fully explained:** `returning-header.spec.ts:478` in WebKit (the header
stayed hidden after a reload). It probably waited for the same slow page. To be watched in the next run.

**Answers to earlier open points:** Firefox `reader-account.spec.ts:170` and `comments-order.spec.ts:297` passed. The WebKit
failures of the laptop (Tab key, slow scripts, OI-S25) did not occur on GitHub: they belong to WebKit on Windows. The wrong tab
title (OI-S26) was not seen; it stays on watch.

## 4. What was corrected on the laptop, not pushed

| Commit | What |
|---|---|
| `8935ad1` | Recovery: the closing of a restored database, with proof (`scripts/backup/close-restored.sh`); migration 31 without unused values |
| `525c0c2` | Documents: the recovery gap and its proposed solution |
| `2e7073c` | Test of the privacy reminders |
| `93e4197` | Settings of the design review; test of a reply |
| `f2e55ac` | Footer on phones; quick errors for the public tests |
| last one | This report, checklist |

Tested here: 1,090 unit tests, 1,671 database rules, types, code rules, format; the closing on the local database, taken
back afterwards; the footer in Chromium and WebKit with the normal and a wide font. **Not tested here:** the browser tests and the
encrypted recovery test with these corrections.

## 5. What limits a recovery

- **Launch-blocking, open (RECOVER-03):** after a complete loss, what a reader deleted after the last surviving list comes
  back. Proposal with costs, tests and closing conditions: `docs/plans/recovery-gap-solution.md`. In short: a small
  sealed note goes to **another provider** before the reader is told "deleted". Recommended: Backblaze B2 or Cloudflare R2,
  free for this size. Nothing was bought or opened.
- **The corrected closing** is proven on the laptop only, until the recovery test has run again.
- The rehearsal with hosted data must be repeated, also once with a lost source.
- Text of new appeals and help requests, written reasons and pictures of readers are not in the list.
- A restore button of the platform does not close the database (`docs/runbooks/backup-restore.md`, section 5 E).

## 6. Still to be reviewed by somebody else

Claude built and checked this itself; that is not an independent review.

- **Codex Desktop:** migrations 17 to 31 with their reviews in `docs/security/`; who may call each function; the age
  question; the sealed list; **the recovery scripts, above all `close-restored.sh`**; the proposal for the gap.
- **Another reader of Nepali:** policies, emails, new sentences.
- **A professional:** the 25 questions in `docs/plans/policy-corrections.md`.
- **Real devices:** an ordinary Firefox; Safari on an iPhone; NVDA, TalkBack, VoiceOver.

## 7. Storage on GitHub after the run

**57.6 MB of 300 MB:** 47.2 MB backups (52 files), 10.4 MB test results (36 files; those of failures end after 3 days). No backup
was changed or deleted. GitHub's own cache for packages (1.2 GB, separate from this limit) empties itself.

## 8. Migrations

1 to 16 are applied to the development project. **17 to 31 are prepared and applied nowhere.** Each needs the one before it.

| No. | File | For | SHA-256 begins |
|---|---|---|---|
| 17 | `20261216120000_home_favourites.sql` | Favourites on the home page | `bbb7f23b2e8e` |
| 18 | `20261217120000_work_completion.sql` | Complete or continuing works | `66eaf944356c` |
| 19 | `20261227120000_one_reaction.sql` | One reaction per reader and work | `d986c2317c4f` |
| 20 | `20261227130000_reaction_names.sql` | Who reacted | `beac4cbb8b2f` |
| 21 | `20261228120000_reader_messages.sql` | Notifications and grouped emails | `153f1c868db6` |
| 22 | `20261228130000_policies_terms.sql` | Versions of the policies, the Terms question | `1b964902b867` |
| 23 | `20261228140000_analytics_audience.sql` | Countries and devices | `f5551e8db3a4` |
| 24 | `20261228150000_moderation.sql` | Moderation, five levels, appeals | `941b642cec17` |
| 25 | `20261228160000_support.sql` | Help & Support | `b9eb600df060` |
| 26 | `20261228170000_retention.sql` | Deleting after the periods (off) | `05c60e40404e` |
| 27 | `20261230120000_age_and_left_threads.sql` | Age 13; replies stay when their thread is deleted | `28d4b5211127` |
| 28 | `20261230130000_barred_emails.sql` | Addresses of permanently suspended accounts (off) | `7f3294130133` |
| 29 | `20261230140000_recovery.sql` | List of deletions, closed after a restore | `183719e88c73` |
| 30 | `20261230150000_periods.sql` | Privacy requests after 7, 14, 21 days; periods | `a2a540611176` |
| 31 | `20261230160000_final_corrections.sql` | Final corrections; **changed today** | `e18e518ff90a` |

The complete checksums are in the reviews (17: the P7-4 report; 18; 19 and 20; 21 to 26; 27 to 30; 31) and match the files.

## 9. Is Phase 7 ready for acceptance?

**Not yet.** What is missing:

- [ ] A second push with these corrections (your permission), and a run without failures other than the known Firefox crash.
- [ ] Your decision about the Firefox crash: repair, or accept it as a known limit after a try by hand.
- [ ] Your artistic review and your wording, with the Nepali sentence on the About page.
- [ ] Your look at the footer on a phone (number 3).

Ready: the approved functions are built, no unrelated one was added, and the design check of 348 page states is clean.

## 10. What Phase 8 needs first

In this order; every step is in `docs/plans/phase-8-activation-checklist.md`.

1. Your acceptance of Phase 7 and the independent review of the migrations.
2. A Backup with originals; you apply 17 to 31; a second Backup.
3. Hosting, domain, email provider and a scheduler. They may cost money; nothing is chosen.
4. **The recovery gap closed (RECOVER-03)**, with a private place at another provider.
5. The deletion after the periods switched on; only then are the policies true and may be published.
6. The professional's answers.
7. Real devices, your originals checked letter by letter, your permission to launch.
