import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isRecoveryExpected, readRecoveryCopyEnv } from "@/lib/env";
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
  requests: [["77777777-7777-4777-8777-777777777777", "review", null, null, false]],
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
  began: [0],
  lists: 7,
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
  vi.stubEnv("RECOVERY_COPY_BUCKET", BUCKET);
  vi.stubEnv("RECOVERY_COPY_TOKEN_ID", WRITE.id);
  vi.stubEnv("RECOVERY_COPY_TOKEN", WRITE.key);
  vi.stubEnv("RECOVERY_COPY_KEY", KEY);
  rpc.mockImplementation(async (name) =>
    name === "recovery_copy"
      ? { data: { list: LIST, seq: 7, sha256: "c".repeat(64) }, error: null }
      : name === "recovery_note"
        ? { data: { note: NOTE, more: false }, error: null }
        : { data: name === "recovery_copied" ? true : null, error: null },
  );
});
afterEach(() => place.close());

describe("the settings", () => {
  it("are all five or none, and only the provider's own address", () => {
    const env = {
      RECOVERY_COPY_URL: "https://api.backblazeb2.com/",
      RECOVERY_COPY_BUCKET: BUCKET,
      RECOVERY_COPY_TOKEN_ID: WRITE.id,
      RECOVERY_COPY_TOKEN: WRITE.key,
      RECOVERY_COPY_KEY: KEY,
    };
    expect(readRecoveryCopyEnv(env)).toMatchObject({ url: "https://api.backblazeb2.com" });
    for (const [name, value] of [
      ...Object.keys(env).map((one) => [one, ""] as const),
      ["RECOVERY_COPY_URL", "http://copies.example.org/x"],
      ["RECOVERY_COPY_URL", "https://copies.example.org"],
      ["RECOVERY_COPY_URL", "https://api.backblazeb2.com.example.org"],
      ["RECOVERY_COPY_BUCKET", "gauruh"],
      ["RECOVERY_COPY_KEY", "short"],
      ["RECOVERY_COPY_TOKEN_ID", "with:colon:in:it"],
    ] as const) {
      expect(readRecoveryCopyEnv({ ...env, [name]: value }), name).toBeNull();
      // Half a set is a fault, not "nothing set up".
      expect(isRecoveryExpected({ ...env, [name]: value }), name).toBe(true);
    }
    const required = { RECOVERY_COPY_REQUIRED: "yes" };
    expect(readRecoveryCopyEnv({ ...env, ...required })).not.toBeNull();
    // The stand-in of the tests is never the real place.
    const here = { ...env, RECOVERY_COPY_URL: "http://127.0.0.1:55997" };
    expect(readRecoveryCopyEnv(here)).not.toBeNull();
    expect(readRecoveryCopyEnv({ ...here, ...required })).toBeNull();
    expect(isRecoveryExpected(required)).toBe(true);
    expect(isRecoveryExpected({})).toBe(false);
    const empty = Object.fromEntries(Object.keys(env).map((one) => [one, ""]));
    expect(isRecoveryExpected({ ...empty, RECOVERY_COPY_REQUIRED: "" })).toBe(false);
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
      requests: [ID, "closed", AT, AT, false],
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
      whole({ ...fixture, requests: [[request, "resolved", value, null, false]] });
    expect(isWholeList(time(resolved))).toBe(true);
    const wrong = [
      with_("requests", [request, "review", null, null, false]),
      with_("requests", [request, "closed", resolved, resolved, false]),
      ...["invalid", "now", "infinity", "2026-02-30T10:00:00+00:00", "2026-12-30", null].map(time),
      with_("requests", [ID, "review", AT, null, false]),
      with_("requests", [ID, "resolved", AT, AT, false]),
      with_("requests", [ID, "lost", null, null, false]),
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
    for (const name of ["URL", "BUCKET", "TOKEN_ID", "TOKEN", "KEY"])
      vi.stubEnv(`RECOVERY_COPY_${name}`, "");
    expect(await sendListCopy()).toBe("off");
    // One is missing, or all of them where the place is in use: a fault.
    vi.stubEnv("RECOVERY_COPY_REQUIRED", "yes");
    expect(await sendListCopy()).toBe("failed");
    vi.stubEnv("RECOVERY_COPY_REQUIRED", "");
    vi.stubEnv("RECOVERY_COPY_KEY", KEY);
    expect(await sendListCopy()).toBe("failed");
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
      p_database: LIST.histories[0],
      p_seq: 7,
      p_sha256: "c".repeat(64),
    });
  });

  it("never writes over a copy: two at once are two files, each noted with its own number", async () => {
    const later = whole({ ...LIST, seq: 8, made_at: "2027-01-05T10:21:00+00:00" });
    let given = 0;
    rpc.mockImplementation(async (name) => {
      if (name !== "recovery_copy") return { data: true, error: null };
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
        { p_database: LIST.histories[0], p_seq: 7, p_sha256: "7".repeat(64) },
        { p_database: LIST.histories[0], p_seq: 8, p_sha256: "8".repeat(64) },
      ]),
    );
  });

  // Sixth independent review, R1: the receipt of one restored database was taken for the list of another.
  it("is only sent when the very database that wrote it says so", async () => {
    for (const answer of [{ data: false }, { data: null }, { data: undefined }, { data: "true" }]) {
      rpc.mockResolvedValueOnce({
        data: { list: LIST, seq: 7, sha256: "c".repeat(64) },
        error: null,
      });
      rpc.mockResolvedValueOnce({ ...answer, error: null });
      expect(await sendListCopy(), JSON.stringify(answer)).toBe("failed");
    }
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

  it("sends nothing when nothing changed, and does not call a missing function 'off'", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await sendListCopy()).toBe("unchanged");
    rpc.mockResolvedValueOnce({ error: { code: "PGRST202" } });
    expect(await sendListCopy()).toBe("failed");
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

  // Every right of the provider's own list (2027-01-01) but the one, and one that nobody knows.
  it("is not used with a key that can do anything but add files", async () => {
    const others =
      "deleteFiles deleteKeys readBucketEncryption writeKeys writeBuckets writeBucketNotifications writeBucketReplications readBucketNotifications readBucketReplications deleteBuckets readBuckets bypassGovernance readFileLegalHolds readFiles listAllBucketNames readBucketRetentions writeBucketRetentions writeFileLegalHolds shareFiles listKeys listBuckets listFiles writeFileRetentions writeBucketEncryption readFileRetentions somethingNew";
    for (const more of others.split(" ")) {
      place.rights[WRITE.id] = ["writeFiles", more];
      expect(await sendListCopy(), more).toBe("failed");
      place.rights[WRITE.id] = [more];
      expect(await sendListCopy(), `only ${more}`).toBe("failed");
    }
    place.rights[WRITE.id] = [];
    expect(await sendListCopy()).toBe("failed");
    expect(place.files).toEqual([]);
    place.rights[WRITE.id] = ["writeFiles"];
    expect(await sendListCopy()).toBe("sent");
  });

  // Fifth review, finding 5: a working key for another bucket of the same region.
  it("has to be the bucket of the settings, whatever bucket the key belongs to", async () => {
    vi.stubEnv("RECOVERY_COPY_BUCKET", "b".repeat(24));
    expect(await sendListCopy()).toBe("failed");
    expect(await recordDeletion()).toBe("late");
    expect(asked()).not.toContain("b2_get_upload_url");
    expect(place.files).toEqual([]);
  });

  it("is late with an expired key or a full place, and works again afterwards", async () => {
    place.refuse = [401, 401].map((status) => ({ what: "b2_authorize_account", status }));
    expect(await recordDeletion()).toBe("late");
    // Its storage cap is reached: 403 for the address, and for the file.
    place.refuse = [403, 403].map((status) => ({ what: "b2_get_upload_url", status }));
    expect(await recordDeletion()).toBe("late");
    place.refuse = [403, 403].map((status) => ({ what: "b2_upload_file", status }));
    expect(await recordDeletion()).toBe("late");
    expect(await sendListCopy()).toBe("sent");
    expect(await recordDeletion()).toBe("recorded");
  });

  it("is asked at its own addresses only", async () => {
    for (const elsewhere of ["api", "upload"] as const) {
      place.elsewhere = elsewhere;
      expect(await sendListCopy(), elsewhere).toBe("failed");
    }
    expect(place.files).toEqual([]);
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
    expect(rpc).toHaveBeenLastCalledWith("recovery_noted", {
      p_database: LIST.histories[0],
      p_numbers: [5],
    });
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
    expect(rpc).toHaveBeenLastCalledWith("recovery_noted", {
      p_database: LIST.histories[0],
      p_numbers: [5],
    });
  });

  // Fifth review, finding 5: "off" and "recorded" read the same, so "off" is only said where nothing is set up.
  it("is late when the database's function or a setting is missing, and off only without any", async () => {
    rpc.mockResolvedValueOnce({ error: { code: "PGRST202" } });
    expect(await recordDeletion()).toBe("late");
    vi.stubEnv("RECOVERY_COPY_TOKEN_ID", "");
    expect(await recordDeletion()).toBe("late");
    for (const name of ["URL", "BUCKET", "TOKEN", "KEY"]) vi.stubEnv(`RECOVERY_COPY_${name}`, "");
    expect(await recordDeletion()).toBe("off");
    expect(await sendNote()).toBe("off");
    vi.stubEnv("RECOVERY_COPY_REQUIRED", "yes");
    expect(await recordDeletion()).toBe("late");
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("has to be whole", () => {
    expect(isWholeNote(NOTE)).toBe(true);
    const [one] = NOTE.records as [Note["records"][number]];
    for (const wrong of [
      { format: "gauruh-deletions" },
      { version: 2 },
      { histories: [] },
      { began: [] },
      { began: [0, 7] },
      { began: undefined },
      { lists: undefined },
      { lists: -1 },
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
    const twice = { requests: [request!, [request![0]!, "waiting", null, null, false]] };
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
  const note = (
    numbers: number[],
    { histories = LIST.histories, began = [0], lists = began.at(-1)!, kind = "comment" } = {},
  ) => {
    const full: Note = {
      ...NOTE,
      histories,
      began,
      lists,
      seq: numbers.at(-1)!,
      records: numbers.map((n) => [
        n,
        kind,
        `55555555-5555-4555-8555-${String(n).padStart(12, "0")}`,
        NOTE.made_at,
      ]),
    };
    place.put(noteName(histories, full.seq), JSON.stringify(sealNote(full, KEY)));
  };
  const unread = (many: number, histories = LIST.histories) => [
    "--unread-notes",
    `${databaseMark(histories)}:${many}`,
  ];
  const added = async (args = ALONE) => {
    const { code, said, out } = await open(KEY, args);
    expect(code, said).toBe(0);
    const text = readFileSync(join(out, "deletions.json"), "utf8");
    const list = JSON.parse(text) as typeof LIST;
    expect(isWholeList(list)).toBe(true);
    return {
      said,
      text,
      list,
      numbers: list.records
        .filter(([kind]) => kind === "comment")
        .map(([, id]) => Number(id!.slice(-12)))
        .sort((a, b) => a - b),
    };
  };

  it("adds what was deleted after the newest list, each once, in whatever order it arrived", async () => {
    put({ numbered: 2 } as Partial<typeof LIST>);
    // Known to the list already: read, and not added.
    note([1, 2]);
    note([4, 5]);
    note([3, 4]);
    note([3, 4]);
    note([6]);
    const { said, numbers } = await added();
    expect(numbers).toEqual([3, 4, 5, 6]);
    expect(said).toMatch(/Added from notes: 4 deletion/);
    expect(said).not.toMatch(/5555/);
    // One of those that cannot be read: nothing of it is taken for known, and nothing else changes (S7-1).
    place.put(noteName(LIST.histories, 2), "{}");
    await nothing(/1 note.* cannot be read.*--unread-notes/s);
    const accepted = await added([...ALONE, ...unread(1)]);
    expect(accepted.numbers).toEqual([3, 4, 5, 6]);
    expect(accepted.said).toMatch(/Added from notes: 4 deletion/);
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

  const child = (letter: string, of = LIST.histories) => [
    ...of,
    `${letter.repeat(8)}-6666-4666-8666-666666666666`,
  ];
  const list = (all: Partial<typeof LIST> & { numbered?: number }) => put(all);
  const A = child("a");
  const B = child("b");
  const choose = (histories: string[]) => [...ALONE, "--database", databaseMark(histories)];

  it("takes the notes of the databases before it, and of one that was lost before its first list", async () => {
    // Restored at list 7. The first database had noted number 9, which its lists no longer say.
    list({ seq: 8, histories: RESTORED, began: [0, 7], numbered: 3 });
    note([9], { lists: 7 });
    note([4], { histories: RESTORED, began: [0, 7], lists: 8 });
    const third = child("6", RESTORED);
    note([1], { histories: third, began: [0, 7, 8] });
    const { said, numbers, list: written } = await added();
    expect(numbers).toEqual([1, 4, 9]);
    expect(said).toMatch(/lost right after it had opened/);
    // It is about the third one, so whatever is restored with it follows that one.
    expect(written).toMatchObject({ histories: third, began: [0, 7, 8], seq: 8, numbered: 1 });
  });

  // Fifth review, finding 3: both notes were taken, although only one of the two databases was in use.
  it("puts nothing together from two databases restored from the same one, lists or not", async () => {
    list({ seq: 7, numbered: 0 });
    note([1], { histories: A, began: [0, 7] });
    note([1, 2], { histories: B, began: [0, 7], kind: "reaction" });
    for (const most of [1000, 1]) {
      place.most = most;
      await nothing(/two databases that both went on/);
    }
    place.most = 1000;
    // Also when the list comes from GitHub.
    await nothing(/two databases/, known({ numbered: 0 } as Partial<typeof LIST>));
    const first = await added(choose(A));
    expect(first.numbers).toEqual([1]);
    expect(first.said).toMatch(/Left out: 1 note/);
    expect(first.list.histories).toEqual(A);
    expect((await added(choose(B))).numbers).toEqual([]);
    expect((await added(choose(B))).list.records.map(([kind]) => kind)).toEqual([
      "account",
      "reaction",
      "reaction",
    ]);
    // It is no choice between the two and the one before them.
    await nothing(/None of these databases/, choose(LIST.histories));
  });

  it("lets somebody choose when one of the two has a list and the other only notes", async () => {
    list({ seq: 7, numbered: 0 });
    list({ seq: 8, histories: A, began: [0, 7], numbered: 0 });
    note([1], { histories: A, began: [0, 7], lists: 8 });
    note([1, 2], { histories: B, began: [0, 7] });
    await nothing(/two databases/);
    const withList = await added(choose(A));
    expect(withList.numbers).toEqual([1]);
    expect(withList.said).toMatch(/number 8,/);
    const without = await added(choose(B));
    expect(without.numbers).toEqual([1, 2]);
    expect(without.said).toMatch(/number 7,/);
    expect(without.list).toMatchObject({ histories: B, seq: 7 });
  });

  it("stops when the first database went on beside a restored one that left only notes", async () => {
    for (let seq = 6; seq <= 9; seq++) list({ seq, numbered: seq });
    note([8], { lists: 7 });
    note([10], { lists: 9 });
    note([1], { histories: A, began: [0, 7] });
    await nothing(/two databases/);
    expect((await added(choose(LIST.histories))).numbers).toEqual([10]);
    // The restored one: with the list from before it, and nothing the first one did later.
    const chosen = await added(choose(A));
    expect(chosen.said).toMatch(/number 7,/);
    expect(chosen.numbers).toEqual([1, 8]);
    // Only its notes say that the first one went on: it had given number 8 to a list that did not arrive.
    place.files = [];
    list({ seq: 7, numbered: 0 });
    note([1], { lists: 8 });
    note([1], { histories: A, began: [0, 7] });
    await nothing(/two databases/);
  });

  it("follows one database after another that were all lost before their first list", async () => {
    list({ seq: 7, numbered: 0 });
    note([1], { lists: 7 });
    note([1, 2], { histories: A, began: [0, 7] });
    const second = child("c", A);
    note([1, 2, 3], { histories: second, began: [0, 7, 7] });
    const { numbers, list: written } = await added();
    expect(numbers).toEqual([1, 2, 3]);
    expect(written).toMatchObject({ histories: second, began: [0, 7, 7], numbered: 3 });
    // A number that is missing at the very beginning shows, too.
    place.files = place.files.filter(({ fileName }) => !fileName.startsWith("note-0003"));
    note([2], { histories: second, began: [0, 7, 7] });
    await nothing(/1 deletion.*--missing-notes/);
  });

  it("stops when the list with which such a database began is not here", async () => {
    list({ seq: 7, numbered: 0 });
    note([1], { histories: A, began: [0, 9] });
    await nothing(/began with list number 9, and the newest one here is number 7/);
    const missing = ["--missing-list", `${databaseMark(A)}:9`];
    expect((await added([...ALONE, ...missing])).numbers).toEqual([1]);
    // GitHub's list is newer.
    expect((await added(known({ seq: 9, numbered: 0 } as Partial<typeof LIST>))).numbers).toEqual([
      1,
    ]);
    place.files = place.files.filter(({ fileName }) => fileName.startsWith("note-"));
    await nothing(/No copy found/);
  });

  // Sixth independent review, R2: a number that only a note mentioned counted as if that list were here, and the
  // older one was written under it.
  it("takes no note's word for a list that is not here", async () => {
    const seven = known({ numbered: 0 } as Partial<typeof LIST>);
    list({ seq: 7, numbered: 0 });
    note([1], { lists: 9 });
    // The database itself: what its lists 8 and 9 said is not known.
    await nothing(/given out list number 9, and the newest one here is number 7/, seven);
    const own = ["--missing-list", `${databaseMark(LIST.histories)}:9`];
    expect((await added([...seven, ...own])).list.seq).toBe(9);
    // One that was restored from it and has written no list yet.
    note([1], { histories: A, began: [0, 9], kind: "reaction" });
    await nothing(/began with list number 9, and the newest one here is number 7/, seven);
    await nothing(/began with list number 9/, [...seven, ...own]);
    const accepted = await added([...seven, "--missing-list", `${databaseMark(A)}:9`]);
    expect(accepted.said).toMatch(/Accepted: list number 9 is not here/);
    expect(accepted.list).toMatchObject({ histories: A, seq: 9 });
    // The list itself, in the place or from GitHub.
    const nine = known({ seq: 9, numbered: 1 } as Partial<typeof LIST>);
    expect((await added(nine)).said).toMatch(/number 9,/);
    list({ seq: 11, numbered: 1 });
    await nothing(/began with list number 9/, [...seven, ...choose(A).slice(1)]);
    expect((await added([...nine, ...choose(A).slice(1)])).said).toMatch(/number 9,/);
    place.files.pop();
    list({ seq: 9, numbered: 1 });
    expect((await added(seven)).said).toMatch(/number 9,/);
  });

  // Independent review after the seventh push, 2 January 2027, S7-1: a deletion that the list knows was no reason to
  // look at the note, although the same note said that a newer list had been given out.
  describe("a note that was sent again, about a deletion that the list knows", () => {
    const record = ["comment", "55555555-5555-4555-8555-000000000001", NOTE.made_at];
    const two = { seq: 2, numbered: 1, records: [record] };
    const missing = (seq: number, histories = LIST.histories) => [
      "--missing-list",
      `${databaseMark(histories)}:${seq}`,
    ];

    it("still says which list was given out, whichever place list 2 comes from", async () => {
      list({ seq: 1, numbered: 0, records: [] });
      note([1], { lists: 3 });
      await nothing(/given out list number 3, and the newest one here is number 2/, known(two));
      const compare = known({ seq: 1, numbered: 0, records: [] } as Partial<typeof LIST>);
      list(two);
      await nothing(/given out list number 3, and the newest one here is number 2/);
      await nothing(/given out list number 3/, compare);
      // The list itself: nothing is added twice.
      list({ ...two, seq: 3 });
      for (const args of [ALONE, compare, known(two)]) {
        const got = await added(args);
        expect(got.list.seq).toBe(3);
        expect(got.numbers).toEqual([1]);
        expect(got.said).toMatch(/No note says more than this list/);
      }
      // A later one that is whole speaks for the lost one, too.
      place.files = place.files.filter(({ fileName }) => !fileName.includes("-000000000003-"));
      list({ ...two, seq: 4 });
      expect((await added(known(two))).list.seq).toBe(4);
    });

    it("goes on without that list only when somebody accepts it, and then says so", async () => {
      list(two);
      note([1], { lists: 3 });
      await nothing(/given out list number 3/, [...ALONE, ...missing(2)]);
      const got = await added([...ALONE, ...missing(3)]);
      expect(got.said).toMatch(/Accepted: list number 3 is not here/);
      expect(got.said).toMatch(/What list number 3 said is not known/);
      expect(got.said).not.toMatch(/No note says more/);
      expect(got.list).toMatchObject({ seq: 3, numbered: 1 });
      expect(got.numbers).toEqual([1]);
    });

    it("counts the highest of many, on whatever page, and adds only what is new", async () => {
      list(two);
      for (const lists of [2, 5, 3]) note([1], { lists });
      place.most = 1;
      await nothing(/given out list number 5, and/);
      note([1, 2], { lists: 4 });
      await nothing(/given out list number 5, and/);
      const got = await added([...ALONE, ...missing(5)]);
      expect(got.numbers).toEqual([1, 2]);
      expect(got.said).toMatch(/Added from notes: 1 deletion/);
      expect(got.list).toMatchObject({ seq: 5, numbered: 2 });
    });

    it("shows that an earlier database went on beside the restored one", async () => {
      list({ ...two, seq: 7 });
      list({ ...two, seq: 8, histories: A, began: [0, 7], numbered: 0 });
      // From before the restore: one follows the other, as always.
      note([1], { lists: 7 });
      expect((await added()).list).toMatchObject({ histories: A, seq: 8 });
      note([1], { lists: 9 });
      await nothing(/had given out list number 9.*two databases that both went on/s);
      const restored = await added(choose(A));
      expect(restored.list).toMatchObject({ histories: A, seq: 8 });
      expect(restored.numbers).toEqual([1]);
      // The other choice: its list 9 is not here.
      await nothing(/given out list number 9, and/, choose(LIST.histories));
      const first = await added([...choose(LIST.histories), ...missing(9)]);
      expect(first.list).toMatchObject({ histories: LIST.histories, seq: 9 });
    });

    it("counts for the database that wrote it and for no other", async () => {
      list({ ...two, seq: 7 });
      list({ ...two, seq: 8, histories: A, began: [0, 7], numbered: 1 });
      note([1], { histories: A, began: [0, 7], lists: 12 });
      await nothing(new RegExp(`Database ${databaseMark(A)} had given out list number 12`));
      await nothing(/given out list number 12/, [...ALONE, ...missing(12)]);
      expect((await added([...ALONE, ...missing(12, A)])).list.seq).toBe(12);
    });

    it("stops when it cannot be read, names it, and never says that all agree", async () => {
      list(two);
      const file = noteName(LIST.histories, 1);
      const half = JSON.stringify(sealNote({ ...NOTE, seq: 1, records: [] }, KEY));
      const whole = JSON.stringify(sealNote(NOTE, KEY));
      for (const [body, why] of [
        ["{}", /Not a sealed note/],
        ["not JSON", /cannot be read/],
        [half, /Not a whole note/],
        [whole, /do not fit/],
      ] as const) {
        const stored = place.put(file, body);
        await nothing(new RegExp(`${file}.*${why.source}`, "s"));
        place.files = place.files.filter((one) => one !== stored);
      }
      place.put(file, "{}");
      place.put(noteName(LIST.histories, 1), "{}");
      await nothing(/2 note.*cannot be read/s, [...ALONE, ...unread(1)]);
      await nothing(/2 note.*cannot be read/s, [...ALONE, ...unread(2, A)]);
      const got = await added([...ALONE, ...unread(2)]);
      expect(got.said).toMatch(/Accepted: 2 note.*Whether.*newer list.*not known/s);
      expect(got.said).not.toMatch(/No note says more/);
      // What the others say still counts.
      note([1], { lists: 3 });
      await nothing(/given out list number 3/, [...ALONE, ...unread(2)]);
      // One that the place does not give out.
      place.files = [];
      list(two);
      place.listing = {
        files: [...place.files, { ...place.files[0]!, fileName: file, fileId: "gone" }],
        nextFileName: null,
        nextFileId: null,
      };
      await nothing(/Refused: 404.*--unread-notes/s);
    });

    it("stops when two of them contradict each other", async () => {
      list(two);
      note([1], { lists: 2 });
      note([1], { lists: 2, kind: "reaction" });
      await nothing(/different things under number 1/);
      place.files.pop();
      note([1], { lists: 2, began: [1] });
      await nothing(/two different things about where it began/);
    });

    it("is not excused where its deletion is needed", async () => {
      list({ ...two, numbered: 0, records: [] });
      place.put(noteName(LIST.histories, 1), "{}");
      await nothing(/Not a sealed note/, [...ALONE, ...unread(1)]);
      // Known to the newest list of the earlier database, but not to the one from before the restore.
      place.files = [];
      list({ seq: 7, numbered: 0 });
      list({ seq: 8, histories: A, began: [0, 7], numbered: 0 });
      list({ seq: 9, numbered: 1 });
      place.put(noteName(LIST.histories, 1), "{}");
      await nothing(/two databases/, [...ALONE, ...unread(1)]);
      await nothing(/Not a sealed note/, [...choose(A), ...unread(1)]);
    });
  });

  it("knows a chain of restored databases without a list from one whose list is missing", async () => {
    const second = child("c", A);
    list({ seq: 7, numbered: 0 });
    note([1], { histories: A, began: [0, 7] });
    note([1], { histories: second, began: [0, 7, 7], kind: "reaction" });
    expect((await added()).list).toMatchObject({ histories: second, seq: 7 });
    place.files = [];
    list({ seq: 7, numbered: 0 });
    // The first of the two had given out a list that is not here, and the second began with it.
    note([1], { histories: A, began: [0, 7], lists: 8 });
    note([1], { histories: second, began: [0, 7, 8], kind: "reaction" });
    await nothing(/began with list number 8, and the newest one here is number 7/);
  });

  // Sixth independent review, R3: the later list of the database that was not chosen decided what the chosen one knows.
  it("lets no list of the other database speak for the chosen one", async () => {
    list({ seq: 7, numbered: 0 });
    note([1], { lists: 7 });
    list({ seq: 8, histories: A, began: [0, 7], numbered: 0 });
    list({ seq: 8, numbered: 1 });
    await nothing(/before or after the restore/);
    const restored = await added(choose(A));
    expect(restored.numbers).toEqual([1]);
    expect(restored.said).toMatch(/Taken, too: 1 deletion.*before or after the restore/s);
    expect(restored.list).toMatchObject({ histories: A, seq: 8, numbered: 0 });
    // The other choice: its own list knows it already.
    const first = await added(choose(LIST.histories));
    expect(first.said).toMatch(/number 8,.*No note says more/s);
    expect(first.list.histories).toEqual(LIST.histories);
    // What the first one wrote later stays its own, and this is said.
    note([2], { lists: 8 });
    const again = await added(choose(A));
    expect(again.numbers).toEqual([1]);
    expect(again.said).toMatch(/Left out: 1 note/);
    expect((await added(choose(LIST.histories))).numbers).toEqual([2]);
  });

  it("finds a number from before the restore also in a later note, and stops at two meanings", async () => {
    list({ seq: 7, numbered: 0 });
    list({ seq: 8, histories: A, began: [0, 7], numbered: 0 });
    list({ seq: 8, numbered: 3 });
    // The note with number 1 had not arrived. Number 2 was given before list 8, so number 1 was, too.
    note([2], { lists: 7 });
    note([1, 3], { lists: 8 });
    expect((await added(choose(A))).numbers).toEqual([1, 2]);
    note([2], { lists: 7, kind: "reaction" });
    await nothing(/different things under number 2/, choose(A));
  });

  it("stops when one number names two deletions, or one database began twice", async () => {
    list({ numbered: 0 });
    note([1, 2]);
    note([2], { kind: "reaction" });
    await nothing(/different things under number 2/);
    place.files.pop();
    note([1]);
    expect((await added()).numbers).toEqual([1, 2]);
    note([3], { began: [1] });
    await nothing(/two different things about where it began/);
  });

  it("always writes the same list from the same files", async () => {
    list({ numbered: 0 });
    note([1, 2, 3], { lists: 7 });
    note([1, 2, 3, 4], { lists: 7 });
    const { text } = await added();
    place.files.reverse();
    expect((await added()).text).toBe(text);
  });

  it("asks the bucket of the settings only", async () => {
    list({});
    vi.stubEnv("RECOVERY_COPY_BUCKET", "b".repeat(24));
    await nothing(/another bucket/);
    vi.stubEnv("RECOVERY_COPY_BUCKET", "");
    await nothing(/Settings or folder missing/);
    vi.stubEnv("RECOVERY_COPY_BUCKET", BUCKET);
    place.region = "us-west-004";
    await nothing(/not in the region/);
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
