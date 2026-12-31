import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readRecoveryCopyEnv } from "@/lib/env";
import { BUCKET, Place, READ, WRITE, type StoredFile } from "../../../tests/support/b2";
import {
  copyName,
  databaseMark,
  isWholeList,
  listSum,
  isWholeNote,
  noteName,
  open as unseal,
  sealList,
  sealNote,
  type Note,
  type Sealed,
} from "./seal";

/* The copy outside the database, with a stand-in for the other place. Numbers and codes only. */
vi.mock("server-only", () => ({}));
const after = vi.fn((work: () => Promise<unknown>) => void work());
vi.mock("next/server", () => ({ after }));
const rpc =
  vi.fn<(name: string, args?: object) => Promise<{ data?: unknown; error: object | null }>>();
vi.mock("@/lib/supabase/site", () => ({ createSupabaseSiteClient: () => ({ rpc }) }));
const { sendListCopy } = await import("./copy");
const { recordDeletion, sendNote } = await import("./notes");

const KEY = "ab".repeat(32);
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
/** What the database answers after a comment was deleted: number 5 is the only one still open. */
const NOTE: Note = {
  format: "gauruh-note",
  version: 1,
  histories: LIST.histories,
  made_at: "2027-01-05T10:20:45.5+00:00",
  seq: 5,
  records: [[5, "comment", "55555555-5555-4555-8555-555555555555", "2027-01-05T10:20:45+00:00"]],
};
let place: Place;
/** Only what was asked for, in order. */
const asked = () => place.seen.map(({ what }) => what);

beforeEach(async () => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  place = new Place();
  vi.stubEnv("RECOVERY_COPY_URL", `${await place.listen()}/`);
  vi.stubEnv("RECOVERY_COPY_TOKEN_ID", WRITE.id);
  vi.stubEnv("RECOVERY_COPY_TOKEN", WRITE.key);
  vi.stubEnv("RECOVERY_COPY_KEY", KEY);
  rpc.mockImplementation(async (name) =>
    name === "recovery_copy"
      ? { data: { list: LIST, seq: 7, sha256: "c".repeat(64) }, error: null }
      : name === "recovery_note"
        ? { data: { note: NOTE, more: false }, error: null }
        : { error: null },
  );
});
afterEach(() => place.close());

