import { StudioForm } from "@/components/admin/StudioForm";
import { studioDate, studioDateTime } from "@/lib/studio-dates";
import { copyGone, noteCopy } from "./actions";
import { copyIsOver, type BackupState } from "./state";

/** Whether the backups and the regular job work, and the author's own copies. */
export function BackupPanel({ state, now }: { state: BackupState; now: number }) {
  const { automatic, copies, jobs, deleting, list, copying } = state;
  return (
    <>
      <dl className="studio-facts" data-testid="backup-facts">
        <dt>Last automatic backup</dt>
        <dd>{automatic ? studioDateTime(automatic) : "None yet"}</dd>
        <dt>Last run of the regular job</dt>
        <dd>{jobs ? studioDateTime(jobs) : "None yet"}</dd>
        <dt>List of deletions, copied outside the database</dt>
        <dd>
          {copying ? (list ? studioDateTime(list) : "None yet") : "Only with the nightly backup"}
        </dd>
        <dt>Deletion after the published periods</dt>
        <dd>{deleting ? "On" : "Off: records are counted, nothing is deleted"}</dd>
      </dl>
      <h3>Your own copies</h3>
      {copies.length === 0 ? (
        <p className="studio-note">None recorded.</p>
      ) : (
        <ul className="studio-list" data-testid="backup-copies">
          {copies.map(({ id, made }, index) => (
            <li key={id}>
              <span>
                {studioDate(made)}
                {index === 0 ? " · newest, keep it" : ""}
              </span>
              {copyIsOver(copies, id, now) ? (
                <StudioForm
                  action={copyGone}
                  fields={{ id }}
                  label="I have deleted this copy"
                  variant="small"
                  confirm="Have you deleted this copy? This only changes the list; the site cannot delete your files."
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <StudioForm action={noteCopy} label="Record this copy" variant="secondary" testId="note-copy">
        <div className="studio-field">
          <label htmlFor="copy-made">Day the backup was made</label>
          <input id="copy-made" name="made" type="date" required />
        </div>
        <p>
          <label>
            <input type="checkbox" name="checked" value="yes" required /> I opened this copy and its
            checksums were right
          </label>
        </p>
      </StudioForm>
      <p className="studio-note">
        Automatic backups end after 30 days, your own encrypted copies after 90, and the newest
        working copy always stays. Archives of your works are separate and have no end date. How to
        make, check and restore a copy: the backup runbook in the project’s documents.
      </p>
    </>
  );
}
