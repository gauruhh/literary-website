import { execFile, execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { open as unseal, type Note, type Sealed } from "@/lib/recovery/seal";
import { BUCKET, Place, READ, WRITE } from "../support/b2";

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
/** The same without waiting: two of them are two connections at the same time. */
const psqlSoon = (command: string) =>
  new Promise<string>((done, failed) => {
    const child = execFile(
      "psql",
      [url, "-v", "ON_ERROR_STOP=1", "-At", "-q"],
      { maxBuffer: 64_000_000 },
      (error, out) => (error ? failed(error) : done(out.trim())),
    );
    child.stdin!.end(command);
  });
const asSite = (call: string) =>
  psqlSoon(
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
      const answer = await asSite(`public.${name}(${values.join(", ")})`);
      // psql writes a yes or no as one letter.
      const said = { t: "true", f: "false" }[answer] ?? answer;
      return { data: said ? (JSON.parse(said) as unknown) : null, error: null };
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
  vi.stubEnv("RECOVERY_COPY_BUCKET", BUCKET);
  vi.stubEnv("RECOVERY_COPY_TOKEN_ID", WRITE.id);
  vi.stubEnv("RECOVERY_COPY_TOKEN", WRITE.key);
  vi.stubEnv("RECOVERY_COPY_KEY", "ab".repeat(32));
  const open = async (args: string[], code = 0) => {
    const out = join(mkdtempSync(join(tmpdir(), "gauruh-chain-")), "opened");
    const reader = spawn(process.execPath, ["scripts/backup/open-list-copy.mjs", out, ...args], {
      env: { ...process.env, RECOVERY_READ_TOKEN_ID: READ.id, RECOVERY_READ_TOKEN: READ.key },
      stdio: "pipe",
    });
    let said = "";
    for (const stream of [reader.stdout, reader.stderr])
      stream.on("data", (part: Buffer) => (said += part.toString()));
    expect(await new Promise((done) => reader.on("close", done)), said).toBe(code);
    return { said, list: code ? "" : readFileSync(join(out, "deletions.json"), "utf8") };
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

    // Independent review after the seventh push, S7-1. A deletion waits for its note; the list for GitHub knows it; the
    // author withdraws the work; the copy that says so is lost on the way; only then does the note arrive.
    const unreachable = () => {
      place.refuse = Array.from({ length: 2 }, () => ({ what: "b2_upload_file", status: 503 }));
    };
    const work = "public.works where slug = 'placeholder-chain'";
    const listSeq = () => Number(psql("select list_seq from private.site_settings"));
    const old = listSeq();
    const backupAt = psql("select clock_timestamp()");
    expect(psql(`select status from ${work}`)).toBe("published");
    psql(
      `insert into private.deletion_records (kind, id) values ('comment', ${quote(randomUUID())})`,
    );
    unreachable();
    expect(await recordDeletion()).toBe("late");
    const github = join(mkdtempSync(join(tmpdir(), "gauruh-known-")), "deletions.json");
    execFileSync("psql", [url, "-At", "-o", github, "-c", "select private.deletion_list()"]);
    psql("update public.works set status = 'draft' where slug = 'placeholder-chain'");
    unreachable();
    expect(await sendListCopy()).toBe("failed");
    expect(listSeq()).toBe(old + 2);
    expect(await sendNote()).toBe("recorded");
    expect((await open(["--known", github], 1)).said).toMatch(
      new RegExp(`given out list number ${old + 2}, and the newest one here is number ${old + 1}`),
    );
    // Why it matters: what each list makes of a backup from before all this.
    const after = (text: string) =>
      psql(`begin; set local session_replication_role = replica;
            truncate private.deletion_records;
            delete from public.audit_log where created_at > ${quote(backupAt)};
            update private.site_settings set list_seq = ${old};
            update public.works set status = 'published' where slug = 'placeholder-chain';
            set local session_replication_role = origin;
            select private.recovery_close();
            create temp table answer as select private.recovery_reapply(${quote(text)}::jsonb, true);
            select 'work ' || status from ${work}; rollback;`)
        .split("\n")
        .at(-1);
    expect(after(readFileSync(github, "utf8"))).toBe("work published");
    expect(await sendListCopy()).toBe("sent");
    const whole = await open(["--known", github]);
    expect(whole.said).toMatch(/No note says more than this list/);
    expect(after(whole.list)).toBe("work draft");
    psql("update public.works set status = 'published' where slug = 'placeholder-chain'");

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

    // Fifth independent review, finding 3. That one is lost as well, before it has written a list, and so is the one
    // after it: each time the same old backup, and nothing outside but the lists of the second and the notes of all.
    const restoreAgain = () => {
      psql(`update private.site_settings set histories = histories[1:2], began = began[1:2], list_seq = ${backup},
              copy_seq = null, copy_sha256 = null;
            truncate private.deletion_records`);
      again();
      psql("select private.recovery_close()");
      expect(there()).toBe("c1 c2 c3");
    };
    const histories = () => psql("select histories::text from private.site_settings").slice(1, -1);
    for (const generation of [4, 5]) {
      const line = histories();
      restoreAgain();
      const next = await open(["--nothing-to-compare"]);
      expect(next.said).toMatch(/lost right after it had opened/);
      psql(`select private.recovery_reapply(${quote(next.list)}::jsonb, true)`);
      // Applied twice does no harm.
      psql(`select private.recovery_reapply(${quote(next.list)}::jsonb, true)`);
      psql("select private.recovery_open(true)");
      expect(there()).toBe("");
      expect(histories().startsWith(`${line},`), "it follows the one that was lost").toBe(true);
      psql(
        `insert into private.deletion_records (kind, id) values ('comment', ${quote(randomUUID())})`,
      );
      expect(await recordDeletion()).toBe("recorded");
      expect(place.names("note-").sort().at(-1)).toMatch(
        new RegExp(`^note-000${generation}-000000000`),
      );
    }
    // And one restored beside them from the second: which of the two was in use, nobody here can know.
    restoreAgain();
    const second = await open(["--nothing-to-compare"]);
    const besides = JSON.parse(second.list) as { histories: string[] };
    expect(besides.histories).toHaveLength(5);
    psql(`update private.site_settings set histories = histories || gen_random_uuid(), began = began || (select max(x) from unnest(${quote(
      `{${(JSON.parse(second.list) as { began: number[] }).began.join()}}`,
    )}::bigint[]) x), closed_at = null, closed_as = null;
          grant usage on schema public to public, anon, authenticated;
          insert into private.deletion_records (kind, id) values ('comment', ${quote(randomUUID())})`);
    expect(await recordDeletion()).toBe("recorded");
    expect((await open(["--nothing-to-compare"], 1)).said).toMatch(/two databases that both went/);

    // Finding 2: many at once, more than one note holds, with receipts, lists and notes in any order. Whoever is told
    // "recorded" finds the deletion outside at that very moment.
    psql(
      `insert into private.deletion_records (kind, id) select 'comment', gen_random_uuid() from generate_series(1, 390)`,
    );
    place.slow = 40;
    const outside = () =>
      new Set(
        place.files
          .map(({ body }) => unseal(JSON.parse(body) as Sealed, "ab".repeat(32)) as Note)
          .flatMap(({ records }) => records.map((one) => one.at(-2))),
      );
    const said = { recorded: 0, late: 0, off: 0 };
    await Promise.all([
      ...Array.from({ length: 14 }, async (_, at) => {
        await new Promise((done) => setTimeout(done, at * 90));
        const id = randomUUID();
        await psqlSoon(
          `insert into private.deletion_records (kind, id) values ('comment', ${quote(id)})`,
        );
        const answer = await sendNote();
        said[answer]++;
        if (answer === "recorded")
          expect(outside().has(id), "recorded, so it is outside").toBe(true);
      }),
      sendListCopy(),
    ]);
    expect(said.off).toBe(0);
    while ((await sendNote()) === "late");
    expect(psql("select count(*) from private.open_deletions()")).toBe("0");

    // Question 5: a period ends for a deletion that has no number yet, while the list is written that would give it
    // one. Before, the two waited for each other, and PostgreSQL broke one of them off.
    psql(`create function private.slowly() returns trigger language plpgsql as $$ begin perform pg_sleep(1.5); return old; end $$;
          create trigger zz_slowly before delete on private.deletion_records for each row execute function private.slowly();
          insert into private.backup_log (kind, made_at) values ('automatic', now()), ('personal', now());
          insert into private.deletion_records (kind, id, deleted_at) values ('comment', gen_random_uuid(), now() - interval '900 days');
          update private.site_settings set retention_enabled = true, jobs_ran_at = null`);
    try {
      const overdue = () => psql("select private.retention_step('deletions', false)");
      expect(overdue()).toBe("1");
      const jobs = asSite("public.run_jobs() ->> 'deleting'");
      await new Promise((done) => setTimeout(done, 700));
      expect(await sendListCopy()).toBe("sent");
      expect(await jobs).toBe("true");
      expect(overdue()).toBe("0");
    } finally {
      psql(`drop trigger zz_slowly on private.deletion_records; drop function private.slowly();
            update private.site_settings set retention_enabled = false`);
    }
  } finally {
    await place.close();
  }
}, 120_000);
