# OI-43: content integrity investigation (2026-12-13)

Status: **open.** The two defects found are fixed, with regression tests, on branch
`oi-43-content-integrity`. OI-43 stays open until those fixes pass CI and the owner reviews
this report. History recovered the lost text in December, but that recovery is not treated as
a resolution.

## 1. Scope and method

- **Data inspected (authorised by the owner, 2026-12-13):** read-only, revision and audit
  **metadata** of the fabricated placeholder work `live-m4-story` only: times, revision
  reasons, document sizes in bytes, whether a revision equals the one before it, audit actions
  and versions. **No document text was read.** No other work or account was queried, and
  nothing was written.
- **Code read:** the autosave controller (`src/features/editor/autosave.ts`), the editor
  (`LiteraryEditor.tsx`), local recovery copies (`recovery-store.ts`, `recovery-crypto.ts`),
  revisions and restore, publishing (`src/features/publishing/actions.ts`, `publish_work`) and
  the proxy's handling of an ended session.
- **Reproduction:** new fabricated, labelled placeholder text only ("Placeholder undo base.",
  "Placeholder newer text.", and similar), in unit tests and in the Admin auth browser suite
  against the CI's local Supabase stack. No valuable or original literary content was used.

## 2. What happened (2026-12-03, M4 live check step 3)

All times are UTC. Each document size is the stored JSON's length in bytes. An empty document
is 51 bytes.

