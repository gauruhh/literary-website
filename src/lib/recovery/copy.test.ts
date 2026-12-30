import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readRecoveryCopyEnv } from "@/lib/env";
import { copyName, openList, sealList, type SealedList } from "./seal";

/* The copy outside the database, with a stand-in for the other place. Numbers and codes only. */
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (work: () => Promise<void>) => void work() }));
const rpc =
  vi.fn<(name: string, args?: object) => Promise<{ data?: unknown; error: object | null }>>();
vi.mock("@/lib/supabase/site", () => ({ createSupabaseSiteClient: () => ({ rpc }) }));
const { sendListCopy } = await import("./copy");

const KEY = "ab".repeat(32);
const TOKEN = "placeholder-token-placeholder";
const LIST = {
  format: "gauruh-deletions",
  version: 3,
  histories: ["33333333-3333-4333-8333-333333333333"],
  seq: 7,
  made_at: "2027-01-05T10:20:30.123456+00:00",
  final: false,
  records: [["account", "11111111-1111-4111-8111-111111111111", "2027-01-05T10:20:00+00:00"]],
  silent: ["22222222-2222-4222-8222-222222222222"],
};
const files = new Map<string, string>();
const seen: { method?: string | undefined; token?: string | undefined }[] = [];
let status = 200;
/** What the place answers when it is asked which files there are; otherwise the names. */
let listing: unknown;
let server: Server;
let url = "";

beforeEach(async () => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  files.clear();
  seen.length = 0;
  status = 200;
  listing = undefined;
  server = createServer((request, response) => {
    seen.push({ method: request.method, token: request.headers.authorization });
    let body = "";
    request.on("data", (part: Buffer) => (body += part.toString()));
    request.on("end", () => {
      const name = request.url!.split("/").at(-1)!;
      if (request.url === "/storage/v1/object/list/lists") {
        // As Supabase Storage does it, here in no order, so the script has to look for itself.
        const names = [...files.keys()].map((one) => ({ name: one }));
        response.writeHead(200).end(JSON.stringify(listing ?? names));
      } else if (request.method === "POST") {
        const taken = files.has(name) || request.headers["x-upsert"] !== "false";
        const code = taken ? 409 : status;
        if (code === 200) files.set(name, body);
        response.writeHead(code).end("{}");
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
    expect(name).toMatch(/^list-0001-000000000007-[0-9a-f]{12}\.json$/);
    expect(body).not.toMatch(/account|1111|2222/);
    expect(openList(JSON.parse(body) as SealedList, KEY)).toEqual(LIST);
    expect(rpc).toHaveBeenLastCalledWith("recovery_copied", {
      p_seq: 7,
      p_sha256: "c".repeat(64),
    });
  });

  it("never writes over a copy: two at once are two files, each noted with its own number", async () => {
    const later = { ...LIST, seq: 8, made_at: "2027-01-05T10:21:00+00:00" };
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
      { list: { ...LIST, version: 2 }, seq: 7, sha256: "c".repeat(64) },
      { list: LIST, seq: 8, sha256: "c".repeat(64) },
      { list: LIST, seq: 7 },
    ]) {
      rpc.mockResolvedValueOnce({ data, error: null });
      expect(await sendListCopy()).toBe("failed");
    }
    expect(seen).toEqual([]);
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
  const open = (key: string) => {
    const out = join(mkdtempSync(join(tmpdir(), "gauruh-list-")), "opened");
    const child = spawn(process.execPath, ["scripts/backup/open-list-copy.mjs", out], {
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
    const full = { ...LIST, ...list };
    const file = name ?? copyName(full.histories.length, full.seq);
    files.set(file, JSON.stringify(sealList(full, KEY)));
    return file;
  };
  const nothing = async (why: RegExp) => {
    const { code, said, out } = await open(KEY);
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
    put({ seq: 12, histories: [...LIST.histories, "44444444-4444-4444-8444-444444444444"] });
    const { code, said } = await open(KEY);
    expect(said).toMatch(/number 12/);
    expect(code).toBe(0);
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
    listing = [{ name: copyName(1, 9) }, ...[...files.keys()].map((name) => ({ name }))];
    await nothing(/Refused: 400/);
    listing = Array.from({ length: 20 }, (_, n) => ({ name: copyName(1, n + 1) }));
    await nothing(/newest files first/);
    listing = undefined;
    put({ seq: 7 }, copyName(1, 9));
    await nothing(/do not fit/);
    files.clear();
    put({}, "list-07.json");
    await nothing(/other names/);
    files.clear();
    files.set(copyName(1, 7), "{}");
    await nothing(/Not a sealed list/);
  });

  it("says that another key does not open it", async () => {
    put();
    const { code, said } = await open("cd".repeat(32));
    expect(code).toBe(1);
    expect(said).toMatch(/cannot be opened/);
  });
});
