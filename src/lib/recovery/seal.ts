import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * What has to hold after a restore, sealed before it leaves the server: AES-256-GCM with a key only
 * the server and the owner have. `scripts/backup/open-list-copy.mjs` opens it. Two kinds: the list of
 * everything, and a small note about the newest deletions. The kind, the number and the time are
 * readable without the key, and cannot be changed without breaking the seal.
 */
export type Sealed = {
  format: "gauruh-sealed-list" | "gauruh-sealed-note";
  version: 1 | 2;
  /** A list: its number; a higher one never knows less (migration 32). A note: its last deletion's. */
  seq: number;
  made_at: string;
  iv: string;
  tag: string;
  data: string;
};
export type SealedList = Sealed & { format: "gauruh-sealed-list" };
type Numbered = { seq: number; made_at: string };

const outside = ({ format, version, seq, made_at }: Omit<Sealed, "iv" | "tag" | "data">) =>
  Buffer.from(
    format === "gauruh-sealed-list" ? `2|${seq}|${made_at}` : `note|${version}|${seq}|${made_at}`,
  );

function seal<Format extends Sealed["format"]>(
  format: Format,
  version: 1 | 2,
  content: Numbered,
  key: string,
): Sealed & { format: Format } {
  const head = { format, version, seq: content.seq, made_at: content.made_at };
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  cipher.setAAD(outside(head));
  const data = Buffer.concat([cipher.update(JSON.stringify(content), "utf8"), cipher.final()]);
  return {
    ...head,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64"),
  };
}
export const sealList = (list: List, key: string): SealedList =>
  seal("gauruh-sealed-list", 2, list, key);
export const sealNote = (note: Note, key: string) => seal("gauruh-sealed-note", 1, note, key);

/** Throws when anything was changed or the key is another one. */
export function open(sealed: Sealed, key: string): unknown {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(key, "hex"),
    Buffer.from(sealed.iv, "base64"),
    { authTagLength: 16 },
  );
  decipher.setAAD(outside(sealed));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  const text = Buffer.concat([
    decipher.update(Buffer.from(sealed.data, "base64")),
    decipher.final(),
  ]).toString("utf8");
  return JSON.parse(text) as unknown;
}

export type List = Numbered;
/** Its deletions: number, kind, internal number of the thing, time. Nothing else is ever in it. */
export type Note = Numbered & {
  format: "gauruh-note";
  version: 1;
  histories: string[];
  /** Where each database it goes back to began, and the number of its newest list, as on a list. */
  began: number[];
  lists: number;
  records: [number, string, string, string][];
};

/** Which database wrote it: a short code of all it goes back to. The same database has always the same. */
export const databaseMark = (histories: string[]) =>
  createHash("sha256").update(histories.join(",")).digest("hex").slice(0, 12);

/**
 * Every copy has a name of its own and is never written over: how many databases the list goes back
 * to (one more after each restore), its number, which database wrote it, and something random, because
 * a failed attempt may have arrived after all. So the names alone show copies of two databases.
 */
const nameOf = (kind: "list" | "note") => (histories: string[], seq: number) =>
  `${kind}-${String(histories.length).padStart(4, "0")}-${String(seq).padStart(12, "0")}-${databaseMark(histories)}-${randomBytes(6).toString("hex")}.json`;

export const copyName = nameOf("list");
/** The same for a note, with the number of its last deletion. */
export const noteName = nameOf("note");

