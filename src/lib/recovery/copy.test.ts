import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readRecoveryCopyEnv } from "@/lib/env";
import {
  copyName,
  databaseMark,
  isWholeList,
  listSum,
  openList,
  sealList,
  type SealedList,
} from "./seal";

/* The copy outside the database, with a stand-in for the other place. Numbers and codes only. */
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (work: () => Promise<void>) => void work() }));
const rpc =
  vi.fn<(name: string, args?: object) => Promise<{ data?: unknown; error: object | null }>>();
vi.mock("@/lib/supabase/site", () => ({ createSupabaseSiteClient: () => ({ rpc }) }));
const { sendListCopy } = await import("./copy");

const KEY = "ab".repeat(32);
const TOKEN = "placeholder-token-placeholder";
/** With its sum, as the database writes it. */
const whole = <T extends object>(list: T) => ({ ...list, sum: listSum(list) });
const LIST = whole({
  format: "gauruh-deletions",
  version: 3,
  // What migration 32 works out for an administrator that is already there (second review, finding A):
  // a number PostgreSQL takes, without the version and variant of an ordinary uuid.
  histories: ["17c6e1e0-6dc1-3f61-c75a-90267d0d1dde"],
  began: [0],
  confirmed: null as number | null,
  seq: 7,
  made_at: "2027-01-05T10:20:30.123456+00:00",
  final: false,
  records: [["account", "11111111-1111-4111-8111-111111111111", "2027-01-05T10:20:00+00:00"]],
  silent: ["22222222-2222-4222-8222-222222222222"],
  deleting: false,
  barred: [],
  terms: [],
  policies: [],
  waiting: [],
  held: [["account", "33333333-3333-4333-8333-333333333333", null]],
  requests: [["77777777-7777-4777-8777-777777777777", "review", null, null]],
  cases: [],
  decisions: [],
  hidden: [],
  keys: [],
  grants: [],
  works: [],
  chapters: [],
  collections: [],
});
const files = new Map<string, string>();
const seen: { method?: string | undefined; token?: string | undefined }[] = [];
let status = 200;
/** What the place answers when it is asked which files there are; otherwise the names. */
let listing: unknown;
/** Files it does not name, how many it names at once, and whether it knows pages at all. */
let hidden = "none";
let most = 1000;
let paged = true;
/** What it says when it has stored a file. */
let receipt: ((name: string) => unknown) | undefined;
let server: Server;
let url = "";