| Time | Revision or audit | Size | Reading |
|---|---|---|---|
| 11:48:29 | autosave checkpoint | **51** | The draft was empty for a moment: consistent with the owner clearing the text before re-pasting the verse (the OI-27 repeat). The 11:53 publication is 326 bytes again |
| 12:16:26 | manual + `replaced` | 340 / 341 | Two-tab conflict check: "Keep the text in this window" |
| 12:17:58 | `unsaved_copy` | 355 | Two-tab conflict check: **"Use the saved version"** in tab B. Tab B's editor then held the saved text, **with its own discarded text still in its undo history** (Defect 1) |
| 12:33:09 | autosave | 375 | "placeholder edit one" typed |
| 12:38:13 | manual save | **372** | "one" missing (3 bytes): **first unexplained loss** |
| 12:38:25 / 12:42:16 | publish v31 / v32 | 372 / 392 | Each equal to the draft saved just before it |
| 12:56:06 | `before_restore` | **347** | The draft had lost 45 bytes since v32 (between 12:43 and 12:48 according to the owner's run): **second unexplained loss**. The owner restored v32 from History |
| 13:09:03 | publish v46 | 436 | Not described in the owner's report. It equals the draft at the time (not an out-of-date publication) |
| 13:55:19 | publish v48 | 460 | The planned publication; final state verified byte for byte |

**Publication:**
- every publication is audited (`work.status` or `work.republished`) and goes through the
  preview page's form with the expected version;
- the database refuses an out-of-date version, and that refusal was seen at step 3;
- **there is no automatic or background path to publication.**

So v46 was a click on **Publish this version** in a preview that was current at the time,
most likely during the repeated attempts at step 13. This is a usability matter, not data
corruption, and it is noted for the Phase 7 preview review.

## 3. Areas investigated

| Area | Finding |
|---|---|
| Autosave ordering and races | One save at a time; a newer change waits for the save in flight; every save sends `expectedVersion`. **No defect.** Unit tests cover each case |
| Concurrent editing (two windows or tabs) | Version check; the conflict is shown; the text that is not kept goes to History (`replaced`, `unsaved_copy`). **Defect 1** (below) was in the window that chose "Use the saved version" |
| Stale overwrite | A save from an out-of-date window is refused by the database (version check), never applied. **No defect** |
| Conflict handling | As above; the conflict state is never overwritten by a later save. **Defect 1** |
| Network interruption and retry | "Offline" or "Save failed", an encrypted local copy, a retry with the same version; covered by E2E since M3. **No defect** |
| Session expiry | The proxy sends the save to sign-in (303) and it fails. The text stays in the window and in the encrypted local copy, and is offered after signing in. **No defect**; a new E2E test proves it |
| Navigation and refresh | Reload and closing the tab: the local copy, then recovery (E2E since M3). **Defect 2: leaving through an in-app link within about a second of typing (before the autosave delay ended)** |
| Revision recovery | `before_restore` keeps the replaced draft; restore is versioned. **Defect 1** let Undo cross a restore too |
| Unintended publication | Not possible without the form and the current version (section 2) |

## 4. Defects found and fixed

### Defect 1: Undo could step back across a replaced or restored text (confirmed)

**Cause.** When the editor's whole text was replaced, by "Use the saved version" in a
conflict or by **Restore** from History, the editor used TipTap's `setContent`. That
replacement was an ordinary undoable step. Pressing **Ctrl+Z**, or **Undo** in the toolbar,
afterwards brought back the text from before the replacement:
- in a conflict, the discarded text;
- after a restore, the newer text that had just been replaced.

Autosave then stored it as the draft, quietly undoing the owner's choice.

**Fit with 2026-12-03.** This fits both losses:
- tab B chose "Use the saved version" at 12:17;
- its undo history still held its own older text;
- an Undo in that tab, for example to correct a typo, would have replaced newer lines with
  older ones.

It is not proven: the metadata cannot show keystrokes.

**Fix.**
- `src/features/editor/replace-content.ts` builds a **fresh editor state** for a replacement,
  with the same schema and plugins and an empty undo history.
- `LiteraryEditor.tsx` uses it for every whole-text replacement.
- Undo can no longer go back past a replaced or restored text.

**Tests.**
- **Unit**, `replace-content.test.ts`:
  - nothing to undo or redo after a replacement;
  - Undo after later typing stops at the replacement;
  - a demonstration of the old behaviour.
- **Browser**, `e2e-auth/autosave.spec.ts`:
  - "OI-43: Undo cannot step back past a version restored from History";
  - "OI-43: after 'Use the saved version', Undo cannot bring back the discarded text" (the
    discarded text stays in History).

### Defect 2: leaving through an in-app link right after typing cancelled the save (confirmed)

**Cause.**
- Autosave waits 1 second after typing stops (5 seconds at most during continuous typing),
  and the encrypted local copy is written 300 ms after a change.
- Leaving through a link inside the admin (for example **Works** or **Preview and publish**)
  unmounts the editor without a page unload. The `beforeunload` warning doesn't fire.
- The unmount cancelled both timers, so the last words typed were neither saved nor kept
  locally.

**Fit with 2026-12-03.** This fits the loss of "one" (typed, then **Preview and publish**
clicked straight away). It is not proven either.

**Fix.**
- When the editor closes with unsaved changes, `AutosaveController.close()` sends the current
  text as a final save at once.
  - If a save is in flight, it waits for it and sends with the new version.
  - It never sends during a conflict (the conflict choice stays the owner's), and a failure is
    contained.
- The editor also writes the pending local copy immediately on closing, so if the final save
  fails (offline, session ended), the text is offered when the work is next opened.

**Tests.**
- **Unit**, `autosave.test.ts` "close": six cases:
  - sends at once;
  - nothing when saved;
  - never during a conflict;
  - after a save in flight, with the new version;
  - nothing added when the flight covers every change;
  - a failure is contained.
- **Browser**: "OI-43: leaving through a link right after typing still saves the text".

### Session expiry: no defect, proven by a new test

"OI-43: writing after the session has ended is kept and recovered after signing in":
1. the cookies are cleared mid-edit;
2. the text is typed;
3. the test checks that the draft is unchanged and nothing claims "Saved";
4. after signing in again, **Restore unsaved writing** saves it, and the local copy is
   deleted.

## 5. Reproduction on unfixed code

All runs below use the **unfixed editor** (commit 992ebde), with the regression tests added.
Only fabricated placeholder text is used.

**Run 49099076332: the whole suite.**
- "Undo cannot step back past a version restored from History" **failed as predicted**:
  - after the restore and new typing, Undo went back past the restored text to older
    placeholder verse from an earlier test;
  - expected "Placeholder undo base.", received the older verse.
- The file runs in serial mode, so the remaining OI-43 tests were skipped after that failure
  ("4 did not run").
- Everything else: 152 passed. In the Firefox step, 26 passed and 1 failed: the known page
  crash (finding 7).

**Run 49101052691: each OI-43 test on its own** (temporary branch `oi-43-repro`, never merged;
the corrected version of the failed attempt 49100791843).

| Test | Result on the unfixed editor | What it shows |
|---|---|---|
| Undo cannot step back past a restored version | **Failed** | Expected "Placeholder undo base."; Undo emptied the editor, going back past the restore. Defect 1 |
| After "Use the saved version", Undo cannot bring back the discarded text | **Failed** | Expected "kept by window one"; Undo removed the chosen text. Defect 1 |
| Leaving through a link right after typing still saves | **Failed** | Expected the stored draft to contain the typed text; it was empty. Defect 2 |
| Writing after the session ended is recovered | **Failed: a test error, not evidence** | The test waited for the editor to become editable, but a found copy correctly pauses editing until the author chooses. Corrected (d719420); see the next run |

**Run 49101736192: the corrected session-expiry test alone: passed** on the unfixed editor. As concluded in section 3, session expiry was never a defect: the text was kept and recovered. The test now guards that behaviour.

**After the fixes (commit 547629d onwards, PR #12):** Admin auth run 49102297028, job "Chromium and WebKit": **158 passed, 3 skipped, 0 failed** (the three skips are the Chromium-only measurements on WebKit: analytics dashboard, analytics lab measurement, search lab measurement). This includes all four OI-43 tests in Chromium and WebKit: Undo after a restore keeps the restored text; Undo after "Use the saved version" keeps the saved version; leaving through a link saves the draft first; session expiry keeps and offers the text. CI run 49102297038: unit, build, E2E and accessibility passed. The same tests failed on the unfixed editor (runs 49101052691 and 49099076332 above), so the change in result comes from the fix, not from the tests.

Firefox (same run, its own job): the prerequisite step (Chromium enrolment and placeholder works) **passed**; the Firefox test step **failed** with the known finding 7 ("Page crashed" in `reader-account.spec.ts`, 18 passed and 8 not run before the crash). This is a browser-test failure, not a setup failure, and is unrelated to OI-43; it stays open and visible, and the released-Firefox manual check stays a launch gate.

The R1 to R3 changes (commit 6788980: recovery-failure notice, cross-device sign-out warning, 30-day retention with warnings, saving before sign-out) are verified in Admin auth run 49104077668: Chromium and WebKit **161 passed, 3 skipped, 0 failed**. That is the 158 above plus the three new tests: expired copies deleted with a notice and expiring copies listed with links; an unreadable copy reported and removed, never silently; text typed just before signing out saved, with the cross-device warning. CI 49104077617 passed. Firefox: setup passed, then finding 7 in the same test as before. The owner's live check is `docs/runbooks/oi-43-owner-live-check.md` (on the FR-07/FR-19 branch until merged).

## 6. Review of the encrypted local recovery copies (owner request, 2026-12-13)

Reviewed by reading the code: `recovery-store.ts`, `recovery-crypto.ts`, the editor's
recovery logic, sign-out (`admin-auth/actions.ts`, `SignOutButton`), `RecoveryOwnerGuard` and
migration 4 (`editor_recovery_keys`). Nothing was run against the hosted project.

**Design:**
- **Encryption.** Each copy is encrypted in the browser with AES-256-GCM, with a fresh 96-bit
  IV, and its additional data names the owner and the work or chapter. A copy can't be opened
  with another account's key, or moved to another work.
- **The key.**
  - The 256-bit key lives in `public.editor_recovery_keys`, readable and deletable only by its
    own aal2 administrator (RLS).
  - It reaches the editor through the server-rendered admin page, which is `no-store`.
  - The browser imports it as **non-extractable** and never writes it to storage.
- **Storage.** IndexedDB holds only ciphertext and an owner record.

| Aspect | Finding | Assessment |
|---|---|---|
| **Session isolation** | When another account opens the admin area in this browser, every copy is deleted first (`claimRecoveryStore`, also run by `RecoveryOwnerGuard`). A copy whose owner or additional data doesn't match can't be decrypted, and is deleted. Readers never receive a key: the policy needs the aal2 administrator | **Sound** |
| **Shared-device privacy** | The device holds ciphertext only. Opening a copy needs the owner's aal2 session (password and TOTP). Signing out deletes the copies on this device **and the key on the server**, so a copy left anywhere else can never be decrypted | **Sound** |
| **Sign-out** | Before signing out, the button counts this device's copies and asks for confirmation if any exist; then it clears them and the server action deletes the key | **Sound, with R1 below** |
| **Session expiry (not sign-out)** | The key stays, and the copies stay on the device. After signing in again the copy is offered (new E2E test, section 4) | **Sound** |
| **Reliability** | A copy is written 300 ms after a change. Since this fix, it is also written at once when the editor closes, and it is deleted only after the server confirms the same text. Recovery runs before editing is allowed, so a found copy is never overwritten. The tests cover a crashed tab, offline, server errors and session expiry | **Sound, with R1** |
| **Data retention** | A copy is kept until it is saved, signed out, replaced by another account's claim, or found unreadable. **There is no maximum age**, and the key lasts until sign-out | **R2 below** |

**Findings and what was done** (owner decisions 2026-12-13; nothing stores plaintext, and the
encryption is unchanged):

**R1. Signing out on one device made unsaved writing on the owner's other devices
unrecoverable, and the copy was then deleted without a message.**

*Done:*
- When a copy can't be opened, the editor now says so: "could not be opened… cannot be
  recovered and has been removed" (`data-testid="recovery-lost"`). The saved draft is
  unchanged.
- The sign-out confirmation now **always** says that any unsaved writing kept on other devices
  becomes unrecoverable, and how much is kept on this device.
- The text it shows cannot be recovered by anyone: the key was random and has been deleted.
  Keeping the ciphertext would only hide the loss.

*Investigation: can the loss be prevented without weakening security?*
- **Not with the current design.**
  - The server deletes the single per-account key so that copies left on **any** device (a
    shared or lost one where the owner never signed out) become permanently unreadable. That
    is the shared-device protection.
  - Keeping the key at sign-out would remove that protection.
  - Asking "keep other devices' copies?" would make it optional.
- **Prevention needs a schema change** (an architecture change, not authorised now). Two
  possibilities:
  - **per-device keys**, with "sign out" deleting this device's key and a separate "sign out
    everywhere" deleting all of them;
  - **a server-side register of which works have unsaved copies on which device** (ids and
    times only, no text), so sign-out can name them before deleting the key.
- **Recommendation:** per-device keys, as a later ADR-026 revision with a reviewed migration.
  Until then, the warning and the notice make the loss visible, never silent.
- **One remaining silent deletion, kept deliberately:** when a **different administrator
  account** opens the admin area in the same browser, the previous account's copies are deleted
  (ADR-026, to protect that account on a shared browser). The site has a single administrator,
  so this does not arise in normal use. It is listed here so it is not hidden.

*Tests:* "R1: a copy that can no longer be opened is reported, never discarded silently"
deletes the key as postgres, which is what signing out elsewhere does. The sign-out test in
`admin-auth.spec.ts` checks the warning.

**R2. Copies had no retention limit.**

*Done:*
- Copies are deleted **30 days** after they were last written (`recovery-retention.ts`).
- On every admin page (`RecoveryOwnerGuard`), copies in their last **7 days** are listed. Each
  shows its date, its deletion date and a link to its editor page. The page path is stored with
  the copy, and it holds no text.
- When expired copies are deleted, the admin page says how many.
- The recovery banner shows each copy's deletion date.

*Risk reviewed:*
- A copy is the only version of its text **only if every save failed** and the owner did not
  return to the work for 30 days.
- The owner sees the banner whenever that work is opened, and the list on every admin page
  for the last 7 days.
- Saved drafts and History are never affected.

*Tests:* unit (`recovery-retention.test.ts`). Browser: "R2: copies are deleted after 30 days,
with a warning and a link before" uses fabricated copies of random bytes, written 31 and 25
days ago.

**R3. Typing and then pressing Sign out within the autosave delay could lose the last
keystrokes.**

*Done:*
- Before asking, sign-out now makes every open editor **save at once** (`flushBeforeSignOut`,
  `AutosaveController.flush()`, waiting at most 5 seconds).
- If the save fails, the editor writes the encrypted local copy at once, so the warning counts
  it.
- No copy can be written after the key is deleted, because the pending write is done first.

*Tests:* unit (`flush`, `sign-out-flush.test.ts`). Browser: "R3: text typed just before
signing out is saved first, and the warning names other devices".

## 7. Conclusion and remaining uncertainty

**Cause of the 2026-12-03 losses: not conclusively identified.**
- Defects 1 and 2 are real, were present on 2026-12-03, and each fits one loss.
- A deliberate deletion by the owner during the check cannot be excluded from metadata. The
  owner does not remember one.
- No evidence points to the server, the database or the autosave ordering: every stored
  version equals what the browser sent, and no out-of-date write was ever accepted.

**Prevention and recoverability now in place:**
1. Undo cannot cross a replaced or restored text.
2. Leaving the editor by any route saves at once, or keeps an encrypted local copy.
3. A text made unsaveable (offline, session ended, server error) stays in the window and the
   local copy until the owner chooses.
4. Every replaced, restored or discarded draft is kept in History (`before_restore`,
   `replaced`, `unsaved_copy`), with autosave checkpoints at most 10 minutes apart.
5. Nothing is published without the preview form and the current version.
6. Before Option B was accepted, the encrypted daily Backups were proven restorable.

**Recommendation to the owner before entering valuable originals:**
- keep a separate copy of each original outside the site until launch;
- check the History entry after any conflict or restore;
- report any unexplained change at once, with the time, so the metadata can be matched while
  it is fresh.

**OI-43 stays open until:**
- the fixes pass CI (Firefox finding 7 is reported separately and never as passed);
- the owner reviews this report;
- a short owner live check on a new placeholder work repeats the conflict, restore and
  leave-right-after-typing cases (the steps will be added to
  `docs/runbooks/phase-5-owner-live-check.md` when the owner approves).

## 8. Owner live check (2026-12-13/14) and acceptance review

**Setup:** run by the owner with `npm run dev` on `develop` at 13dc444 (PR #12 merged), against
the dev project, in the owner's own browser, signed in with MFA. Steps from
`docs/runbooks/oi-43-owner-live-check.md`, given one at a time by Claude.

**Placeholder:** new work `oi43-live-check-20261214`, titled "OI-43 live check (placeholder)",
with placeholder lines only. Between steps, Claude read only this work's metadata: draft version,
times, sizes and History labels, never its text.

| Step | Runbook | Owner observation | Read-only database evidence (UTC, 2026-12-13) | Result |
|---|---|---|---|---|
| 1 | §1.1–2 | Work created; two lines saved | Draft v4 at 16:21:05; History `autosave` 16:20:28 | ✅ |
| 2 | §1.3–5: restore, then Ctrl+Z ×5, reload | Restored text stayed; undo changed nothing; same after reload | Draft v5 at 16:22:56; History `before_restore` 16:22:56 kept the replaced draft | ✅ defect 1 |
| 3 | §2: two windows, "Use the saved version", Ctrl+Z ×5 | Conflict warning shown; window 1 showed window 2's text; undo changed nothing | Draft v10 at 16:30:28; History `unsaved_copy` 16:32:11 kept window 1's discarded text | ✅ defect 1 |
| 4 | §3: type, then click Works within a second | Line three present after reopening; no leave-page question | Draft v20 at 16:37:01, larger: saved on the server | ✅ defect 2 |
| 5 | §4: type, then sign out at once | Autosave saved the text before Sign out could be clicked; the unsaved sign-out case was **not reproduced manually** | Draft v28 at 16:39:40, larger | **Accepted by the owner** on this observation and the automated R3 tests |
| 6 | §5: offline, close tab, reopen, restore | Offline status shown; "Unsaved writing was found on this device", copy dated 14 Dec 2026 03:48 (browser time), deletion date 13 Jan 2027; restored and saved | Draft v29 at 16:50:52, larger; History `autosave` 16:50:52 | ✅ R2 |
| — | §6: two devices (R1, optional) | Not run | — | Covered by automated tests only |

- The browser's 14 Dec 03:48 and the database's 13 Dec 16:48–16:50 UTC are the same moment
  in the browser's time zone.
- The deletion date is 30 days after the copy was written, as R2 requires.

**Other works untouched:** 12 works in all (the 11 before plus this placeholder). The latest
change to any other draft is still 2026-12-06 13:54:12 UTC, unchanged since the snapshot
before the check.

**Acceptance review (for the owner's decision):**
- *Resolved and verified:*
  - defect 1, undo across a restored or replaced text (steps 2 and 3);
  - defect 2, leaving right after typing (step 4);
  - R2, local recovery with 30-day retention (step 6).
  - Each step is also covered by the CI regression tests: PR #12, Chromium and WebKit 161 passed.
- *Accepted on automated evidence:*
  - R3, saving before sign-out (step 5, owner decision 2026-12-14);
  - R1, two devices (optional step not run).
- *Not resolved, and not claimed:*
  - The cause of the 2026-12-03 losses stays not conclusively identified (section 7). Defects 1
    and 2 each fit one loss; a deliberate deletion cannot be excluded.
- *Unchanged gates:*
  - Firefox finding 7, a Phase 8 release gate and never reported as passed;
  - the content-fidelity sign-off before launch.
- *Recommendation:* close OI-43 as **"fixed and verified; historical cause not conclusively
  identified"**, keeping the section 7 recommendations for valuable originals. Closing needs
  the owner's explicit decision; until then OI-43 stays open.
- *Placeholder work:* left in place as evidence. The owner may move it to Trash from the
  dashboard; Claude does not modify dev data.

## 9. Owner decision (2026-12-14): OI-43 closed

The owner accepted and closed OI-43 as **fixed and verified, with the historical cause not
conclusively identified**. These remain in force and are kept as written above:
- the manual evidence (section 8) and the automated regression results (PR #12; sections 4
  and 5);
- the limitations: step 5 (sign-out) and the two-device case (R1) rest on automated tests;
  Firefox finding 7 is a Phase 8 release gate;
- the precautions for valuable originals (section 7).

Any new unexplained change to a text is a new issue, reported at once with its time.

## 10. Addendum (2026-12-26): a further way to lose text, found and corrected

OI-43 stays closed as the owner decided. This is new evidence about its open question, the historical cause.

**Found** in the Phase 7 review, with fabricated text: after writing, leaving the page (Preview, or the list of works)
and coming back with the browser's Back, the editor opened the text as it was when the page was *first* opened. The
newer words were safe in the database. But the next change was then refused as "changed in another window", and the
author, seeing old text and a question, could choose the old one.

**Cause:** Next.js keeps a page that was left and shows it again on Back, with the draft it was first given. The editor
is made anew at that moment and trusted that draft.

**Corrected** (08dbda1): on opening, the editor waits for a save that is still under way and reads the newest draft.
Tested in Chromium, WebKit and Firefox: Back after Preview, Back after the list, the link, offline and back; also a
test in `e2e-auth/studio.spec.ts` and unit tests.

**What this says about 2026-12-03:** it fits a loss right after moving between pages. It cannot be proven from the
records, so the conclusion "historical cause not conclusively identified" stands.
