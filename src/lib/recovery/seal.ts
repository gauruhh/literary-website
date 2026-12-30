import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * The list of what has to hold after a restore, sealed before it leaves the server: AES-256-GCM with
 * a key only the server and the owner have. `scripts/backup/open-list-copy.mjs` opens it.
 */
export type SealedList = {
  format: "gauruh-sealed-list";
  version: 1;
  /** Readable without the key: the newest of several copies has to be found. */
  made_at: string;
  iv: string;
  tag: string;
  data: string;
};

export function sealList(list: { made_at: string }, key: string): SealedList {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  cipher.setAAD(Buffer.from(list.made_at));
  const data = Buffer.concat([cipher.update(JSON.stringify(list), "utf8"), cipher.final()]);
  return {
    format: "gauruh-sealed-list",
    version: 1,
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
  );
  decipher.setAAD(Buffer.from(sealed.made_at));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  const text = Buffer.concat([
    decipher.update(Buffer.from(sealed.data, "base64")),
    decipher.final(),
  ]).toString("utf8");
  return JSON.parse(text) as unknown;
}