beforeEach(async () => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  files.clear();
  seen.length = 0;
  status = 200;
  listing = undefined;
  hidden = "none";
  most = 1000;
  paged = true;
  receipt = undefined;
  server = createServer((request, response) => {
    seen.push({ method: request.method, token: request.headers.authorization });
    let body = "";
    request.on("data", (part: Buffer) => (body += part.toString()));
    request.on("end", () => {
      const name = request.url!.split("/").at(-1)!;
      if (request.url === "/storage/v1/object/list/lists") {
        // As Supabase Storage does it, here in no order, so the script has to look for itself.
        const { offset, limit } = JSON.parse(body) as { offset: number; limit: number };
        const all = Array.isArray(listing)
          ? (listing as { name: string }[])
          : [...files.keys()].map((one) => ({ name: one }));
        const names = all
          .filter(({ name: one }) => !one.includes(hidden))
          .slice(paged ? offset : 0)
          .slice(0, Math.min(limit, most));
        const answer = listing && !Array.isArray(listing) ? listing : names;
        response.writeHead(200).end(JSON.stringify(answer));
      } else if (request.method === "POST") {
        const taken = files.has(name) || request.headers["x-upsert"] !== "false";
        const code = taken ? 409 : status;
        if (code === 200) files.set(name, body);
        const stored = receipt ? receipt(name) : { Id: "1", Key: `lists/${name}` };
        response.writeHead(code).end(JSON.stringify(code === 200 ? stored : {}));
      } else {
        response.writeHead(files.has(name) ? 200 : 400).end(files.get(name) ?? "{}");
      }
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/storage/v1/object/lists`;
  vi.stubEnv("RECOVERY_COPY_URL", `${url}/`);
  vi.stubEnv("RECOVERY_COPY_TOKEN", TOKEN);
  vi.stubEnv("RECOVERY_COPY_KEY", KEY);
  rpc.mockImplementation(async (name) =>
    name === "recovery_copy"
      ? { data: { list: LIST, seq: 7, sha256: "c".repeat(64) }, error: null }
      : { error: null },
  );
});
afterEach(() => new Promise<void>((done) => void server.close(() => done())));

describe("the settings", () => {
  it("are all three or none, over https", () => {
    const env = { RECOVERY_COPY_URL: url, RECOVERY_COPY_TOKEN: TOKEN, RECOVERY_COPY_KEY: KEY };
    expect(readRecoveryCopyEnv(env)).toMatchObject({ url });
    for (const key of Object.keys(env)) {
      expect(readRecoveryCopyEnv({ ...env, [key]: "" }), key).toBeNull();
    }
    expect(
      readRecoveryCopyEnv({ ...env, RECOVERY_COPY_URL: "http://copies.example.org/x" }),
    ).toBeNull();
    expect(readRecoveryCopyEnv({ ...env, RECOVERY_COPY_KEY: "short" })).toBeNull();
  });
});

describe("a whole list", () => {
  // What migration 32 really wrote for a database of made-up people (tests/db/copy-chain.test.ts does the
  // same with a live one): the sum is worked out here as PostgreSQL does it.
  it("has the sum the database gave it", () => {
    const text = readFileSync("src/lib/recovery/list.fixture.json", "utf8");
    const list = JSON.parse(text) as Record<string, unknown>;
    expect(list["sum"]).toBe(listSum(list));
    expect(isWholeList(list)).toBe(true);
    expect(isWholeList({ ...list, held: [] })).toBe(false);
  });
});

describe("a sealed list", () => {
  it("opens with its key only, and only unchanged", () => {
    const sealed = sealList(LIST, KEY);
    expect(JSON.stringify(sealed)).not.toMatch(/account|1111/);
    expect(openList(sealed, KEY)).toEqual(LIST);
    expect(() => openList(sealed, "cd".repeat(32))).toThrow();
    expect(() => openList({ ...sealed, made_at: "2028-01-01T00:00:00Z" }, KEY)).toThrow();
    expect(() => openList({ ...sealed, seq: 8 }, KEY)).toThrow();
    expect(sealList(LIST, KEY).data).not.toBe(sealed.data);
  });
});

describe("sending the copy", () => {
  it("does nothing and reads nothing without the settings", async () => {
    vi.stubEnv("RECOVERY_COPY_KEY", "");
    expect(await sendListCopy()).toBe("off");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends only sealed text, and notes it when it has arrived", async () => {
    expect(await sendListCopy()).toBe("sent");
    expect(seen).toEqual([{ method: "POST", token: `Bearer ${TOKEN}` }]);
    const [[name, body]] = [...files] as [[string, string]];
    expect(name).toMatch(/^list-0001-000000000007-[0-9a-f]{12}-[0-9a-f]{12}\.json$/);
    expect(body).not.toMatch(/account|1111|2222/);
    expect(openList(JSON.parse(body) as SealedList, KEY)).toEqual(LIST);
    expect(rpc).toHaveBeenLastCalledWith("recovery_copied", {
      p_seq: 7,
      p_sha256: "c".repeat(64),
    });
  });

  it("never writes over a copy: two at once are two files, each noted with its own number", async () => {
    const later = whole({ ...LIST, seq: 8, made_at: "2027-01-05T10:21:00+00:00" });
    let given = 0;
    rpc.mockImplementation(async (name) => {
      if (name !== "recovery_copy") return { error: null };
      const list = given++ === 0 ? LIST : later;
      return { data: { list, seq: list.seq, sha256: String(list.seq).repeat(64) }, error: null };
    });
    expect(await Promise.all([sendListCopy(), sendListCopy()])).toEqual(["sent", "sent"]);
    expect([...files.keys()].map((name) => name.slice(0, 22)).sort()).toEqual([
      "list-0001-000000000007",
      "list-0001-000000000008",
    ]);
    const noted = rpc.mock.calls.filter(([name]) => name === "recovery_copied");
    expect(noted.map(([, args]) => args)).toEqual(
      expect.arrayContaining([
        { p_seq: 7, p_sha256: "7".repeat(64) },
        { p_seq: 8, p_sha256: "8".repeat(64) },
      ]),
    );
  });

  it("sends nothing of another version, or whose number does not fit", async () => {
    for (const data of [
      { list: whole({ ...LIST, version: 2 }), seq: 7, sha256: "c".repeat(64) },
      { list: LIST, seq: 8, sha256: "c".repeat(64) },
      { list: LIST, seq: 7 },
    ]) {
      rpc.mockResolvedValueOnce({ data, error: null });
      expect(await sendListCopy()).toBe("failed");
    }
    expect(seen).toEqual([]);
  });

  // Second review, finding A: such a copy was refused here before anything was sent.
  it("takes every number the database can have for itself, and nothing that is none", async () => {
    for (const id of [LIST.histories[0]!, randomUUID(), "f1ff1839-527f-cd11-f95f-b55ac33164f6"]) {
      const list = whole({ ...LIST, histories: [id] });
      rpc.mockResolvedValueOnce({ data: { list, seq: 7, sha256: "c".repeat(64) }, error: null });
      expect(await sendListCopy(), id).toBe("sent");
    }
    const list = whole({ ...LIST, histories: ["not-a-number"] });
    rpc.mockResolvedValueOnce({ data: { list, seq: 7, sha256: "c".repeat(64) }, error: null });
    expect(await sendListCopy()).toBe("failed");
  });

  it("notes a copy only when the place names that very file", async () => {
    for (const answer of [
      () => ({}),
      () => ({ Key: "lists/other.json" }),
      () => ({ Key: "" }),
      () => null,
      // Third review, R4: the name alone, or in another bucket.
      (name: string) => ({ Key: name }),
      (name: string) => ({ Key: `other/lists/${name}` }),
      (name: string) => ({ Key: `other/${name}` }),
    ]) {
      receipt = answer;
      expect(await sendListCopy()).toBe("failed");
    }
    expect(rpc.mock.calls.every(([name]) => name === "recovery_copy")).toBe(true);
  });

  it("asks for the whole way to the file, also in a folder", async () => {
    vi.stubEnv("RECOVERY_COPY_URL", `${url}/a/b`);
    for (const [answer, result] of [
      [(name: string) => ({ Key: `lists/${name}` }), "failed"],
      [(name: string) => ({ Key: `b/${name}` }), "failed"],
      [(name: string) => ({ Key: `lists/a/b/${name}` }), "sent"],
    ] as const) {
      receipt = answer;
      expect(await sendListCopy()).toBe(result);
    }
  });

  // Third review, R4: such a list was sent, and noted as arrived.
  it("sends no list that lacks something or was changed on the way", async () => {
    const parts = Object.keys(LIST).filter((name) => Array.isArray(LIST[name as "records"]));
    expect(parts).toHaveLength(18);
    const without = (name: string) =>
      Object.fromEntries(Object.entries(LIST).filter(([one]) => one !== name));
    for (const list of [
      // Also with a sum of its own that fits.
      ...Object.keys(LIST).map((name) => (name === "sum" ? without(name) : whole(without(name)))),
      whole({ ...LIST, records: [["account", "1"]] }),
      whole({ ...LIST, seq: "7" }),
      whole({ ...LIST, seq: 7.5 }),
      whole({ ...LIST, confirmed: 7 }),
      whole({ ...LIST, began: [] }),
      whole({ ...LIST, made_at: "yesterday" }),
      // Cut short on the way: every part is there, one entry is not.
      { ...LIST, records: [] },
      { ...LIST, sum: "0".repeat(64) },
    ]) {
      rpc.mockResolvedValueOnce({ data: { list, seq: 7, sha256: "c".repeat(64) }, error: null });
      expect(await sendListCopy(), JSON.stringify(list)).toBe("failed");
    }
    expect(seen).toEqual([]);
    expect(rpc.mock.calls.every(([name]) => name === "recovery_copy")).toBe(true);
  });

  it("sends nothing when nothing changed, or before migration 31", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await sendListCopy()).toBe("unchanged");
    rpc.mockResolvedValueOnce({ error: { code: "PGRST202" } });
    expect(await sendListCopy()).toBe("off");
    expect(seen).toEqual([]);
  });

  it("never notes a copy that did not arrive, so the next run sends it again", async () => {
    status = 500;
    expect(await sendListCopy()).toBe("failed");
    expect(rpc).toHaveBeenCalledTimes(1);
    vi.stubEnv("RECOVERY_COPY_URL", "http://127.0.0.1:9/none");
    expect(await sendListCopy()).toBe("failed");
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

describe("scripts/backup/open-list-copy.mjs", () => {
  const RESTORED = [...LIST.histories, "44444444-4444-4444-8444-444444444444"];
  const ALONE = ["--nothing-to-compare"];
  const open = (key: string, args = ALONE) => {
    const out = join(mkdtempSync(join(tmpdir(), "gauruh-list-")), "opened");
    const child = spawn(process.execPath, ["scripts/backup/open-list-copy.mjs", out, ...args], {
      env: { ...process.env, RECOVERY_READ_TOKEN: "placeholder-reader", RECOVERY_COPY_KEY: key },
    });
    let said = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.on("data", (part: Buffer) => (said += part.toString()));
    }
    return new Promise<{ code: number | null; said: string; out: string }>((done) =>
      child.on("close", (code) => done({ code, said, out })),
    );
  };

  /** Puts a copy into the other place, by default under the name the site would give it. */
  const put = (list: Partial<typeof LIST> = {}, name?: string) => {
    const full = whole({ ...LIST, ...list });
    const file = name ?? copyName(full.histories, full.seq);
    files.set(file, JSON.stringify(sealList(full, KEY)));
    return file;
  };
  /** The newest list from GitHub, opened: it does not depend on this place. */
  const known = (list: Partial<typeof LIST> = {}) => {
    const file = join(mkdtempSync(join(tmpdir(), "gauruh-known-")), "deletions.json");
    writeFileSync(file, JSON.stringify(whole({ ...LIST, ...list })));
    return ["--known", file];
  };
  const nothing = async (why: RegExp, args = ALONE) => {
    const { code, said, out } = await open(KEY, args);
    expect(said).toMatch(why);
    expect(code).toBe(1);
    expect(existsSync(join(out, "deletions.json"))).toBe(false);
  };

  it("takes the copy with the highest number, whatever its time, and writes it as the database would", async () => {
    put({ seq: 6, made_at: "2027-02-01T00:00:00+00:00" });
    put();
    put({ seq: 5 });
    const { code, said, out } = await open(KEY);
    expect(said).toMatch(/number 7, from 2027-01-05/);
    expect(code).toBe(0);
    const text = readFileSync(join(out, "deletions.json"), "utf8");
    expect(JSON.parse(text)).toEqual(LIST);
    expect(text).toContain('"final":false');
    expect(said).not.toMatch(/1111|2222/);
    // With a token of the owner's: the site's own cannot read.
    expect(seen.every(({ token }) => token === "Bearer placeholder-reader")).toBe(true);
  });

  it("prefers the database that went on after a restore to the one before it", async () => {
    put({ seq: 900 });
    put({ seq: 912, histories: RESTORED, began: [0, 900] });
    const { code, said } = await open(KEY);
    expect(said).toMatch(/number 912/);
    expect(code).toBe(0);
  });

  // Second review, finding B.
  it("stops when the old database went on after the restore, until somebody says which one was in use", async () => {
    put({ seq: 9, made_at: "2027-01-05T09:10:00+00:00" });
    put({ seq: 4, histories: RESTORED, began: [0, 3], made_at: "2027-01-05T09:05:00+00:00" });
    await nothing(/two databases/);
    for (const [histories, seq] of [
      [LIST.histories, 9],
      [RESTORED, 4],
    ] as const) {
      const { code, said } = await open(KEY, [
        ...ALONE,
        "--database",
        databaseMark([...histories]),
      ]);
      expect(said).toMatch(/What only the other database knew is not on this list/);
      expect(said).toMatch(new RegExp(`number ${seq},`));
      expect(code).toBe(0);
    }
    await nothing(/None of these databases/, [...ALONE, "--database", "0".repeat(12)]);
  });

  // Third review, R5: this silently chose number 7 although number 8 was there and nothing was in doubt.
  it("does not let anybody choose an older list when there is nothing to decide", async () => {
    put({ seq: 7 });
    put({ seq: 8, histories: RESTORED, began: [0, 7] });
    for (const histories of [LIST.histories, RESTORED]) {
      await nothing(/nothing to decide.* number 8\./, [
        ...ALONE,
        "--database",
        databaseMark(histories),
      ]);
    }
    // Two went on after the second: the first one is no choice either.
    const third = (id: string) => [...RESTORED, `${id.repeat(8)}-1111-4111-8111-111111111111`];
    put({ seq: 12, histories: third("a"), began: [0, 7, 9] });
    put({ seq: 14, histories: third("b"), began: [0, 7, 9] });
    await nothing(/None of these databases/, [
      ...ALONE,
      "--database",
      databaseMark(LIST.histories),
    ]);
    expect((await open(KEY, [...ALONE, "--database", databaseMark(third("a"))])).said).toMatch(
      /Chosen by hand.*number 12,/s,
    );
  });

  it("is not stopped by a copy of an earlier database that was deleted after its 30 days", async () => {
    const day = 86_400_000;
    const ago = (days: number) => new Date(Date.now() - days * day).toISOString();
    put({ seq: 20, histories: RESTORED, began: [0, 7], made_at: ago(0) });
    const old = put({ seq: 7, confirmed: 6, made_at: ago(31) });
    const { code, said } = await open(KEY);
    expect(said).toMatch(/older than 30 days.*number 20,.*older ones were not opened/s);
    expect(code).toBe(0);
    // Not that old: somebody has to know why it is gone.
    files.delete(old);
    put({ seq: 7, confirmed: 6, made_at: ago(20) });
    await nothing(/Copy number 6 had arrived and is not named.*--expired/s);
    const copy = `${databaseMark(LIST.histories)}:6`;
    await nothing(/not named/, [...ALONE, "--expired", copy.replace(":6", ":5")]);
    expect((await open(KEY, [...ALONE, "--expired", copy])).said).toMatch(/number 20,/);
    // The one in use: whatever its age and whatever is said.
    files.clear();
    put({ seq: 7, confirmed: 6, made_at: ago(31) });
    await nothing(/not named/, [...ALONE, "--expired", copy]);
  });

  it("opens no list that is not whole", async () => {
    files.set(
      copyName(LIST.histories, 7),
      JSON.stringify(sealList({ ...LIST, records: [] } as typeof LIST, KEY)),
    );
    await nothing(/Not a whole list/);
  });

  it("takes along the words of the policies that lie beside the list from GitHub", async () => {
    put({ seq: 8 });
    const args = known();
    writeFileSync(join(args[1]!, "..", "policies.json"), "[]");
    const { out } = await open(KEY, args);
    expect(readFileSync(join(out, "policies.json"), "utf8")).toBe("[]");
  });

  it("finds a second restored database however many copies of the first there are", async () => {
    for (let seq = 11; seq <= 16; seq++) put({ seq, histories: RESTORED, began: [0, 10] });
    put({
      seq: 9,
      histories: [...LIST.histories, "66666666-6666-4666-8666-666666666666"],
      began: [0, 8],
    });
    await nothing(/two databases/);
    // Also when the place names only a few at once, and that one is on the last page.
    most = 3;
    await nothing(/two databases/);
  });

  it("reads page after page, and stops when the place does not know pages", async () => {
    for (let seq = 1; seq <= 7; seq++) put({ seq });
    most = 3;
    const { code, said } = await open(KEY);
    expect(said).toMatch(/number 7,/);
    expect(code).toBe(0);
    paged = false;
    await nothing(/again and again/);
  });

  it("notices what is missing when it is compared with the list from GitHub", async () => {
    put({ seq: 1 });
    put({ seq: 2 });
    hidden = "-000000000002-";
    // Written after copy 2 had arrived: it says so.
    await nothing(/Copy number 2 had arrived and is not named/, known({ seq: 3, confirmed: 2 }));
    // A later copy that is there says it as well.
    put({ seq: 4, confirmed: 2 });
    await nothing(/Copy number 2 had arrived and is not named/);
    hidden = "none";
    expect((await open(KEY, known({ seq: 3, confirmed: 2 }))).said).toMatch(/number 4,/);
  });

  it("takes the list from GitHub when that one is the newer, and never decides that alone", async () => {
    put({ seq: 2 });
    const { code, said, out } = await open(KEY, known({ seq: 3, confirmed: 2, silent: [] }));
    expect(said).toMatch(/number 3,/);
    expect(code).toBe(0);
    expect(JSON.parse(readFileSync(join(out, "deletions.json"), "utf8"))).toMatchObject({
      seq: 3,
      silent: [],
    });
    // The database in use is another one than the one these copies come from.
    await nothing(
      /two databases/,
      known({ seq: 3, histories: ["55555555-5555-4555-8555-555555555555"] }),
    );
    await nothing(/same number/, known({ seq: 2, silent: [] }));
    await nothing(/not a whole list of deletions/, known({ version: 2 }));
    await nothing(/Not readable/, ["--known", "nowhere.json"]);
    await nothing(/Say what to compare with/, []);
    await nothing(/Say what to compare with/, [...ALONE, ...known()]);
  });

  it("stops when two databases both went on, or one number has two contents", async () => {
    put();
    put({ seq: 8, histories: ["55555555-5555-4555-8555-555555555555"] });
    await nothing(/two databases/);
    files.clear();
    put();
    put({ silent: [] });
    await nothing(/same number/);
  });

  it("accepts the same list that arrived twice", async () => {
    put();
    put();
    expect((await open(KEY)).code).toBe(0);
  });

  it("stops at every answer that is not clear, instead of taking an older copy", async () => {
    await nothing(/No copy found/);
    put({ seq: 6 });
    listing = { error: "placeholder" };
    await nothing(/cannot be read/);
    // Named, but it cannot be read: this is not "there is none".
    listing = [
      { name: copyName(LIST.histories, 9) },
      ...[...files.keys()].map((name) => ({ name })),
    ];
    await nothing(/Refused: 400/);
    listing = undefined;
    put({ seq: 7 }, copyName(LIST.histories, 9));
    await nothing(/do not fit/);
    files.clear();
    put({}, copyName(["55555555-5555-4555-8555-555555555555"], 7));
    await nothing(/do not fit/);
    files.clear();
    put({}, "list-07.json");
    await nothing(/other names/);
    files.clear();
    files.set(copyName(LIST.histories, 7), "{}");
    await nothing(/Not a sealed list/);
  });

  it("says that another key does not open it", async () => {
    put();
    const { code, said } = await open("cd".repeat(32));
    expect(code).toBe(1);
    expect(said).toMatch(/cannot be opened/);
  });
});
