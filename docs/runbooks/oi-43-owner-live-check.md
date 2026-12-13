# Runbook: OI-43 owner live check (editor content integrity)

For the owner, after PR #12 is merged and running on the dev site. It takes about 15 minutes.
Claude cannot do these checks: they need your signed-in administrator session with MFA, and
Claude never signs in as you.

**Use only a new, clearly labelled placeholder work** (for example the slug
`oi43-live-check-YYYYMMDD`, the title "OI-43 live check (placeholder)", text such as
"Placeholder line one."). Never use an existing work. Delete the placeholder work from Trash at
the end if you wish.

Each step says what you should see. If anything differs, stop, note the time (UTC) and tell
Claude. Claude then reads only that placeholder work's metadata (times, versions, lengths).

## 1. Undo after restoring a version (defect 1)

1. Create the placeholder work. Type "Placeholder line one.", then Save.
2. Type " Placeholder line two.", then Save.
3. Open **History**. Restore the first version, confirm, and wait for "Saved at …".
4. Press **Ctrl+Z** several times.
   - **Expected:** the editor still shows the restored text. Undo never empties it.
5. Reload the page.
   - **Expected:** the restored text is still there.

## 2. Undo after "Use the saved version" (defect 1)

1. Open the same work in a second window. Type " Window two." there, then Save.
2. In the first window, type " Window one." and wait.
   - **Expected:** the "changed somewhere else" banner appears.
3. Choose **Use the saved version**, then press **Ctrl+Z**.
   - **Expected:** the saved version (with "Window two.") stays.

## 3. Leaving through a link right after typing (defect 2)

1. Type " Placeholder line three.", then within a second click **Works** in the admin menu.
2. Open the work again.
   - **Expected:** "Placeholder line three." is there.

## 4. Signing out right after typing (R3)

1. Type " Placeholder line four." and immediately click **Sign out**.
   - **Expected:** a confirmation that mentions unsaved writing on your other devices.
2. Confirm, sign in again (with your code) and open the work.
   - **Expected:** "Placeholder line four." is there.

## 5. Recovery copy and its retention date (R2)

1. Switch the browser offline (developer tools, Network, Offline), type " Placeholder offline.",
   then close the tab.
2. Go back online and open the work again.
   - **Expected:** the "Unsaved writing was found on this device" banner, showing the date when
     the copy will be deleted (30 days after it was written).
3. Choose **Restore unsaved writing**, then Save.

## 6. Two devices (R1, optional)

1. On another device or browser, type in the placeholder work offline, so a recovery copy is
   kept there.
2. On this device, sign out.
   - **Expected:** the confirmation says that unsaved writing kept on other devices becomes
     unrecoverable.
3. On the other device, go online and open the work.
   - **Expected:** a notice that the unsaved writing could not be opened and has been removed.
     Nothing is lost silently, and the saved draft is unchanged.

## Record

Tell Claude the date, the browser and which steps passed. OI-43 stays open until you have
reviewed the fixes and this check.
