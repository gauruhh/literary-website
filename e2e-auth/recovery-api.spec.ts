import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { place } from "./recovery-place";
import { env, publishableKey, quote, sql, supabaseUrl } from "./support";

/**
 * The list of deletions on its whole way through Supabase's API (sixth push and sixth independent review,
 * 2027-01-02): the role, the time limits and the protections of a real project, which psql and pgTAP do not have.
 * Without a page, so once, in the Chromium project. Codes, numbers and states only; the LOCAL stack only.
 */
test.describe.configure({ mode: "serial" });
test.beforeEach(() => place.up());
test.afterAll(() => place.up());

const ask = async (way: string, method: string, body: object, key = false) => {
  const answer = await fetch(`${supabaseUrl()}/rest/v1/${way}`, {
    method,
    headers: {
      apikey: publishableKey(),
      "Content-Type": "application/json",
      ...(key ? { "x-site-key": env("SITE_SERVER_KEY") } : {}),
    },
    body: JSON.stringify(body),
  });
  return (await answer.json()) as { code?: string } | boolean | null;
};
/** What the scheduler is told: the state of the answer, of the note and of the list. */
const jobs = async () => {
  const answer = await fetch(`http://127.0.0.1:${process.env.E2E_PORT ?? 3200}/api/jobs`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("JOBS_SECRET")}` },
  });
  const { notes, copy } = (await answer.json()) as { notes: string; copy: string };
  return `${answer.status} ${notes} ${copy}`;
};
const waiting = () => Number(sql("select count(*) from private.open_deletions()"));
const somethingIsDeleted = () =>
  sql(`insert into private.deletion_records (kind, id) values ('comment', ${quote(randomUUID())})`);

test("this stack refuses a change without a condition, as a real project does", async () => {
  // Without this protection the tests below would prove nothing about Supabase.
  expect(await ask("policy_versions", "PATCH", { change: "minor" })).toMatchObject({
    code: "21000",
  });
});

test("the list: changed, unchanged, while the place is away, and caught up", async () => {
  somethingIsDeleted();
  const before = await place.lists();
  expect(await jobs()).toBe("200 recorded sent");
  expect(await place.lists()).toBe(before + 1);
  expect(sql("select copy_seq = list_seq from private.site_settings")).toBe("t");
  expect(await jobs()).toBe("200 recorded unchanged");
  expect(await place.lists()).toBe(before + 1);

  somethingIsDeleted();
  await place.down();
  expect(await jobs()).toBe("503 late failed");
  expect(waiting()).toBe(1);
  await place.up();
  expect(await jobs()).toBe("200 recorded sent");
  expect(waiting()).toBe(0);
  expect(await jobs()).toBe("200 recorded unchanged");
});

test("a receipt counts only for the database that wrote the list", async () => {
  const [self, seq] = sql(
    "select histories[cardinality(histories)] || ' ' || list_seq from private.site_settings",
  ).split(" ") as [string, string];
  const receipt = (p_database: string, key = true) =>
    ask(
      "rpc/recovery_copied",
      "POST",
      { p_database, p_seq: Number(seq), p_sha256: "ab".repeat(32) },
      key,
    );
  const noted = () => sql("select copy_seq || ' ' || copied_at from private.site_settings");
  const before = noted();
  expect(await receipt(randomUUID())).toBe(false);
  expect(await receipt(self, false)).toMatchObject({ code: "42501" });
  // Its own, once more: said to have arrived, and nothing is changed.
  expect(await receipt(self)).toBe(true);
  expect(noted()).toBe(before);
});
