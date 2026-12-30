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
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The backup runs every night; the scheduler may be some hours late. */
export const AUTOMATIC_LATE_HOURS = 36;
/** The list is copied at every change and at least once a day. */
export const LIST_LATE_HOURS = 26;
/** The job runs every minute (docs/runbooks/regular-jobs.md). */
export const JOB_LATE_HOURS = 24;

/** Whether an own copy may be deleted: 90 days old, and a newer one has been checked. */
export const copyIsOver = (copies: BackupState["copies"], id: string, now: number) => {
  const copy = copies.findIndex((one) => one.id === id);
  return copy > 0 && now - Date.parse(copies[copy]!.made) > policyValues.backupPersonalDays * DAY;
};

/** What is wrong, in sentences for the author; empty: everything is as it should be. */
export function backupWarnings(
  { automatic, copies, jobs, list, copying }: BackupState,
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
    copying && (list === null || age(list) > LIST_LATE_HOURS * HOUR)
      ? "The list of deletions has not reached its copy outside the database for more than a day. Look at its settings (runbook, section 5 E)."
      : null,
  ].filter((line) => line !== null);
}
