import "server-only";
import type { getTranslations } from "next-intl/server";
import { DECISION_CLOCK, isLevel } from "@/features/decisions/decision";
import type { Reader } from "@/features/reader-auth/account-data";
import { momentIn } from "@/lib/i18n/moment";
import type { Database } from "@/lib/supabase/database.types";

type Row = Database["public"]["Functions"]["my_notifications"]["Returns"][number];

export const PAGE = 30;

/** One page of the reader's notices, the newest first. Null: not there yet (before migration 21). */
export async function myNotifications(supabase: Reader["supabase"], before?: string) {
  const { data, error } = await supabase.rpc("my_notifications", {
    p_before: before,
    p_limit: PAGE + 1,
  });
  return error ? null : data;
}

/** The newest notice that fits, among all of the last 90 days. */
export async function findNotice(supabase: Reader["supabase"], fits: (row: Row) => boolean) {
  let before: string | undefined;
  for (let page = 0; page < 20; page++) {
    const { data } = await supabase.rpc("my_notifications", { p_before: before, p_limit: 50 });
    const row = data?.find(fits);
    if (row || !data || data.length < 50) return row ?? null;
    before = data.at(-1)!.id;
  }
  return null;
}

export async function markRead(supabase: Reader["supabase"], rows: readonly Row[]) {
  const ids = rows.filter((row) => row.unread).map((row) => row.id);
  if (ids.length > 0) await supabase.rpc("mark_notifications", { p_ids: ids, p_read: true });
}

/** Opening a decision or a request is reading its notices, also when the way was an email. */
export async function markSeen(supabase: Reader["supabase"], id: string) {
  const { data } = await supabase.rpc("my_notifications", { p_limit: 50 });
  await markRead(
    supabase,
    (data ?? []).filter((row) => fact(row, "id") === id),
  );
}

/** One value of what the database keeps with a notice; anything but text or a number is nothing. */
export function fact(row: Pick<Row, "detail">, name: string): string | null {
  const { detail } = row;
  if (detail === null || typeof detail !== "object" || Array.isArray(detail)) return null;
  const value = detail[name];
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

export type Shown = { text: string; more?: string; href?: string };
type T<Name extends "Notifications" | "Decision" | "Legal" | "Support"> = Awaited<
  ReturnType<typeof getTranslations<Name>>
>;

/** What a notice says and where it leads. Null for a kind this version of the site does not know. */
export function describe(
  row: Row,
  locale: "en" | "ne",
  t: { own: T<"Notifications">; decision: T<"Decision">; legal: T<"Legal">; support: T<"Support"> },
): Shown | null {
  const id = fact(row, "id");
  const how = fact(row, "how");
  switch (row.kind) {
    case "reply":
      return {
        text: row.work_title
          ? t.own("reply", { reader: row.reader, title: row.work_title })
          : t.own("replyUntitled", { reader: row.reader }),
        href: `/account/notifications/reply/${row.comment_id}`,
      };
    case "policy": {
      const name = fact(row, "policy") === "privacy" ? "privacy" : "terms";
      const effective = fact(row, "effective");
      return {
        text: t.legal("newsTitle", { name: t.legal(`${name}Title`) }),
        ...(effective
          ? {
              more: t.legal("effective", {
                date: momentIn(effective, DECISION_CLOCK, locale).longDate,
              }),
            }
          : {}),
        href: `/account/notifications/open/${row.id}`,
      };
    }
    case "decision": {
      const level = Number(fact(row, "level"));
      return isLevel(level) && id
        ? { text: t.decision(`title.${level}`), href: `/account/notices/${id}` }
        : null;
    }
    case "decision_changed":
      return id && (how === "reduced" || how === "ended_early" || how === "reversed")
        ? { text: t.decision(`changed.${how}`), href: `/account/notices/${id}` }
        : null;
    case "decision_over":
      return id ? { text: t.decision("changed.time_over"), href: `/account/notices/${id}` } : null;
    case "appeal_answered": {
      const key =
        how === "reduced"
          ? "appealReduced"
          : how === "upheld" || how === "overturned" || how === "reopened"
            ? how
            : null;
      return key && id
        ? { text: t.decision(`changed.${key}`), href: `/account/notices/${id}` }
        : null;
    }
    case "report_reviewed": {
      const { detail } = row;
      const acted =
        detail !== null &&
        typeof detail === "object" &&
        !Array.isArray(detail) &&
        detail.acted === true;
      return { text: t.own("reviewed"), more: t.own(acted ? "reviewedActed" : "reviewedKept") };
    }
    case "support_reply":
      return id
        ? {
            text: t.own("supportReply", { ref: fact(row, "ref") ?? "" }),
            href: `/account/support/${id}`,
          }
        : null;
    case "support_status": {
      const status = fact(row, "status");
      return id &&
        (status === "submitted" ||
          status === "review" ||
          status === "waiting" ||
          status === "resolved" ||
          status === "closed")
        ? {
            text: t.own("supportStatus", {
              ref: fact(row, "ref") ?? "",
              status: t.support(`status.${status}`),
            }),
            href: `/account/support/${id}`,
          }
        : null;
    }
    // After a restore that could not know what each reader had chosen (migration 31).
    case "emails_off":
      return {
        text: t.own("emailsOff"),
        more: t.own("emailsOffMore"),
        href: "/account/preferences",
      };
    default:
      return null;
  }
}
