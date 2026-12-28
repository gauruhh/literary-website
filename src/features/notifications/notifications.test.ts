import { createTranslator } from "next-intl";
import { expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import ne from "../../../messages/ne.json";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
vi.mock("@/lib/env", () => ({ hasSupabaseEnv: () => true }));
vi.mock("@/lib/supabase/public", () => ({ createSupabasePublicClient: () => ({ rpc }) }));
const { describe: say, fact } = await import("./data");
const { stopReplyEmails } = await import("./stop");

type Row = Parameters<typeof say>[0];
const ID = "11111111-1111-4111-8111-111111111111";
const row = (kind: string, detail: Row["detail"] = {}, more: Partial<Row> = {}) =>
  ({ id: ID, kind, detail, unread: true, ...more }) as Row;
const words = (locale: "en" | "ne") => {
  const messages = locale === "en" ? en : (ne as unknown as typeof en);
  const t = (namespace: "Notifications" | "Decision" | "Legal" | "Support") =>
    createTranslator({ locale, messages, namespace });
  return {
    own: t("Notifications"),
    decision: t("Decision"),
    legal: t("Legal"),
    support: t("Support"),
  } as unknown as Parameters<typeof say>[2];
};
const kinds: [string, Row["detail"]][] = [
  ...[1, 2, 3, 4, 5].map((level): [string, object] => ["decision", { id: ID, level }]),
  ...["reduced", "ended_early", "reversed"].map((how): [string, object] => [
    "decision_changed",
    { id: ID, how },
  ]),
  ["decision_over", { id: ID }],
  ...["upheld", "reduced", "overturned", "reopened"].map((how): [string, object] => [
    "appeal_answered",
    { id: ID, how },
  ]),
  ["report_reviewed", { acted: true }],
  ["report_reviewed", { acted: false }],
  ["support_reply", { id: ID, ref: "GAU-2026-00125" }],
  ...["submitted", "review", "waiting", "resolved", "closed"].map((status): [string, object] => [
    "support_status",
    { id: ID, ref: "GAU-2026-00125", status },
  ]),
  ["policy", { policy: "terms", effective: "2027-01-20T00:00:00+11:00" }],
] as [string, Row["detail"]][];

it.each(["en", "ne"] as const)("every kind of notice has its words (%s)", (locale) => {
  const texts = kinds.map(([kind, detail]) => say(row(kind, detail), locale, words(locale))!);
  for (const shown of texts) {
    expect(shown.text.trim()).not.toBe("");
    // A missing message would come back as its key.
    expect(`${shown.text} ${shown.more ?? ""}`).not.toMatch(
      /Notifications\.|Decision\.|Legal\.|Support\./,
    );
  }
  expect(new Set(texts.map(({ text, more }) => text + (more ?? ""))).size).toBe(kinds.length);
});

it("a report's outcome leads nowhere and names nobody", () => {
  const shown = say(row("report_reviewed", { acted: true, user: "x" }), "en", words("en"))!;
  expect(shown.href).toBeUndefined();
  expect(JSON.stringify(shown)).not.toContain("x@");
});

it("a reply names the reader and the work, or the reader alone", () => {
  const reply = { reader: "Placeholder Reader", comment_id: "c1" };
  const named = say(row("reply", {}, { ...reply, work_title: "Placeholder" }), "en", words("en"))!;
  expect(named.text).toContain("Placeholder Reader");
  expect(named.href).toBe("/account/notifications/reply/c1");
  const bare = say(row("reply", {}, { ...reply, work_title: undefined }), "en", words("en"))!;
  expect(bare.text).toContain("Placeholder Reader");
  expect(bare.text).not.toMatch(/undefined|null/);
});

it("what the site does not know is left out, never shown broken", () => {
  const t = words("en");
  expect(say(row("something_new"), "en", t)).toBeNull();
  expect(say(row("decision", { id: ID, level: 9 }), "en", t)).toBeNull();
  expect(say(row("decision_changed", { id: ID, how: "other" }), "en", t)).toBeNull();
  expect(say(row("support_status", { id: ID, status: "other" }), "en", t)).toBeNull();
  expect(fact(row("x", ["a"]), "a")).toBeNull();
  expect(fact(row("x", { a: { b: 1 } }), "a")).toBeNull();
});

it("reply emails stop with a whole code only", async () => {
  rpc.mockResolvedValue({ data: true, error: null });
  expect(await stopReplyEmails(ID)).toBe(true);
  for (const code of [null, "", "abc", `${ID}x`]) expect(await stopReplyEmails(code)).toBe(false);
  expect(rpc).toHaveBeenCalledTimes(1);
  rpc.mockResolvedValue({ data: false, error: null });
  expect(await stopReplyEmails(ID)).toBe(false);
});
