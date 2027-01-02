/** The ten subjects of a request, in the order of the list, with their names for the Studio. */
export const CATEGORIES = {
  account: "Account and sign-in",
  reading: "Reading problems",
  technical: "Technical issues",
  comments: "Comments and reactions",
  privacy: "Privacy and data",
  concern: "Report a concern",
  appeal: "Appeal a decision",
  copyright: "Copyright and legal",
  feedback: "Feedback and suggestions",
  other: "Other",
} as const;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as [Category, ...Category[]];
export const isCategory = (value: unknown): value is Category =>
  (CATEGORY_KEYS as readonly unknown[]).includes(value);
export const categoryName = (value: unknown) => (isCategory(value) ? CATEGORIES[value] : "Other");

export const STATUSES = {
  submitted: "Submitted",
  review: "Under review",
  waiting: "Awaiting the reader",
  resolved: "Resolved",
  closed: "Closed",
} as const;
export type Status = keyof typeof STATUSES;
export const PRIORITIES = {
  urgent: "Urgent",
  high: "High",
  normal: "Normal",
  low: "Low",
} as const;
export type Priority = keyof typeof PRIORITIES;
