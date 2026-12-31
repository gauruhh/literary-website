import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { Place, READ, WRITE } from "../support/b2";

/**
 * The whole way of the list of deletions, with nothing written by hand (second independent review,
 * 30 December 2026, finding A): a database that already had an administrator and readers when
 * migration 32 came, its own answer, the site's own validation and sealing, a stand-in for the place
 * outside, its receipt, the reader script, and the list applied to a copy that is behind.
 *
 * Run by scripts/db/copy-chain.sh, which prepares that database and refuses any that has other people
 * in it. Not part of the ordinary unit tests: they have no database.
 */
const url = process.env.COPY_CHAIN_DB_URL!;
const psql = (command: string) =>
  execFileSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-At", "-q"], { input: command })
    .toString()
    .trim();
const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;
const KEY = "ef".repeat(32);
const asSite = (call: string) =>
  psql(
    `begin; set local request.headers = '{"x-site-key":"${KEY}"}'; set local role anon; select ${call}; commit;`,
  );

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: () => undefined }));
vi.mock("@/lib/supabase/site", () => ({
  createSupabaseSiteClient: () => ({
    rpc: async (name: string, args?: Record<string, number | string | number[]>) => {
      const values = Object.values(args ?? {}).map((one) =>
        Array.isArray(one) ? `array[${one.join()}]` : typeof one === "string" ? quote(one) : one,
      );
      const answer = asSite(`public.${name}(${values.join(", ")})`);
      return { data: answer ? (JSON.parse(answer) as unknown) : null, error: null };
    },
  }),
}));
const { sendListCopy } = await import("@/lib/recovery/copy");
const { recordDeletion, sendNote } = await import("@/lib/recovery/notes");

