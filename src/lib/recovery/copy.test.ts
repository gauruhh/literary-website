import { mkdtempSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readRecoveryCopyEnv } from "@/lib/env";
import { openList, sealList, type SealedList } from "./seal";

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
  version: 2,
  made_at: "2027-01-05T10:20:30.123456+00:00",
  final: false,
  records: [["account", "11111111-1111-4111-8111-111111111111", "2027-01-05T10:20:00+00:00"]],
  silent: ["22222222-2222-4222-8222-222222222222"],
};
const files = new Map<string, string>();
const seen: { method?: string | undefined; token?: string | undefined }[] = [];
let status = 200;
let server: Server;
let url = "";

beforeEach(async () => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  files.clear();
  seen.length = 0;
  status = 200;
  server = createServer((request, response) => {
    seen.push({ method: request.method, token: request.headers.authorization });
    let body = "";
    request.on("data", (part: Buffer) => (body += part.toString()));
    request.on("end", () => {
      const name = request.url!.split("/").at(-1)!;
      if (request.method === "POST") {
        if (status === 200) files.set(name, body);
        response.writeHead(status).end("{}");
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
      ? { data: { list: LIST, sha256: "c".repeat(64) }, error: null }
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
    expect(name).toMatch(/^list-[012]\d\.json$/);
    expect(body).not.toMatch(/account|1111|2222/);
    expect(openList(JSON.parse(body) as SealedList, KEY)).toEqual(LIST);
    expect(rpc).toHaveBeenLastCalledWith("recovery_copied", { p_sha256: "c".repeat(64) });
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
      env: { ...process.env, RECOVERY_COPY_KEY: key },
    });
    let said = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.on("data", (part: Buffer) => (said += part.toString()));
    }
    return new Promise<{ code: number | null; said: string; out: string }>((done) =>
      child.on("close", (code) => done({ code, said, out })),
    );
  };

  it("takes the newest copy and writes it as the database would", async () => {
    files.set(
      "list-03.json",
      JSON.stringify(sealList({ ...LIST, made_at: "2026-12-20T00:00:00+00:00" }, KEY)),
    );
    files.set("list-07.json", JSON.stringify(sealList(LIST, KEY)));
    const { code, said, out } = await open(KEY);
    expect(said).toMatch(/2027-01-05/);
    expect(code).toBe(0);
    const text = readFileSync(join(out, "deletions.json"), "utf8");
    expect(JSON.parse(text)).toEqual(LIST);
    expect(text).toContain('"final": false');
    expect(said).not.toMatch(/1111|2222/);
  });

  it("says that another key does not open it", async () => {
    files.set("list-07.json", JSON.stringify(sealList(LIST, KEY)));
    const { code, said } = await open("cd".repeat(32));
    expect(code).toBe(1);
    expect(said).toMatch(/cannot be opened/);
  });
});
