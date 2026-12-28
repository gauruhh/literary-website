/**
 * What Help & Support takes (owner, decision 1, 2026-12-28). Each topic asks only for what its own
 * requests need. Shared by the pages, the form and the check on the server; no validation library,
 * so the form does not carry one to the browser.
 */
export const TOPICS = ["account", "privacy", "copyright", "safety"] as const;
export type Topic = (typeof TOPICS)[number];

export const REASONS = {
  account: ["signIn", "noEmail", "misuse", "review", "protected", "otherAccount"],
  privacy: ["access", "correct", "delete", "child", "complaint"],
  copyright: ["owner", "agent", "reader"],
  safety: ["harassment", "threat", "exposure", "otherSafety"],
} as const satisfies Record<Topic, readonly string[]>;
export type Reason = (typeof REASONS)[Topic][number];

/** The two references of a topic: required, offered or not asked at all. */
export const REFERENCES: Record<Topic, { original?: boolean; page?: boolean }> = {
  account: {},
  privacy: {},
  copyright: { original: true, page: true },
  safety: { page: false },
};

export const isTopic = (value: string): value is Topic =>
  (TOPICS as readonly string[]).includes(value);

/** One line each: a title or an address of a page. */
export const REFERENCE_MAX = 500;

export type HelpField = "reason" | "original" | "page" | "email" | "message";
export type HelpValues = Partial<Record<HelpField, string>>;
export type HelpAnswer = "sent" | "invalid" | "failed" | "limited" | "unavailable";
export type HelpState = {
  answer?: HelpAnswer;
  /** The fields to correct. */
  fields?: HelpField[];
  /** What was typed, given back to the same person's page after a refused or failed attempt. */
  values?: HelpValues;
};
