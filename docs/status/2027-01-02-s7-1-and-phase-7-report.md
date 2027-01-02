# S7-1 corrected, and whether Phase 7 can be accepted

2 January 2027, for the owner. **Nothing was pushed, merged, deployed, applied to the real database or switched on.** Design, wording, policies and your works were
not touched. Version 1 stays frozen.

## In short

- **S7-1 was a real fault.** I repeated it myself on a throwaway PostgreSQL with made-up data.
- **It is corrected,** in one script that is used only after a disaster. No file that runs on the website changed, and no migration.
- **Phase 7: my advice is yes, after one condition.** GitHub has to run its checks on the corrected version, and for that I need your permission for one push.

## 1. What was wrong

After a loss of the database, a script looks for the newest list of deletions and choices outside. Each list has a number. Small notes say what readers deleted, and also
which list was the newest at that moment.

The script did not open a note if the deletion in it was already known. That note can be the only sign that **a newer list existed and was lost on the way**. The script then
took the older list and said that everything agreed.

**Why it matters:** if you had withdrawn a poem just before the loss, only the newer list says so. With the older one, the poem was public again.

| On a real PostgreSQL, same old backup | Before | Now |
|---|---|---|
| Newer list lost, a note names it | Older list written, success reported | **Stops, names the missing list, writes nothing** |
| The older list applied | The withdrawn work is public | It is not written without your explicit acceptance |
| The newest list applied | The work stays withdrawn | The same |

**I found the same gap in a second place:** such a note can also be the only sign that the old database went on working beside a restored one. The script chose one of the two in
silence. Now it stops and asks, as it does in every other case of this kind.

## 2. The correction

- Every note is opened now. Which lists were given out, and which deletions have to be added, are two separate questions. Nothing is added twice.
- **A note that cannot be read stops the script,** and is named. You can go on only by accepting exactly that number of unreadable notes (`--unread-notes`). The script then no longer
  says that all notes agree. A note whose deletion is needed can never be skipped this way.
- All earlier protections stay: two databases, missing lists, missing notes, contradictions, your explicit decisions.
- A sentence for the operator that Codex found misleading is now exact.
- The instructions for emergencies explain the new messages. The rehearsal in Phase 8 now includes this case.

**One older test was changed.** It expected an unreadable note to be ignored. It now expects the stop, and after your acceptance the same result as before.

## 3. What was checked, one after the other

| Check | Result |
|---|---|
| New tests on the old script | 8 failed, as they should |
| All tests of the script now | 72 passed |
| Each of nine parts of the correction broken on purpose | All nine noticed (one only after I had added a test for it) |
| The whole way on a real PostgreSQL, with S7-1 added | Passed; fails with the old script. GitHub runs this test, too |
| 1,660 random histories of losses and restores, judged only by the files left | No fault. The old script failed 2 of the 400 histories it was given |
| All unit tests, types, rules, formatting | 1,206 passed |
| All database tests | 2,013 passed |
| Earlier recovery scenarios 1 and 2 | 80 and 29 passed |
| **Earlier recovery scenarios 3, 4 and 5** | **Not finished.** Memory ran low and Claude Code stopped them. They do not use the corrected script, and everything they test is unchanged since their last complete run |
| Browsers | Not repeated: nothing that runs on the website changed |

My first try at scenarios 2 to 4 overlapped through my own mistake, so those results do not count. Scenario 2 was repeated.

**The migrations are identical to those Codex reviewed:** 32 `83170c8d…d3f0`, 33 `10a6af29…cfa7`.

## 4. Can Phase 7 be accepted?

| Question | Answer |
|---|---|
| Design and wording | Approved by you on 1 January |
| The website itself | Every required check on GitHub was green on `81cfd35`. No file that runs on the website has changed since |
| Codex's findings | S7-1 was the only one left. Codex saw no other obstacle to Phase 7 |
| The correction | Proven on this laptop, **not yet on GitHub, and not yet seen by Codex** |

**I recommend to accept Phase 7 as soon as GitHub's required checks are green on the corrected version.** A short look by Codex at this one script is sensible, because I wrote the
correction and the tests. The decision is yours; I have not marked Phase 7 as accepted.

Accepting Phase 7 does **not** mean applying the migrations or opening the site.

## 5. What remains

1. **Your permission for one push, for testing only.** Before it I check the Backup (the last was 2 January, 01:26 UTC) and the storage again.
2. **Then your decision about Phase 7.**
3. **Migrations 17 to 33** stay on hold until you approve them separately: fresh Backup with originals, a quiet hour, 29 to 33 in one go, timed deletion off, another Backup.
4. **Before the launch, Phase 8:** real storage outside and a rehearsal with a lost database (RECOVER-03 stays open and blocks the launch), hosting, emails and scheduler, the
   legal review, stable Firefox 163, real phones and screen readers, your own texts.

## For Codex

- Changed: `scripts/backup/open-list-copy.mjs`. Tests: `src/lib/recovery/copy.test.ts` ("a note that was sent again, about a deletion that the list knows"),
  `tests/db/copy-chain.test.ts`. Runbook section 5 E. Decision: ADR-053. Checklist: REVIEW-08.
- Two choices to look at: unreadable notes stop instead of only warning; notes about deletions that are already known are now also compared with each other, and a contradiction stops
  without a way around it, as for all other notes.
- What no script can notice is unchanged: the last files of all, if nothing that is left speaks of them.