it("a database that had an administrator before migration 32: sent, noted, read back and applied", async () => {
  // Asked here, too, before the first write: whoever starts this file directly has not passed copy-chain.sh
  // (fourth independent review, finding 1).
  execFileSync("bash", ["scripts/db/throwaway.sh", "check", url]);
  psql(`select private.set_server_key('${KEY}')`);
  const history = psql("select histories[1] from private.site_settings");
  // The reason for this test: not an ordinary uuid.
  expect(history).not.toMatch(/^.{14}[1-8].{4}[89ab]/);

  const place = new Place();
  vi.stubEnv("RECOVERY_COPY_URL", await place.listen());
  vi.stubEnv("RECOVERY_COPY_TOKEN_ID", WRITE.id);
  vi.stubEnv("RECOVERY_COPY_TOKEN", WRITE.key);
  vi.stubEnv("RECOVERY_COPY_KEY", "ab".repeat(32));
  const open = async (args: string[]) => {
    const out = join(mkdtempSync(join(tmpdir(), "gauruh-chain-")), "opened");
    const reader = spawn(process.execPath, ["scripts/backup/open-list-copy.mjs", out, ...args], {
      env: { ...process.env, RECOVERY_READ_TOKEN_ID: READ.id, RECOVERY_READ_TOKEN: READ.key },
      stdio: "pipe",
    });
    let said = "";
    for (const stream of [reader.stdout, reader.stderr])
      stream.on("data", (part: Buffer) => (said += part.toString()));
    expect(await new Promise((done) => reader.on("close", done)), said).toBe(0);
    return { said, list: readFileSync(join(out, "deletions.json"), "utf8") };
  };
  try {
    // A reader takes back a reaction from before names were shown, and it was already there before 32.
    const [reaction, before] = psql(
      "select recovery_id || ' ' || (select list_seq from private.site_settings) from public.reactions where shown_as is null",
    ).split(" ");
    psql(`delete from public.reactions where recovery_id = ${quote(reaction!)}`);
    expect(await sendListCopy()).toBe("sent");
    expect(place.names()).toHaveLength(1);
    expect(psql("select copy_seq = list_seq from private.site_settings")).toBe("t");
    expect(await sendListCopy()).toBe("unchanged");
    const known = join(mkdtempSync(join(tmpdir(), "gauruh-known-")), "deletions.json");
    execFileSync("psql", [url, "-At", "-o", known, "-c", "select private.deletion_list()"]);

    const { list } = await open(["--known", known]);

    // The copy that is behind: the reaction is there again under the number the upgrade gave it.
    expect(psql(`select coalesce(private.list_fault(${quote(list)}::jsonb), 'whole')`)).toBe(
      "whole",
    );
    psql(`delete from private.deletion_records;
          update private.site_settings set list_seq = ${before};
          insert into public.reactions (work_id, user_id, kind, recovery_id)
          select w.id, p.id, 'loved', ${quote(reaction!)} from public.works w, public.profiles p
          where w.slug = 'placeholder-chain' and p.display_name = 'Placeholder Reader';
          select private.recovery_close();`);
    const back = JSON.parse(
      psql(`select private.recovery_reapply(${quote(list)}::jsonb, true)`),
    ) as Record<string, number>;
    expect(back["reaction"]).toBe(1);
    psql("select private.recovery_open(true)");
    expect(
      psql(
        "select cardinality(histories) || ' ' || (select count(*) from public.reactions) from private.site_settings",
      ),
    ).toBe("2 0");
    // The copy, now a database of its own, sends lists of its own, and the reader follows it.
    expect(await sendListCopy()).toBe("sent");
    expect(place.names("list-").sort().at(-1)).toMatch(/^list-0002-/);

    // RECOVER-03. Three readers' comments; a backup of today; then the last seconds of this database.
    const [comment, late, lost] = ["c1", "c2", "c3"].map(
      (end) => `11111111-1111-4111-8111-1111111111${end}`,
    ) as [string, string, string];
    const there = () =>
      psql("select string_agg(right(id::text, 2), ' ' order by id) from public.comments");
    const again = () =>
      psql(`insert into public.comments (id, work_id, user_id, body, created_at)
            select v.id, w.id, p.id, 'Placeholder ' || v.id, now() - interval '1 hour'
            from (values (${quote(comment)}::uuid), (${quote(late)}::uuid), (${quote(lost)}::uuid)) v(id), public.works w, public.profiles p
            where w.slug = 'placeholder-chain' and p.display_name = 'Placeholder Reader'
              and not exists (select 1 from public.comments c where c.id = v.id)`);
    again();
    expect(await sendListCopy()).toBe("sent");
    const backup = psql("select list_seq - 1 from private.site_settings");
    // One is noted at once.
    psql(`delete from public.comments where id = ${quote(comment)}`);
    expect(await recordDeletion()).toBe("recorded");
    // One while the place does not answer: deleted all the same, said truthfully, and caught up with.
    place.refuse = Array.from({ length: 2 }, () => ({ what: "b2_upload_file", status: 503 }));
    psql(`delete from public.comments where id = ${quote(late)}`);
    expect(await recordDeletion()).toBe("late");
    expect(await sendNote()).toBe("recorded");
    // And one whose answer is lost after it has arrived.
    place.refuse = Array.from({ length: 2 }, () => ({
      what: "b2_upload_file",
      status: 503,
      stored: true,
    }));
    psql(`delete from public.comments where id = ${quote(lost)}`);
    expect(await recordDeletion()).toBe("late");
    expect(there()).toBe("");

    // The database is lost now, before another list. What is left: the backup and the place outside.
    psql(`truncate private.deletion_records;
          update private.site_settings set list_seq = ${backup}, copy_seq = null, copy_sha256 = null`);
    again();
    psql("select private.recovery_close()");
    expect(there()).toBe("c1 c2 c3");
    const last = await open(["--nothing-to-compare"]);
    expect(last.said).toMatch(/Added from notes: 3 deletion/);
    const result = JSON.parse(
      psql(`select private.recovery_reapply(${quote(last.list)}::jsonb, true)`),
    ) as Record<string, number>;
    expect(result["comment"]).toBe(3);
    psql("select private.recovery_open(true)");
    expect(there()).toBe("");
    // The next database notes on its own, from number 1.
    psql(
      `delete from private.deletion_records; insert into private.deletion_records (kind, id) values ('comment', ${quote(comment)})`,
    );
    expect(await recordDeletion()).toBe("recorded");
    expect(place.names("note-").sort().at(-1)).toMatch(/^note-0003-000000000001-/);
  } finally {
    await place.close();
  }
}, 60_000);
