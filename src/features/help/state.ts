import type { Category } from "@/features/support/categories";

export type HelpField = "category" | "email" | "message";
export type HelpValues = Partial<Record<HelpField, string>>;
export type HelpAnswer =
  | "sent"
  | "confirm"
  | "same"
  | "notice"
  | "invalid"
  | "pictures"
  | "failed"
  | "limited"
  | "unavailable"
  | "author"
  | "signIn";
export type HelpState = {
  answer?: HelpAnswer;
  /** GAU-2026-00125: for talking about the request; it opens nothing. */
  reference?: string;
  /** The request's own number, for a signed-in reader only. */
  id?: string;
  /** The email provider has accepted the confirmation. */
  mailed?: boolean;
  /** Not every picture could be stored; the message was. */
  picturesLost?: boolean;
  fields?: HelpField[];
  values?: HelpValues;
};
/** What the page says about a subject, before anything is written. */
export type Hints = Partial<Record<Category, string>>;
