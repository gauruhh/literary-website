import { policyValues } from "@/config/policy-values";
import { studioDate, studioDateTime } from "@/lib/studio-dates";

/** What the database knows about backups and the regular job (migration 29). */
export type BackupState = {
  /** The last automatic backup that succeeded. */
  automatic: string | null;
  /** The author's own copies that are still kept, the newest first. */
  copies: { id: string; made: string }[];
  /** The last run of the regular job. */
  jobs: string | null;
  /** Whether records are deleted when their period is over. */
  deleting: boolean;
  /** The last copy of the list of deletions outside this database, and whether one is set up. */
  list: string | null;
  copying: boolean;
  /** When that copy was last known to be up to date; not known before migration 33. */
  checked?: string | null | undefined;
  /** The oldest deletion that is not yet known outside. */
  waiting: string | null;
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** The backup runs every night; the scheduler may be some hours late. */
export const AUTOMATIC_LATE_HOURS = 36;
/** The list is copied at every change and at least once a day (before migration 33, only that is known). */
export const LIST_LATE_HOURS = 26;
/** The job looks every minute whether the copy is up to date, and sends again what did not arrive. */
export const CHECK_LATE_MINUTES = 60;
export const NOTE_LATE_MINUTES = 15;
/** The job runs every minute (docs/runbooks/regular-jobs.md). */
export const JOB_LATE_HOURS = 24;

/** Whether an own copy may be deleted: 90 days old, and a newer one has been checked. */
export const copyIsOver = (copies: BackupState["copies"], id: string, now: number) => {
  const copy = copies.findIndex((one) => one.id === id);
  return copy > 0 && now - Date.parse(copies[copy]!.made) > policyValues.backupPersonalDays * DAY;
};

/** What is wrong, in sentences for the author; empty: everything is as it should be. */
export function backupWarnings(
  { automatic, copies, jobs, list, copying, checked, waiting }: BackupState,
  now: number,
): string[] {
  const age = (when: string) => now - Date.parse(when);
  const old = copies.filter(({ id }) => copyIsOver(copies, id, now)).length;
  const newest = copies[0];
  return [
    automatic === null
      ? "No automatic backup has been recorded yet."
      : age(automatic) > AUTOMATIC_LATE_HOURS * HOUR
        ? `The last automatic backup that worked is from ${studioDateTime(automatic)}. A newer one should exist: look at the latest “Backup” run on GitHub.`
        : null,
    !newest
      ? "No backup copy of your own is recorded. Download one, check it and enter it below."
      : age(newest.made) > policyValues.backupPersonalDays * DAY
        ? `Your newest own copy is from ${studioDate(newest.made)}. Make and check a new one; keep the old one until then.`
        : null,
    old > 0
      ? `${old === 1 ? "One of your own copies is" : `${old} of your own copies are`} older than ${policyValues.backupPersonalDays} days and a newer one has been checked. Delete ${old === 1 ? "it" : "them"} and record it below.`
      : null,
    jobs === null
      ? "The site’s regular job has not run yet: no emails go out later and no period is checked."
      : age(jobs) > JOB_LATE_HOURS * HOUR
        ? `The site’s regular job last ran on ${studioDateTime(jobs)}. Look at its scheduler.`
        : null,
    copying && waiting !== null && age(waiting) > NOTE_LATE_MINUTES * MINUTE
      ? `Something was deleted on ${studioDateTime(waiting)} and is still not recorded outside the database. After a complete loss it could come back. Look at the settings (runbook, section 5 E).`
      : null,
    copying && checked === undefined && (list === null || age(list) > LIST_LATE_HOURS * HOUR)
      ? "The list of deletions has not reached its copy outside the database for more than a day. Look at its settings (runbook, section 5 E)."
      : null,
    copying &&
    checked !== undefined &&
    (checked === null || age(checked) > CHECK_LATE_MINUTES * MINUTE)
      ? "The list of deletions outside the database has not been up to date for more than an hour. Look at its settings (runbook, section 5 E)."
      : null,
  ].filter((line) => line !== null);
}
