import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * The list of what has to hold after a restore, sealed before it leaves the server: AES-256-GCM with
 * a key only the server and the owner have. `scripts/backup/open-list-copy.mjs` opens it.
 * The number and the time are readable without the key, and cannot be changed without breaking the seal.
 */
export type SealedList = {
  format: "gauruh-sealed-list";
  version: 2;
  /** The list's number: a higher one never knows less (migration 32). */
  seq: number;
  made_at: string;
  iv: string;
  tag: string;
  data: string;
};
export type List = { seq: number; made_at: string };

const outside = (list: List) => Buffer.from(`2|${list.seq}|${list.made_at}`);

export function sealList(list: List, key: string): SealedList {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  cipher.setAAD(outside(list));
  const data = Buffer.concat([cipher.update(JSON.stringify(list), "utf8"), cipher.final()]);
  return {
    format: "gauruh-sealed-list",
    version: 2,
    seq: list.seq,
    made_at: list.made_at,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64"),
  };
}

/** Throws when anything was changed or the key is another one. */
export function openList(sealed: SealedList, key: string): unknown {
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

/** Which database wrote it: a short code of all it goes back to. The same database has always the same. */
export const databaseMark = (histories: string[]) =>
  createHash("sha256").update(histories.join(",")).digest("hex").slice(0, 12);

/**
 * Every copy has a name of its own and is never written over: how many databases the list goes back
 * to (one more after each restore), its number, which database wrote it, and something random, because
 * a failed attempt may have arrived after all. So the names alone show copies of two databases.
 */
export const copyName = (histories: string[], seq: number) =>
  `list-${String(histories.length).padStart(4, "0")}-${String(seq).padStart(12, "0")}-${databaseMark(histories)}-${randomBytes(6).toString("hex")}.json`;

/** Every part of a list and how many fields its entries have; 0: the entry is a number itself (list_fault, migration 32). */
const PARTS = {
  records: 3,
  barred: 2,
  silent: 0,
  terms: 3,
  policies: 6,
  waiting: 2,
  held: 3,
  requests: 4,
  cases: 0,
  decisions: 9,
  hidden: 2,
  keys: 3,
  grants: 3,
  works: 5,
  chapters: 3,
  collections: 2,
} as const;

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
const isCount = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;

export type WholeList = List & { histories: string[]; began: number[]; confirmed: number | null };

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
    typeof list["made_at"] === "string" &&
    !Number.isNaN(Date.parse(list["made_at"])) &&
    typeof list["final"] === "boolean" &&
    typeof list["deleting"] === "boolean" &&
    Array.isArray(histories) &&
    histories.length > 0 &&
    // Any number PostgreSQL takes for a uuid: the one that migration 32 works out has no version in it.
    histories.every((one) => typeof one === "string" && NUMBER.test(one)) &&
    Array.isArray(began) &&
    began.length === histories.length &&
    began.every(isCount) &&
    (confirmed === null || (isCount(confirmed) && Number(confirmed) < Number(list["seq"]))) &&
    Object.entries(PARTS).every(([name, fields]) => {
      const part = list[name];
      return (
        Array.isArray(part) &&
        part.every((one) =>
          fields === 0 ? typeof one === "string" : Array.isArray(one) && one.length === fields,
        )
      );
    }) &&
    list["sum"] === listSum(list)
  );
}
