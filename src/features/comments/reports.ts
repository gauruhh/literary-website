/** What a report can be about, in the order of the list (migration 24), named for the Studio. */
export const REPORT_CATEGORIES = {
  spam: "Spam",
  harassment: "Harassment or bullying",
  hate: "Hate speech",
  threats: "Threats or violence",
  sexual: "Sexual or inappropriate content",
  privacy: "Privacy violation",
  impersonation: "Impersonation",
  spoilers: "Spoilers",
  other: "Other",
} as const;
export type ReportCategory = keyof typeof REPORT_CATEGORIES;
export const REPORT_KEYS = Object.keys(REPORT_CATEGORIES) as [ReportCategory, ...ReportCategory[]];
export const REPORT_MAX = 500;
/** Categories that cannot be serious in the sense of the question asked with them. */
export const NEVER_SERIOUS: readonly ReportCategory[] = ["spam", "impersonation", "spoilers"];
