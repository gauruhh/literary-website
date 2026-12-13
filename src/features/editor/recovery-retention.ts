/**
 * How long encrypted local recovery copies are kept (OI-43 R2, owner 2026-12-13): 30 days after
 * they were last written. The admin area warns during the last 7 days, listing each work with
 * its deletion date, and says how many were deleted when it removes expired copies.
 */
export const RECOVERY_RETENTION_DAYS = 30;
export const RECOVERY_WARNING_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a copy written at `writtenAt` (ms since epoch) is deleted. */
export function recoveryExpiresAt(writtenAt: number): number {
  return writtenAt + RECOVERY_RETENTION_DAYS * DAY_MS;
}

export function isRecoveryExpired(writtenAt: number, now: number): boolean {
  return now >= recoveryExpiresAt(writtenAt);
}

/** Within the last days before deletion (but not yet deleted). */
export function isRecoveryExpiring(writtenAt: number, now: number): boolean {
  return (
    !isRecoveryExpired(writtenAt, now) &&
    recoveryExpiresAt(writtenAt) - now <= RECOVERY_WARNING_DAYS * DAY_MS
  );
}
