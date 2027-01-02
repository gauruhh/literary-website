import type { Level } from "@/features/decisions/decision";

export const LEVEL_NAMES: Record<Level, string> = {
  1: "Warning",
  2: "No comments for 24 hours",
  3: "No comments for 7 days",
  4: "Suspended for 30 days",
  5: "Suspended permanently",
};
export const FLAG_NAMES: Record<string, string> = {
  three_reporters: "Reported by three different readers within 24 hours",
  fast_comments: "Ten comments within one minute",
  same_comments: "Three identical comments within five minutes",
  many_reports: "Sent ten reports within 24 hours",
  serious_report: "Serious report: threat, private information or danger",
};
export const ENDING_NAMES: Record<string, string> = {
  time_over: "Ended on time",
  ended_early: "Ended early",
  reversed: "Reversed",
  replaced: "Replaced by a newer decision",
  stood: "Stood",
};
export const OUTCOME_NAMES: Record<string, string> = {
  upheld: "Upheld",
  reduced: "Reduced",
  overturned: "Overturned",
};
export const EVENT_NAMES: Record<string, string> = {
  made: "Decided",
  reduced: "Reduced",
  ended_early: "Ended early",
  reversed: "Reversed",
  replaced: "Replaced by a newer decision",
  time_over: "Time over",
  appealed: "The reader appealed",
  upheld: "Appeal: decision upheld",
  overturned: "Appeal: decision overturned",
  reopened: "Appeal opened again",
};
export const KEPT_NAMES: Record<string, string> = {
  hidden: "Hidden",
  spam: "Marked as spam",
  removed: "Removed",
};
