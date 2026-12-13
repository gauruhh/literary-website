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

**After the fixes:** {{AFTER_FIX}}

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

**Findings for the owner** (neither is a confidentiality issue, so neither is fixed without a
decision):
- **R1. Signing out on one device silently discards unsaved writing on the owner's other
  devices.**
  - **Cause:** sign-out deletes the server key, so copies kept on another device become
    unreadable. The next time that work is opened there, the copy is deleted **without a
    message**. The confirmation counts only this device's copies.
  - **Proposal (small, no migration):**
    - tell the author when a copy could not be opened ("Unsaved writing kept on this device
      could not be opened, because you signed out elsewhere; it has been deleted");
    - say in the sign-out confirmation that writing kept unsaved on other devices also becomes
      unrecoverable.
  - **Alternative:** one key per device. It needs a migration and gives a weaker guarantee on
    shared devices, so it is not recommended.
- **R2. No retention limit.**
  - **Proposal:** delete copies older than **30 days** when the editor or admin area opens.
    The copy is offered before that, and the confirmation shows its date (`writtenAt` is
    already stored).
  - **Alternative:** keep the current behaviour (kept until saved or signed out).
- **R3 (low, recorded only).** Typing and then pressing **Sign out** within 300 ms can leave the
  last keystrokes unsaved. The copy is written after sign-out has deleted the key, so it is
  unreadable and is deleted at the next visit: nothing leaks. It can't happen with deliberate
  use, and no change is proposed.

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
