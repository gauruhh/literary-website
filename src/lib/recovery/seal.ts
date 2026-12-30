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
