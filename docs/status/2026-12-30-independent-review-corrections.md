# The independent review: ten findings, checked and corrected

**Date:** 2026-12-30 · **Phase:** 7, P7-8 B, nothing accepted.
**Reviewed by Codex:** `92f91bb`. **Corrected and tested:** `8b5805e` (local, **not pushed**).
Only invented data and throwaway databases were used. Nothing was pushed, merged, deployed or applied; your website, works, readers and backups were not touched.

## In short

- **All ten findings were right**, one of them (9) in one half only. I made each fault happen on the reviewed code first, then corrected it, then ran the same again.
- The corrections are one new prepared migration (**32**), the recovery scripts, the sealed copies outside, and one hidden field in the registration form.
- **No page looks different and no approved decision, wording or policy sentence has changed.**
- **RECOVER-03 stays open and still blocks the launch.** So does the Firefox crash: an ordinary Firefox crashes as well.

## The ten findings

| No. | Finding | Verdict | Before | After |
|---|---|---|---|---|
| 1 | A failed comparison can leave a restored copy open | **Confirmed** | The copy was open while it was compared; for an old backup the check said OPEN and still counted as success | Closed in the same step that creates it, in every mode. A wrong row, a wrong file, a broken backup: always closed. Open now always counts as an error |
| 2 | An older list can replace a newer one | **Confirmed** | Two copies arriving in the wrong order: the note stood for the older one | Every copy is a new file, never written over. Every list has a number that only goes up |
| 3 | A stale or foreign list can be used | **Confirmed** | A list from which entries had been taken out was accepted and the database opened | Refused: another project, older than the backup, an entry missing or added, an earlier version. The refusal says why. An unclear answer from the place outside stops the recovery instead of taking an older copy |
| 4 | Withdrawn or protected works return | **Confirmed** | Four works were public again | The same four stay closed; also chapters and collections. A work you had deleted goes to the Trash: **a restore never deletes a manuscript** |
| 5 | Agreement to Terms that were not shown | **Confirmed** | Shown 1.0, written down 2.0 | Written down only if the version shown is the one in force; otherwise the reader is asked. The age is separate |
| 6 | Reply emails after a loss depend on the file | **Confirmed** | Still on for 4 readers | Off for everybody when you say that the old database is lost, whatever the file says. All four combinations tested |
| 7 | Old reactions without a name are counted again | **Confirmed** | No record of the deletion | Recorded by an internal random number. The public number stays empty, so no old name appears |
| 8 | Help requests deleted by a period return | **Confirmed** | No record of the deletion | Every deletion is recorded, whoever or whatever does it; pictures as well |
| 9 | The switch for deleting does not cover everything | **Confirmed in one half** | Daily totals older than 25 months were deleted with the switch off | Only with the switch on. **The other half is no fault:** words of a comment are kept longer while *any* case about the account is open; your approved Privacy Policy says so. I made the technical guide say it exactly |
| 10 | Backups made between migrations have no way forward | **Confirmed** | Closed by migration 30, then stuck | Backups made at 28, 30 and 31 were restored, brought up to date while closed, and opened with the newest list. Their own older lists are refused, with the reason |

**Three smaller remarks, corrected too:** after opening, exactly those who had access before have it again; a report
could hide a comment again that you had cleared in the same second (shown with two connections, then corrected); the list
is read once and never becomes part of a command.

## What was run on `8b5805e`

| Check | Result |
|---|---|
| Database tests, all files | 1,760 passed, 0 failed; 85 of them new, one section for each finding |
| Restores with the real scripts on a throwaway PostgreSQL: broken, differing, foreign, old and lost | 76 of 76 |
| The hosted rehearsal's script with stand-ins for its outside places: all right, wrong data, wrong file | 3 of 3 as expected, always closed |
| The changed steps of the GitHub workflows, word for word, with stand-ins for encryption, file storage and the Supabase tool | Passed. This found and corrected two mistakes in my own workflow changes |
| Copy → sealed → stored → opened → applied, in one chain | Passed |
| Two things at the same moment | 4 of 4; the first one fails on the old version |
| Tests of the website's code | 1,098 passed |
| Types, code rules, formatting | Passed |

Five existing database test files were changed because the rules they describe changed. No check was removed or made weaker.

**Not run, and not counted as passed:** the changed workflows on GitHub itself, the new registration test in real browsers
(`e2e-auth/zy-terms.spec.ts`), a production build, cancelling a hosted rehearsal, and anything on a hosted project. The first three
need a push.

## What is still uncertain

1. **RECOVER-03, blocks the launch.** What readers delete after the newest surviving list comes back after a complete loss. The plan is
   better now (`docs/plans/recovery-gap-solution.md`), but it needs your choice of a place outside.
2. **Firefox, blocks the launch.** Firefox 162.0.2 from Mozilla crashed in 2 of 5 and 2 of 6 tries, with the
   accessibility scanner and a simulated theme. So it is a fault of Firefox itself. Whether a reader can meet it is not known.
3. **The corrections have not been reviewed by anybody but me.** A second look by Codex is worth having before you apply anything.
4. "Closed" is proven for the database, not for the sign-in service and the file storage of a restored project.
5. If you write a last list and then open the old database again, that list is no longer the last. The guide says so.
6. The copies outside are no longer written over, so **the place itself must delete them after 30 days**. It is a condition in the activation list.

## For you

| Decision | My recommendation |
|---|---|
| A second look by Codex at the corrections | Yes, before any migration. A new package is ready beside the first one, which I left as it was |
| The third push, for testing only | Yes: it runs the three checks above and the ordinary Firefox check you asked for, which I still have to prepare for GitHub |
| Migrations 29 to 32 | Not now. When the time comes, all four on the same day |
