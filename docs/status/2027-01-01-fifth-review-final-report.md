# Fifth independent review: migrations 32 and 33

1 January 2027, for the owner. **Nothing was pushed, merged, deployed, applied to the real database, switched on, bought or deleted.** Everything
below was tested on this laptop with made-up people and texts. Your works were not touched. Phase 7 is not accepted.

## In short

- **All five findings of Codex are true.** All five are corrected, and each has tests that fail on the old code and pass on the new.
- **Two of its questions led to two more small faults,** also corrected.
- **Migrations 32 and 33 work together,** also on a copy that starts where your real project is today (migration 16).
- **None of this ever touched real data:** both migrations are applied nowhere.
- **GitHub has not tested any of it yet.** That is the sixth push. It waits for your artistic and wording decisions.

## 1. The five findings

| | What was wrong | What I saw when I tried it | Now |
|---|---|---|---|
| **1. High** | A reader could read "Your account has been deleted" although it was still there | Any refusal by the sign-in service, also "too many requests", counted as proof | Only two things count: the database's yes, or the sign-in service saying that this very account does not exist. Otherwise the reader sees the existing sentence "We could not confirm …" |
| **2. High** | With more than 200 deletions waiting, the 201st could be called recorded too early | Reproduced on a real PostgreSQL, with a receipt arriving at the worst moment | The note and the question "is there more?" are answered in one step. Tried with 199, 200, 201 and 401, and with many at once |
| **3. High** | After a total loss, notes of two restored databases that both went on could be mixed | Both deletions were written into one list, without a word | It stops, names both, and writes nothing until a person has chosen. The one not chosen is left out and counted. Two different things under one number also stop it |
| **4. Medium** | A help request of a deleted account could be open again after a restore | Of the made-up requests, those of the deleted account were open again, without anybody they belong to | They end on the day the account went, or earlier if they had ended earlier. Applied twice: the same |
| **5. Medium** | The storage accepted a key with too many rights or for the wrong place; a missing setting looked like "all is well" | Confirmed, all three | The key may add files and nothing else; every other right in Backblaze's list was tried. The bucket is named in the settings. A missing setting is an error for the reader ("It may take a few minutes"), the Studio and the scheduler |

In every case the reader's deletion itself is always done. Only what is said about it changes.

**From its questions:**

- **Two jobs could wait for each other** (a period ends for a deletion while a list is being written). I reproduced it: PostgreSQL broke one off, and it was repeated a minute later. Nothing
  was lost. Corrected.
- **A receipt sent before a restore could arrive after it** and name the wrong deletions. Receipts now say which database they are for.
- **A reaction that is taken back, but is not there:** the database lets a reader remove any reaction of their own, so "nothing removed" means there was none. No change needed.

## 2. Do migrations 32 and 33 fit together?

| Tried | Result |
|---|---|
| All database rules with 17 to 33 | 1,997 of 1,997 pass |
| Migration 32 without 33 | 702 of 702 in the files that concern it |
| **Your project as it is today (16), filled with made-up data, brought to 33** | 80 rows in 19 tables: every one unchanged. No new reading or writing right for visitors and readers on existing tables; one became narrower, as planned. Old reactions stay without names. Deleting by period is off, and the regular job deletes nothing |
| A backup made at 16, restored after 33 is live | Nobody gets in before the list was applied; then exactly the live state, without what was deleted meanwhile |
| Backups made at 28, 30 and 31; repeated restores; deleting accounts; help requests and their periods | 228 of 228 checks on a real PostgreSQL |
| A database lost several times in a row, also before it had written its first list | No deletion came back |
| Several deletions, notes, lists and receipts at the same moment | Whoever was told "recorded" was already outside at that moment |
| The storage: wrong bucket, too many rights, expired key, full, slow, answer lost | Never "recorded" by mistake; catches up by itself. **With a stand-in, not the real Backblaze** |
| 17,782 altered lists, judged by the database and by the website | The database accepts none that the website refuses. The website let 421 through that the database refuses, all for the one reason that is intended: only the database knows the names of some states |

## 3. Other checks

| Ran here, and passes | Could not run here |
|---|---|
| 1,169 unit tests; the coverage rule | Browser tests in three browsers |
| Types, code rules, format; production build | Design and accessibility review |
| The restore rehearsal and the steps of the restore workflow, with stand-ins for GitHub and the storage | The same workflows on GitHub itself, with real encryption |
| Two connections at once, and that these checks clean up after themselves | Supabase's own function check and type generator |

- **One new browser check has never run:** that the real sign-in service gives exactly the answer finding 1 now relies on. It is written, from Supabase's own
  source. If the answer were different, readers would see "could not confirm" too often, never a false "deleted".
- No text and no design changed. No script was added to reading pages.
- One of my longer checks first ran into my time limit. I ran it again with more time; it passes.

**For your information, no decision needed now:** the sealed list now also says whether a help request's sender has deleted the account. Such a request
belongs to nobody any more, so I left the approved Privacy Policy as it is. It is written down in the security review of migration 32.

## 4. What still blocks the launch

1. **Your artistic and wording answers** on the review page. They also end Phase 7.
2. **The sixth push,** so that GitHub tests everything since `93bdf59`.
3. **An independent look at the corrected 32 and 33.** Codex's advice "hold the real migrations" stays until then.
4. **RECOVER-03:** a real storage place, and one real rehearsal with a lost database (Phase 8).
5. **Phase 8:** Backup, migrations 17 to 33, hosting, email, the regular job, deleting by period, statistics.
6. **The professional review** of the policies.
7. **Firefox 163, stable;** real phones; screen readers.
8. **Your own texts** in place of the placeholders, and your permission to launch.

**Smaller, blocks nothing:** OI-S31, PDF-07, OI-S19, OI-S21, OI-S25, unchanged. And one new small limit: somebody suspended for good who deletes the account seconds
before a total loss could register again with the same address.

**What no correction can take away:** if the storage place itself loses exactly the very last note, nobody can notice.

## 5. What I need from you

1. **Your answers from the review page** (`review.html`, "P7-8 B last look 2026-12-31").
2. **Then your permission for the sixth push,** for testing only.
3. **Your choice:** should Codex look at the corrections before or after that push? I recommend after: then it also sees GitHub's results.

## For the record

- Commits, only on this laptop: `4c7c4e3`, `e2b4277`, `24b3fa6` (before), `0453d5f` (finding 1), `0499b6e` (findings 2 to 5), and the one with this report.
- Migration 32: SHA-256 `8603a2cd1fb379cbdec2f6b51dbd49a31978631d7ec0af9eff8a40afd68cb4a5`.
  Migration 33: `2f4ac35db092ad33684cc7d6dd1ffa0cd1d1609715330a015c2b0468f4d4d225`. Migrations 17 to 31 are unchanged.
- Decision record: ADR-051. Security reviews: `docs/security/migration-32-review.md` and `migration-33-review.md`.
- For Phase 8 there are two new settings, `RECOVERY_COPY_BUCKET` and `RECOVERY_COPY_REQUIRED`, and the server's key has to be made with Backblaze's command
  line, not with the "Write Only" button (`docs/plans/recovery-gap-solution.md`).
