import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";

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
    rpc: async (name: string, args?: { p_seq: number; p_sha256: string }) => {
      const answer = asSite(
        `public.${name}(${args ? `${args.p_seq}, ${quote(args.p_sha256)}` : ""})`,
      );
      return { data: answer ? (JSON.parse(answer) as unknown) : null, error: null };
    },
  }),
}));
const { sendListCopy } = await import("@/lib/recovery/copy");

it("a database that had an administrator before migration 32: sent, noted, read back and applied", async () => {
  psql(`select private.set_server_key('${KEY}')`);
  const history = psql("select histories[1] from private.site_settings");
  // The reason for this test: not an ordinary uuid.
  expect(history).not.toMatch(/^.{14}[1-8].{4}[89ab]/);

  const files = new Map<string, string>();
  const place = createServer((request, response) => {
    let body = "";
    request.on("data", (part: Buffer) => (body += part.toString()));
    request.on("end", () => {
      const name = request.url!.split("/").at(-1)!;
      if (request.url!.includes("/object/list/")) {
        const { offset } = JSON.parse(body) as { offset: number };
        response.end(JSON.stringify([...files.keys()].slice(offset).map((one) => ({ name: one }))));
      } else if (request.method === "POST") {
        files.set(name, body);
        response.end(JSON.stringify({ Id: "1", Key: `lists/${name}` }));
      } else {
        response.end(files.get(name));
      }
    });
  });
  await new Promise<void>((done) => place.listen(0, "127.0.0.1", done));
  try {
    const { port } = place.address() as AddressInfo;
    vi.stubEnv("RECOVERY_COPY_URL", `http://127.0.0.1:${port}/storage/v1/object/lists`);
    vi.stubEnv("RECOVERY_COPY_TOKEN", "placeholder-token-placeholder");
    vi.stubEnv("RECOVERY_COPY_KEY", "ab".repeat(32));

    // A reader takes back a reaction from before names were shown, and it was already there before 32.
    const [reaction, before] = psql(
      "select recovery_id || ' ' || (select list_seq from private.site_settings) from public.reactions where shown_as is null",
    ).split(" ");
    psql(`delete from public.reactions where recovery_id = ${quote(reaction!)}`);
    expect(await sendListCopy()).toBe("sent");
    expect(files.size).toBe(1);
    expect(psql("select copy_seq = list_seq from private.site_settings")).toBe("t");
    expect(await sendListCopy()).toBe("unchanged");
    const known = join(mkdtempSync(join(tmpdir(), "gauruh-known-")), "deletions.json");
    execFileSync("psql", [url, "-At", "-o", known, "-c", "select private.deletion_list()"]);

    const out = join(mkdtempSync(join(tmpdir(), "gauruh-chain-")), "opened");
    const reader = spawn(
      process.execPath,
      ["scripts/backup/open-list-copy.mjs", out, "--known", known],
      { env: { ...process.env, RECOVERY_READ_TOKEN: "placeholder" }, stdio: "pipe" },
    );
    let said = "";
    reader.stderr.on("data", (part: Buffer) => (said += part.toString()));
    expect(await new Promise((done) => reader.on("close", done)), said).toBe(0);

    // The copy that is behind: the reaction is there again under the number the upgrade gave it.
    const list = readFileSync(join(out, "deletions.json"), "utf8");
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
    expect([...files.keys()].sort().at(-1)).toMatch(/^list-0002-/);
  } finally {
    place.close();
  }
}, 60_000);