/** A value as PostgreSQL writes a jsonb: the shorter key first, one space after each comma and colon. */
function asDatabase(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(asDatabase).join(", ")}]`;
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  return `{${Object.entries(value)
    .sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1))
    .map(([key, one]) => `${JSON.stringify(key)}: ${asDatabase(one)}`)
    .join(", ")}}`;
}

/** The sum the database wrote into the list: what is missing or was changed on the way shows. */
export const listSum = (list: object) =>
  createHash("sha256")
    .update(asDatabase(Object.fromEntries(Object.entries(list).filter(([name]) => name !== "sum"))))
    .digest("hex");

const NUMBER = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const isCount = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) < 1e15;

const TIME =
  /^([12]\d{3})-(0[1-9]|1[0-2])-(\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?(Z|[+-](0\d|1[0-5]):[0-5]\d)$/;
/** A time as PostgreSQL writes it into a jsonb, on a day that exists: 30 February would stop a restore halfway. */
function isTime(value: unknown): value is string {
  const [, year, month, day] = (typeof value === "string" && TIME.exec(value)) || [];
  return Number(day) >= 1 && Number(day) <= new Date(Date.UTC(+year!, +month!, 0)).getUTCDate();
}

type Rule = (value: unknown) => boolean;
const id: Rule = (value) => typeof value === "string" && NUMBER.test(value);
const sum: Rule = (value) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const text: Rule = (value) => typeof value === "string" && value !== "";
const flag: Rule = (value) => typeof value === "boolean";
const oneOf =
  (...words: string[]): Rule =>
  (value) =>
    words.includes(value as string);
const orNull =
  (rule: Rule): Rule =>
  (value) =>
    value === null || rule(value);

/**
 * Every part of a list: how many of its first fields say which thing an entry is about (such a thing is there
 * once; 0: the entry is a number itself), and what each field has to be. The same as private.list_fault() of
 * migration 32, but the states of works and comments, which only the database knows: here any word.
 */
const PARTS: Record<string, [which: 0 | 1 | 2, ...fields: Rule[]]> = {
  records: [2, oneOf("account", "comment", "reaction", "request"), id, isTime],
  barred: [1, sum, isTime],
  silent: [0, id],
  terms: [2, id, text, isTime],
  policies: [2, oneOf("privacy", "terms"), text, isTime, isTime, text, sum],
  waiting: [2, oneOf("account", "request"), id],
  held: [2, oneOf("account", "request", "case"), id, orNull(isTime)],
  requests: [
    1,
    id,
    oneOf("submitted", "review", "waiting", "resolved", "closed"),
    orNull(isTime),
    orNull(isTime),
    // Whether the account of its sender is gone.
    flag,
  ],
  cases: [0, id],
  decisions: [
    1,
    id,
    id,
    isCount,
    text,
    isTime,
    orNull(isTime),
    orNull(isTime),
    orNull(text),
    orNull(isTime),
  ],
  hidden: [1, id, text],
  keys: [1, id, isCount, flag],
  grants: [2, id, id, isCount],
  works: [1, id, text, flag, text, isCount],
  chapters: [1, id, text, flag],
  collections: [1, id, text],
};

function isWholePart(part: unknown, [which, ...fields]: (typeof PARTS)[string]): boolean {
  if (!Array.isArray(part)) return false;
  // Two entries about the same thing would both be applied, in no order (fourth independent review, finding 2).
  const about = new Set(
    part.map((one: unknown) =>
      which !== 0 && Array.isArray(one) ? one.slice(0, which).join() : one,
    ),
  );
  return (
    about.size === part.length &&
    part.every((one: unknown) =>
      which === 0
        ? fields[0]!(one)
        : Array.isArray(one) &&
          one.length === fields.length &&
          fields.every((rule, at) => rule(one[at])),
    )
  );
}
/** One that is finished has the day it was, and only a closed one the day of that. */
const isConsistent = ([, status, resolved, closed]: unknown[]) =>
  oneOf("resolved", "closed")(status) === (resolved !== null) &&
  (status === "closed") === (closed !== null);

const areHistories = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  // Any number PostgreSQL takes for a uuid: the one that migration 32 works out has no version in it.
  value.every((one) => typeof one === "string" && NUMBER.test(one));
const areBeginnings = (value: unknown, histories: string[]) =>
  Array.isArray(value) && value.length === histories.length && value.every(isCount);

/** A whole note: every deletion with its number, one after the other, the last one as it says itself. */
export function isWholeNote(value: unknown): value is Note {
  if (typeof value !== "object" || value === null) return false;
  const { format, version, histories, began, lists, made_at, seq, records } = value as Record<
    string,
    unknown
  >;
  return (
    format === "gauruh-note" &&
    version === 1 &&
    areHistories(histories) &&
    areBeginnings(began, histories) &&
    isCount(lists) &&
    isTime(made_at) &&
    Array.isArray(records) &&
    records.length > 0 &&
    records.every(
      (one: unknown, at) =>
        Array.isArray(one) &&
        one.length === 4 &&
        isCount(one[0]) &&
        Number(one[0]) > (at === 0 ? 0 : Number((records as unknown[][])[at - 1]?.[0])) &&
        ["account", "comment", "reaction", "request"].includes(one[1] as string) &&
        NUMBER.test(String(one[2])) &&
        isTime(one[3]),
    ) &&
    (records as unknown[][]).at(-1)?.[0] === seq
  );
}

export type WholeList = List & {
  histories: string[];
  began: number[];
  confirmed: number | null;
  /** The highest number of a deletion that is on it (migration 33). */
  numbered?: number;
  records: [string, string, string][];
};

/**
 * A whole list of this version, every part of it there and exactly as the database wrote it. Asked
 * before a copy is sent and after one is opened: half a list looks like a list, and what it leaves
 * out would come back (third independent review, 30 December 2026, R4).
 */
export function isWholeList(value: unknown): value is WholeList {
  if (typeof value !== "object" || value === null) return false;
  const list = value as Record<string, unknown>;
  const { histories, began, confirmed } = list;
  return (
    list["format"] === "gauruh-deletions" &&
    list["version"] === 3 &&
    isCount(list["seq"]) &&
    Number(list["seq"]) > 0 &&
    isTime(list["made_at"]) &&
    (list["numbered"] === undefined || isCount(list["numbered"])) &&
    typeof list["final"] === "boolean" &&
    typeof list["deleting"] === "boolean" &&
    areHistories(histories) &&
    areBeginnings(began, histories) &&
    (confirmed === null || (isCount(confirmed) && Number(confirmed) < Number(list["seq"]))) &&
    Object.entries(PARTS).every(([name, rules]) => isWholePart(list[name], rules)) &&
    (list["requests"] as unknown[][]).every(isConsistent) &&
    list["sum"] === listSum(list)
  );
}
