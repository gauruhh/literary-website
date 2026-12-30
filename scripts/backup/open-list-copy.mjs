#!/usr/bin/env node
// The newest copy of the list of deletions that the site keeps outside its database (runbook, section
// 5 E): asks the place which copies there are, opens the newest ones and writes deletions.json for
// reconcile-deletions.sh. Reads only; prints no content.
//   RECOVERY_COPY_URL=… RECOVERY_READ_TOKEN=… RECOVERY_COPY_KEY=… node open-list-copy.mjs <empty-output-dir>
// RECOVERY_READ_TOKEN may list and read the files: the owner's, kept apart from the server, whose own token
// can only add files. Every answer that is not clear stops: a copy that could not be read, a name that
// does not fit its content, two different lists under one number, or copies of two databases that both
// went on after the same backup. Then nothing is written, and the restored database stays closed.
import { createDecipheriv, createHash } from "node:crypto";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

const {
  RECOVERY_COPY_URL: place,
  RECOVERY_READ_TOKEN: token,
  RECOVERY_COPY_KEY: key,
} = process.env;
const out = process.argv[2];
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
if (!place || !token || !/^[0-9a-f]{64}$/.test(key ?? "") || !out)
  stop("Settings or folder missing (RECOVERY_COPY_URL, RECOVERY_READ_TOKEN, RECOVERY_COPY_KEY).");
const url = place.replace(/\/+$/, "");
mkdirSync(out, { recursive: true });
if (readdirSync(out).length > 0) stop(`Not empty: ${out}`);

const ask = async (address, options = {}) => {
  const response = await fetch(address, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      apikey: token,
      "content-type": "application/json",
      "cache-control": "no-cache",
    },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => stop(`Not reachable: ${error.name}`));
  // Also "not found": the place has just said that the file is there, so this is no empty place.
  if (!response.ok) stop(`Refused: ${response.status}. Which copy is the newest is not known.`);
  return response.json().catch(() => stop("The place gave an answer that cannot be read."));
};

// Supabase Storage: …/object/<bucket>[/folder] holds the files, …/object/list/<bucket> names them.
const found = /^(.*\/object)\/([^/]+)(?:\/(.+))?$/.exec(url);
if (!found) stop("RECOVERY_COPY_URL has another form than …/object/<bucket>.");
const [, base, bucket, folder = ""] = found;
const names = await ask(`${base}/list/${bucket}`, {
  method: "POST",
  body: JSON.stringify({
    prefix: folder,
    search: "list-",
    limit: 20,
    sortBy: { column: "name", order: "desc" },
  }),
});
if (!Array.isArray(names) || names.some((one) => typeof one?.name !== "string"))
  stop("The place gave an answer that cannot be read.");
// A full answer that is not in order may lack the newest.
if (names.length >= 20 && names.some((one, i) => i > 0 && one.name > names[i - 1].name))
  stop("The place did not name the newest files first.");
const NAME = /^list-(\d{4})-(\d{12})-[0-9a-f]{12}\.json$/;
const copies = names
  .map((one) => one.name)
  .filter((name) => name.startsWith("list-"))
  .sort()
  .reverse();
if (copies.length === 0) stop("No copy found, or this token may not list the files.");
if (copies.some((name) => !NAME.test(name)))
  stop("There are files with other names in this place.");

const from = (value) => Buffer.from(String(value), "base64");
const open = async (name) => {
  const copy = await ask(`${url}/${name}`);
  const [, histories, seq] = NAME.exec(name);
  if (copy?.format !== "gauruh-sealed-list" || copy.version !== 2)
    stop(`Not a sealed list: ${name}`);
  if (copy.seq !== Number(seq) || typeof copy.made_at !== "string")
    stop(`The name and the content do not fit: ${name}`);
  let list;
  try {
    const decipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), from(copy.iv), {
      authTagLength: 16,
    });
    decipher.setAAD(Buffer.from(`2|${copy.seq}|${copy.made_at}`));
    decipher.setAuthTag(from(copy.tag));
    const text = Buffer.concat([decipher.update(from(copy.data)), decipher.final()]);
    list = JSON.parse(text.toString("utf8"));
  } catch {
    stop("The copy cannot be opened: another key, or it was changed.");
  }
  if (
    list?.format !== "gauruh-deletions" ||
    list.version !== 3 ||
    list.seq !== copy.seq ||
    list.made_at !== copy.made_at ||
    !Array.isArray(list.histories) ||
    list.histories.length !== Number(histories)
  )
    stop("Not a list of deletions of this version.");
  return list;
};

const newest = await open(copies[0]);
// The others of the same generation among the newest have to come from the same database.
const level = copies[0].slice(0, "list-0000".length);
for (const name of copies.slice(1, 6).filter((one) => one.startsWith(level))) {
  const other = await open(name);
  if (!isDeepStrictEqual(other.histories, newest.histories))
    stop(
      "The newest copies come from two databases that both went on after a restore. Stop and look.",
    );
  if (other.seq === newest.seq && !isDeepStrictEqual(other, newest))
    stop("Two different lists have the same number. Stop and look.");
}
const text = `${JSON.stringify(newest)}\n`;
writeFileSync(join(out, "deletions.json"), text, { mode: 0o600 });
console.log(
  `The newest copy is number ${newest.seq}, from ${newest.made_at}. Written: deletions.json (sha256 ${createHash("sha256").update(text).digest("hex")})`,
);
