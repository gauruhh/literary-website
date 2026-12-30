/**
 * The numbers the published policies promise, in one place. The site reads them from here, the
 * database keeps its own (private.kept_for and the functions named below), and
 * tests/unit/policy-values.test.ts fails when the site, the migrations, the interface texts or either
 * language of the policies say something else. What to do when one changes: docs/legal/keeping-policies-true.md.
 */
export const policyValues = {
  /** Years; confirmed with a checkbox at registration, no birth date (migration 27). */
  minimumAge: 13,
  /** Days before a significant change of a policy takes effect (migration 22). */
  policyNoticeDays: 14,
  /** Days in which a decision can be appealed, or as long as it applies (migration 24). */
  appealDays: 90,
  /** Days in which a resolved request can be answered (migration 25). */
  supportReopenDays: 14,
  /** Months after the final closure of a help request. */
  supportMonths: 12,
  /** Days a guest may take to confirm a request before it is deleted. */
  supportUnconfirmedDays: 2,
  /** Days a registration waits for its email address to be confirmed (migration 31). */
  registrationDays: 30,
  securityDays: 90,
  noticesDays: 90,
  reportsDays: 90,
  /** The words of a comment the author hid or removed. */
  evidenceDays: 90,
  flagsDays: 90,
  /** What is left of a decision when its account has been deleted. */
  archiveDays: 90,
  /** That an email was sent; its address goes when it has been sent. */
  emailDays: 30,
  analyticsMonths: 25,
  /** The protected mark of a permanently suspended address after its account was deleted. */
  barredMonths: 12,
  /** The list of deletions, at least; longer while an older backup is still kept. */
  deletionDays: 90,
  backupAutomaticDays: 30,
  backupPersonalDays: 90,
  /** The cookie that remembers the choice about statistics. */
  cookieChoiceMonths: 12,
  /** Days after which an open request is pointed out: about privacy, and any other. */
  privacyReminderDays: [7, 14, 21],
  supportReminderDays: [30, 60, 90],
} as const;