describe("the settings", () => {
  it("are all four or none, over https", () => {
    const env = {
      RECOVERY_COPY_URL: "https://api.backblazeb2.com/",
      RECOVERY_COPY_TOKEN_ID: WRITE.id,
      RECOVERY_COPY_TOKEN: WRITE.key,
      RECOVERY_COPY_KEY: KEY,
    };
    expect(readRecoveryCopyEnv(env)).toMatchObject({ url: "https://api.backblazeb2.com" });
    for (const [name, value] of [
      ...Object.keys(env).map((one) => [one, ""] as const),
      ["RECOVERY_COPY_URL", "http://copies.example.org/x"],
      ["RECOVERY_COPY_KEY", "short"],
      ["RECOVERY_COPY_TOKEN_ID", "with:colon:in:it"],
    ] as const) {
      expect(readRecoveryCopyEnv({ ...env, [name]: value }), name).toBeNull();
    }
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

  // Fourth independent review, finding 2. Each with its sum worked out again: a list that was written wrongly,
  // not one that was changed on the way.
  const fixture = JSON.parse(readFileSync("src/lib/recovery/list.fixture.json", "utf8")) as Record<
    string,
    unknown[][]
  >;
  const ID = "88888888-8888-4888-8888-888888888888";
  const AT = "2027-01-05T10:20:30.5+00:00";
  const with_ = (part: string, ...entries: unknown[]) =>
    whole({ ...fixture, [part]: [...fixture[part]!, ...entries] });

  it("may hold everything it can say about a thing, once", () => {
    for (const [part, entry] of Object.entries({
      records: ["request", ID, AT],
      barred: ["a".repeat(64), AT],
      silent: ID,
      terms: [ID, "2.0", AT],
      policies: ["privacy", "2.0", AT, AT, "minor", "b".repeat(64)],
      waiting: ["request", ID],
      held: ["case", ID, null],
      requests: [ID, "closed", AT, AT],
      cases: ID,
      decisions: [ID, ID, 3, "spam", AT, AT, null, null, null],
      hidden: [ID, "hidden"],
      keys: [ID, 2, false],
      grants: [ID, ID, 1],
      works: [ID, "draft", true, "protected", 0],
      chapters: [ID, "published", false],
      collections: [ID, "draft"],
    })) {
      expect(isWholeList(with_(part, entry)), part).toBe(true);
      expect(isWholeList(with_(part, entry, entry)), `${part} twice`).toBe(false);
      if (typeof entry === "string") continue;
      // Every field has a rule: a wrong kind of value, one too many, one too few.
      for (const [at] of entry.entries())
        expect(
          isWholeList(with_(part, (entry as unknown[]).with(at, ["?"]))),
          `${part} ${at}`,
        ).toBe(false);
      expect(isWholeList(with_(part, [...entry, 1]))).toBe(false);
      expect(isWholeList(with_(part, entry.slice(0, -1)))).toBe(false);
    }
  });

  it("does not say two things about one request, nor a day that does not exist", async () => {
    const [request, status, resolved] = fixture["requests"]![0]!;
    expect(status).toBe("resolved");
    const time = (value: unknown) =>
      whole({ ...fixture, requests: [[request, "resolved", value, null]] });
    expect(isWholeList(time(resolved))).toBe(true);
    const wrong = [
      with_("requests", [request, "review", null, null]),
      with_("requests", [request, "closed", resolved, resolved]),
      ...["invalid", "now", "infinity", "2026-02-30T10:00:00+00:00", "2026-12-30", null].map(time),
      with_("requests", [ID, "review", AT, null]),
      with_("requests", [ID, "resolved", AT, AT]),
      with_("requests", [ID, "lost", null, null]),
    ];
    for (const list of wrong) {
      expect(isWholeList(list), JSON.stringify(list.requests)).toBe(false);
      // Neither sent nor noted as arrived.
      vi.clearAllMocks();
      const { seq } = list as unknown as { seq: number };
      rpc.mockResolvedValueOnce({ data: { list, seq, sha256: "c".repeat(64) }, error: null });
      expect(await sendListCopy()).toBe("failed");
      expect(rpc.mock.calls.map(([name]) => name)).toEqual(["recovery_copy"]);
    }
    expect(place.seen).toEqual([]);
  });
});

describe("a sealed list", () => {
  it("opens with its key only, and only unchanged", () => {
    const sealed = sealList(LIST, KEY);
    expect(JSON.stringify(sealed)).not.toMatch(/account|1111/);
    expect(unseal(sealed, KEY)).toEqual(LIST);
    expect(() => unseal(sealed, "cd".repeat(32))).toThrow();
    expect(() => unseal({ ...sealed, made_at: "2028-01-01T00:00:00Z" }, KEY)).toThrow();
    expect(() => unseal({ ...sealed, seq: 8 }, KEY)).toThrow();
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
    expect(asked()).toEqual(["b2_authorize_account", "b2_get_upload_url", "b2_upload_file"]);
    const [{ fileName: name, body }] = place.files as [StoredFile];
    expect(name).toMatch(/^list-0001-000000000007-[0-9a-f]{12}-[0-9a-f]{12}\.json$/);
    expect(body).not.toMatch(/account|1111|2222/);
    expect(unseal(JSON.parse(body) as Sealed, KEY)).toEqual(LIST);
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
    expect(
      place
        .names()
        .map((name) => name.slice(0, 22))
        .sort(),
    ).toEqual(["list-0001-000000000007", "list-0001-000000000008"]);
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
    expect(place.seen).toEqual([]);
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

  it("notes a copy only when the place names that very file, its bucket and its sum", async () => {
    const right = ({ fileName, contentSha1 }: StoredFile) => ({
      action: "upload",
      bucketId: BUCKET,
      fileName,
      contentSha1,
    });
    for (const wrong of [
      { action: "hide" },
      { bucketId: "other" },
      { bucketId: undefined },
      { fileName: "other.json" },
      { fileName: "" },
      { contentSha1: "0".repeat(40) },
      { contentSha1: undefined },
    ]) {
      place.receipt = (file) => ({ ...right(file), ...wrong });
      expect(await sendListCopy(), JSON.stringify(wrong)).toBe("failed");
    }
    place.receipt = () => null;
    expect(await sendListCopy()).toBe("failed");
    expect(rpc.mock.calls.every(([name]) => name === "recovery_copy")).toBe(true);
    place.receipt = right;
    expect(await sendListCopy()).toBe("sent");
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
    expect(place.seen).toEqual([]);
    expect(rpc.mock.calls.every(([name]) => name === "recovery_copy")).toBe(true);
  });

  it("sends nothing when nothing changed, or before migration 31", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await sendListCopy()).toBe("unchanged");
    rpc.mockResolvedValueOnce({ error: { code: "PGRST202" } });
    expect(await sendListCopy()).toBe("off");
    expect(place.seen).toEqual([]);
  });

  it("never notes a copy that did not arrive, so the next run sends it again", async () => {
    place.refuse = Array.from({ length: 2 }, () => ({ what: "b2_upload_file", status: 503 }));
    expect(await sendListCopy()).toBe("failed");
    expect(rpc).toHaveBeenCalledTimes(1);
    vi.stubEnv("RECOVERY_COPY_URL", "http://127.0.0.1:9");
    expect(await sendListCopy()).toBe("failed");
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

describe("the place", () => {
  it("is asked for an address once, and again when it refuses one", async () => {
    expect(await sendListCopy()).toBe("sent");
    expect(await sendListCopy()).toBe("sent");
    expect(asked()).toEqual([
      "b2_authorize_account",
      "b2_get_upload_url",
      "b2_upload_file",
      "b2_upload_file",
    ]);
    // Its own rule: any refusal means a new address. An expired sign-in shows in the same way.
    for (const status of [401, 408, 503]) {
      place.seen = [];
      place.refuse = [{ what: "b2_upload_file", status }];
      expect(await sendListCopy(), String(status)).toBe("sent");
      expect(asked()).toEqual([
        "b2_upload_file",
        "b2_authorize_account",
        "b2_get_upload_url",
        "b2_upload_file",
      ]);
    }
  });

  it("gets two at the same moment over two addresses", async () => {
    place.slow = 30;
    await Promise.all([sendListCopy(), sendListCopy()]);
    expect(place.files).toHaveLength(2);
    expect(asked().filter((what) => what === "b2_get_upload_url")).toHaveLength(2);
  });

  it("is not used with a key that can do more than add files", async () => {
    for (const more of ["readFiles", "listFiles", "deleteFiles", "bypassGovernance", "writeKeys"]) {
      place.rights[WRITE.id] = ["writeFiles", more];
      expect(await sendListCopy(), more).toBe("failed");
    }
    place.rights[WRITE.id] = ["listBuckets", "readBuckets"];
    expect(await sendListCopy()).toBe("failed");
    expect(place.files).toEqual([]);
    place.rights[WRITE.id] = ["listBuckets", "writeFiles"];
    expect(await sendListCopy()).toBe("sent");
  });

  it("has to be one bucket in the European region", async () => {
    place.region = "us-west-004";
    expect(await sendListCopy()).toBe("failed");
    place.region = "eu-central-003";
    for (const buckets of [[], [...place.buckets, { id: "other", name: "other" }]]) {
      const [one] = place.buckets;
      place.buckets = buckets;
      expect(await sendListCopy()).toBe("failed");
      place.buckets = [one!];
    }
    expect(place.files).toEqual([]);
  });

  it("gives the server's key nothing to read, list or delete", async () => {
    await sendListCopy();
    const token = place.seen.find(({ what }) => what === "b2_get_upload_url")!.authorization;
    for (const what of [
      `b2_list_file_versions?bucketId=${BUCKET}&maxFileCount=10`,
      `b2_download_file_by_id?fileId=${place.files[0]!.fileId}`,
      `b2_delete_file_version?fileId=${place.files[0]!.fileId}`,
    ]) {
      const answer = await fetch(`${place.url}/b2api/v4/${what}`, {
        headers: { authorization: token },
      });
      expect(answer.ok, what).toBe(false);
    }
  });
});

describe("a note about a deletion (RECOVER-03)", () => {
  it("is outside, sealed, before the reader is told that it is recorded", async () => {
    expect(await recordDeletion()).toBe("recorded");
    const [{ fileName, body }] = place.files as [StoredFile];
    expect(fileName).toMatch(/^note-0001-000000000005-[0-9a-f]{12}-[0-9a-f]{12}\.json$/);
    expect(body).not.toMatch(/comment|5555/);
    expect(body.length).toBeLessThan(1000);
    expect(unseal(JSON.parse(body) as Sealed, KEY)).toEqual(NOTE);
    expect(rpc).toHaveBeenLastCalledWith("recovery_noted", { p_numbers: [5] });
  });

  it("is not needed when everything has arrived already", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await recordDeletion()).toBe("recorded");
    expect(place.seen).toEqual([]);
  });

  it("is late when the place does not answer, refuses, or stores something else", async () => {
    vi.stubEnv("RECOVERY_COPY_URL", "http://127.0.0.1:9");
    expect(await recordDeletion()).toBe("late");
    vi.stubEnv("RECOVERY_COPY_URL", place.url);
    place.refuse = Array.from({ length: 2 }, () => ({ what: "b2_upload_file", status: 403 }));
    expect(await recordDeletion()).toBe("late");
    place.receipt = () => ({});
    expect(await recordDeletion()).toBe("late");
    expect(rpc.mock.calls.every(([name]) => name === "recovery_note")).toBe(true);
  });

  it("is late when the database does not say what it needs, or there are more", async () => {
    for (const answer of [
      { error: { code: "57014" } },
      { data: { note: { ...NOTE, seq: 6 }, more: false }, error: null },
      { data: { note: { ...NOTE, records: [] }, more: false }, error: null },
      { data: { note: NOTE }, error: null },
    ]) {
      rpc.mockResolvedValueOnce(answer);
      expect(await recordDeletion()).toBe("late");
    }
    rpc.mockRejectedValueOnce(new Error("placeholder"));
    expect(await recordDeletion()).toBe("late");
    expect(place.files).toEqual([]);
    rpc.mockResolvedValueOnce({ data: { note: NOTE, more: true }, error: null });
    expect(await recordDeletion()).toBe("late");
    expect(place.files).toHaveLength(1);
  });

  it("lets nobody wait longer than two seconds, and still finishes", async () => {
    place.slow = 1_000;
    const began = Date.now();
    expect(await recordDeletion()).toBe("late");
    expect(Date.now() - began).toBeLessThan(2_600);
    expect(after).toHaveBeenCalledTimes(1);
    await after.mock.calls[0]![0]();
    expect(place.files).toHaveLength(1);
    expect(rpc).toHaveBeenLastCalledWith("recovery_noted", { p_numbers: [5] });
  });

  it("says nothing about it where no place is set up, or before migration 33", async () => {
    rpc.mockResolvedValueOnce({ error: { code: "PGRST202" } });
    expect(await recordDeletion()).toBe("off");
    vi.stubEnv("RECOVERY_COPY_TOKEN_ID", "");
    expect(await recordDeletion()).toBe("off");
    expect(await sendNote()).toBe("off");
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("has to be whole", () => {
    expect(isWholeNote(NOTE)).toBe(true);
    const [one] = NOTE.records as [Note["records"][number]];
    for (const wrong of [
      { format: "gauruh-deletions" },
      { version: 2 },
      { histories: [] },
      { made_at: "yesterday" },
      { records: [[5, "work", one[2], one[3]]] },
      { records: [[5, "comment", "1", one[3]]] },
      { records: [[0, ...one.slice(1)]], seq: 0 },
      { records: [one, one] },
      { records: [[6, ...one.slice(1)], one] },
      { seq: 4 },
    ]) {
      expect(isWholeNote({ ...NOTE, ...wrong }), JSON.stringify(wrong)).toBe(false);
    }
  });
});

// Each test starts the script several times as a process of its own: on a busy computer more than 5 seconds.
describe("scripts/backup/open-list-copy.mjs", { timeout: 60_000 }, () => {
  const RESTORED = [...LIST.histories, "44444444-4444-4444-8444-444444444444"];
  const ALONE = ["--nothing-to-compare"];
  const open = (key: string, args = ALONE) => {
    const out = join(mkdtempSync(join(tmpdir(), "gauruh-list-")), "opened");
    const child = spawn(process.execPath, ["scripts/backup/open-list-copy.mjs", out, ...args], {
      env: {
        ...process.env,
        RECOVERY_READ_TOKEN_ID: READ.id,
        RECOVERY_READ_TOKEN: READ.key,
        RECOVERY_COPY_KEY: key,
      },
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
    place.put(file, JSON.stringify(sealList(full, KEY)));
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
    expect(said).toMatch(/No note says more/);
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
    place.files = place.files.filter(({ fileName }) => fileName !== old);
    put({ seq: 7, confirmed: 6, made_at: ago(20) });
    await nothing(/Copy number 6 had arrived and is not named.*--expired/s);
    const copy = `${databaseMark(LIST.histories)}:6`;
    await nothing(/not named/, [...ALONE, "--expired", copy.replace(":6", ":5")]);
    expect((await open(KEY, [...ALONE, "--expired", copy])).said).toMatch(/number 20,/);
    // The one in use: whatever its age and whatever is said.
    place.files = [];
    put({ seq: 7, confirmed: 6, made_at: ago(31) });
    await nothing(/not named/, [...ALONE, "--expired", copy]);
  });

  it("opens no list that is not whole", async () => {
    place.put(
      copyName(LIST.histories, 7),
      JSON.stringify(sealList({ ...LIST, records: [] } as typeof LIST, KEY)),
    );
    await nothing(/Not a whole list/);
  });

  // Fourth review, finding 2: neither from the place nor to compare with.
  it("opens no list that says two things about one request", async () => {
    const [request] = LIST.requests;
    const twice = { requests: [request!, [request![0]!, "waiting", null, null]] };
    const compare = known(twice);
    const file = put(twice);
    await nothing(/Not a whole list/);
    place.files = place.files.filter(({ fileName }) => fileName !== file);
    put();
    await nothing(/not a whole list/, compare);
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
    place.most = 3;
    await nothing(/two databases/);
  });

  it("reads page after page, and stops when the place does not know pages", async () => {
    for (let seq = 1; seq <= 7; seq++) put({ seq });
    place.most = 3;
    const { code, said } = await open(KEY);
    expect(said).toMatch(/number 7,/);
    expect(code).toBe(0);
    place.paged = false;
    await nothing(/again and again/);
  });

  it("notices what is missing when it is compared with the list from GitHub", async () => {
    put({ seq: 1 });
    put({ seq: 2 });
    place.hidden = "-000000000002-";
    // Written after copy 2 had arrived: it says so.
    await nothing(/Copy number 2 had arrived and is not named/, known({ seq: 3, confirmed: 2 }));
    // A later copy that is there says it as well.
    put({ seq: 4, confirmed: 2 });
    await nothing(/Copy number 2 had arrived and is not named/);
    place.hidden = "none";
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
    place.files = [];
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
    place.listing = { error: "placeholder" };
    await nothing(/cannot be read/);
    // Named, but it cannot be read: this is not "there is none".
    const gone = { ...place.files[0]!, fileName: copyName(LIST.histories, 9), fileId: "gone" };
    place.listing = { files: [gone, ...place.files], nextFileName: null, nextFileId: null };
    await nothing(/Refused: 404/);
    // Another content than the place says itself.
    place.listing = {
      files: [{ ...place.files[0]!, contentSha1: "0".repeat(40) }],
      nextFileName: null,
      nextFileId: null,
    };
    await nothing(/Not what was stored/);
    place.listing = undefined;
    put({ seq: 7 }, copyName(LIST.histories, 9));
    await nothing(/do not fit/);
    place.files = [];
    put({}, copyName(["55555555-5555-4555-8555-555555555555"], 7));
    await nothing(/do not fit/);
    place.files = [];
    put({}, "list-07.json");
    await nothing(/other names/);
    place.files = [];
    place.put(copyName(LIST.histories, 7), "{}");
    await nothing(/Not a sealed list/);
  });

  /** A note of that database about the deletions with these numbers. */
  const note = (numbers: number[], histories = LIST.histories, made_at = NOTE.made_at) => {
    const full: Note = {
      ...NOTE,
      histories,
      made_at,
      seq: numbers.at(-1)!,
      records: numbers.map((n) => [
        n,
        "comment",
        `55555555-5555-4555-8555-${String(n).padStart(12, "0")}`,
        made_at,
      ]),
    };
    place.put(noteName(histories, full.seq), JSON.stringify(sealNote(full, KEY)));
  };
  const added = async (args = ALONE) => {
    const { code, said, out } = await open(KEY, args);
    expect(code, said).toBe(0);
    const list = JSON.parse(readFileSync(join(out, "deletions.json"), "utf8")) as typeof LIST;
    expect(isWholeList(list)).toBe(true);
    return {
      said,
      numbers: list.records
        .filter(([kind]) => kind === "comment")
        .map(([, id]) => Number(id!.slice(-12)))
        .sort((a, b) => a - b),
    };
  };

  it("adds what was deleted after the newest list, each once, in whatever order it arrived", async () => {
    put({ numbered: 2 } as Partial<typeof LIST>);
    // Known to the list already: not even opened.
    place.put(noteName(LIST.histories, 2), "{}");
    note([4, 5]);
    note([3, 4]);
    note([3, 4]);
    note([6]);
    const { said, numbers } = await added();
    expect(numbers).toEqual([3, 4, 5, 6]);
    expect(said).toMatch(/Added from notes: 4 deletion/);
    expect(said).not.toMatch(/5555/);
  });

  it("reads what the 30-day rule has hidden already", async () => {
    put({ numbered: 0 } as Partial<typeof LIST>);
    note([1]);
    for (const name of place.names()) place.hide(name);
    expect((await added()).numbers).toEqual([1]);
  });

  it("stops when a note between two others is missing, until somebody accepts it", async () => {
    put({ numbered: 1 } as Partial<typeof LIST>);
    note([2]);
    note([5]);
    const database = databaseMark(LIST.histories);
    await nothing(new RegExp(`2 deletion.*--missing-notes ${database}:2`));
    await nothing(/can come back/, [...ALONE, "--missing-notes", `${database}:1`]);
    const { said, numbers } = await added([...ALONE, "--missing-notes", `${database}:2`]);
    expect(numbers).toEqual([2, 5]);
    expect(said).toMatch(/Accepted: 2/);
  });

  it("takes the notes of the databases before it, and of one that was lost before its first list", async () => {
    // Restored at list 7. The first database had noted number 9, which its lists no longer say.
    put({ seq: 8, histories: RESTORED, began: [0, 7], numbered: 3 } as Partial<typeof LIST>);
    note([9]);
    note([4], RESTORED);
    const third = [...RESTORED, "66666666-6666-4666-8666-666666666666"];
    note([1], third);
    const { said, numbers } = await added();
    expect(numbers).toEqual([1, 4, 9]);
    expect(said).toMatch(/lost right after it had opened/);
  });

  it("stops at notes of a database that went on beside it", async () => {
    put({ seq: 8, histories: RESTORED, began: [0, 7] });
    const other = [...LIST.histories, "66666666-6666-4666-8666-666666666666"];
    note([1], other);
    await nothing(/another database.*went on/);
    // With lists of both, somebody has to decide anyway, and then the notes go with the lists.
    put({ seq: 9, histories: other, began: [0, 7], numbered: 0 } as Partial<typeof LIST>);
    await nothing(/two databases/);
    const chosen = async (histories: string[]) =>
      (await added([...ALONE, "--database", databaseMark(histories)])).numbers;
    expect(await chosen(RESTORED)).toEqual([]);
    expect(await chosen(other)).toEqual([1]);
  });

  it("opens no note that was changed, is of another key, or is half", async () => {
    put({ numbered: 0 } as Partial<typeof LIST>);
    const half = { ...NOTE, records: [] };
    for (const [body, why] of [
      [JSON.stringify(sealNote(NOTE, "cd".repeat(32))), /another key/],
      [JSON.stringify({ ...sealNote(NOTE, KEY), made_at: LIST.made_at }), /another key/],
      [JSON.stringify(sealNote(half, KEY)), /Not a whole note/],
      [JSON.stringify(sealList(LIST, KEY)), /Not a sealed note/],
      ["{}", /Not a sealed note/],
    ] as const) {
      const file = place.put(noteName(NOTE.histories, 5), body);
      await nothing(why);
      place.files = place.files.filter((one) => one !== file);
    }
    place.put(noteName(NOTE.histories, 6), JSON.stringify(sealNote(NOTE, KEY)));
    await nothing(/do not fit/);
  });

  it("reads notes also when the only list is the one from GitHub", async () => {
    note([1]);
    await nothing(/No copy found/);
    const args = known({ numbered: 0 } as Partial<typeof LIST>);
    expect((await added(args)).numbers).toEqual([1]);
  });

  it("says that another key does not open it", async () => {
    put();
    const { code, said } = await open("cd".repeat(32));
    expect(code).toBe(1);
    expect(said).toMatch(/cannot be opened/);
  });
});
