#!/usr/bin/env node
// The newest list of deletions that is outside the database (runbook, section 5 E): asks the place which
// copies there are, opens the newest ones, compares them with a list from somewhere else, and writes
// deletions.json for reconcile-deletions.sh. Reads only; prints no content.
//   RECOVERY_COPY_URL=… RECOVERY_READ_TOKEN=… RECOVERY_COPY_KEY=… node open-list-copy.mjs <empty-output-dir>
//       --known <deletions.json>   the newest list from GitHub (open.sh), which does not depend on this
//                                  place: it says which database is in use and which copies must be here
//       --nothing-to-compare       there is no such list. Then nobody can say whether the place named
//                                  all its files, and that is a decision, not a default
//       [--database <code>]        only after it stopped at two databases, and you know which one was in use
// RECOVERY_READ_TOKEN may list and read the files: the owner's, kept apart from the server, whose own token
// can only add files. Every answer that is not clear stops: a copy that could not be read, one that has to be
// there and is not, a name that does not fit its content, two different lists under one number, or two
// databases that both went on after the same backup. The time decides nothing: each may know something the
// other does not. Then nothing is written, and the restored database stays closed.
import { createDecipheriv, createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";

const {
  RECOVERY_COPY_URL: place,
  RECOVERY_READ_TOKEN: token,
  RECOVERY_COPY_KEY: key,
} = process.env;
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
const read = () => {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        known: { type: "string" },
        "nothing-to-compare": { type: "boolean" },
        database: { type: "string" },
      },
    });
  } catch (error) {
    return stop(error.message);
  }
};
const { values: said, positionals } = read();
const [out] = positionals;
if (!place || !token || !/^[0-9a-f]{64}$/.test(key ?? "") || !out)
  stop("Settings or folder missing (RECOVERY_COPY_URL, RECOVERY_READ_TOKEN, RECOVERY_COPY_KEY).");
if ((said.known === undefined) === !said["nothing-to-compare"])
  stop("Say what to compare with: --known <deletions.json>, or --nothing-to-compare.");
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
// Every name, page after page, until the place has no more: it may give fewer at once than it was asked for.
const names = new Set();
for (let answered = 0, more = true; more;) {
  const page = await ask(`${base}/list/${bucket}`, {
    method: "POST",
    body: JSON.stringify({
      prefix: folder,
      search: "list-",
      limit: 1000,
      offset: answered,
      sortBy: { column: "name", order: "desc" },
    }),
  });
  if (!Array.isArray(page) || page.some((one) => typeof one?.name !== "string"))
    stop("The place gave an answer that cannot be read.");
  const before = names.size;
  for (const { name } of page) names.add(name);
  if (page.length > 0 && names.size === before)
    stop("The place names the same files again and again. Whether there are more is not known.");
  answered += page.length;
  more = page.length > 0;
}
const NAME = /^list-(\d{4})-(\d{12})-([0-9a-f]{12})-[0-9a-f]{12}\.json$/;
const copies = [...names].filter((name) => name.startsWith("list-")).sort();
if (copies.length === 0) stop("No copy found, or this token may not list the files.");
if (copies.some((name) => !NAME.test(name)))
  stop("There are files with other names in this place.");

const mark = (list) =>
  createHash("sha256").update(list.histories.join(",")).digest("hex").slice(0, 12);
const isList = (list) =>
  list?.format === "gauruh-deletions" &&
  list.version === 3 &&
  Number.isSafeInteger(list.seq) &&
  Array.isArray(list.histories) &&
  Array.isArray(list.began) &&
  list.began.length === list.histories.length &&
  (list.confirmed === null || Number.isSafeInteger(list.confirmed));
const from = (value) => Buffer.from(String(value), "base64");
const open = async (name) => {
  const copy = await ask(`${url}/${name}`);
  const [, histories, seq, database] = NAME.exec(name);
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
  if (!isList(list) || list.seq !== copy.seq || list.made_at !== copy.made_at)
    stop("Not a list of deletions of this version.");
  if (list.histories.length !== Number(histories) || mark(list) !== database)
    stop(`The name and the content do not fit: ${name}`);
  return list;
};

// The newest list of each database: every file that has its highest number has to say the same.
const newestOf = new Map();
for (const database of new Set(copies.map((name) => NAME.exec(name)[3]))) {
  const own = copies.filter((name) => NAME.exec(name)[3] === database);
  const last = NAME.exec(own.at(-1))[2];
  const [list, ...others] = await Promise.all(
    own.filter((name) => NAME.exec(name)[2] === last).map((name) => open(name)),
  );
  if (others.some((other) => !isDeepStrictEqual(other, list)))
    stop("Two different lists have the same number. Stop and look.");
  newestOf.set(database, list);
}
const has = (list, seq) => {
  const number = String(seq).padStart(12, "0");
  return copies.some((name) => {
    const [, , one, database] = NAME.exec(name);
    return database === mark(list) && one === number;
  });
};
if (said.known !== undefined) {
  let known;
  try {
    known = JSON.parse(readFileSync(said.known, "utf8"));
  } catch {
    stop(`Not readable: ${said.known}`);
  }
  if (!isList(known)) stop("The list to compare with is not a list of deletions of this version.");
  const same = newestOf.get(mark(known));
  if (same?.seq === known.seq && !isDeepStrictEqual(same, known))
    stop("Two different lists have the same number. Stop and look.");
  if (!same || known.seq > same.seq) newestOf.set(mark(known), known);
  // Known to have arrived, so it has to be here; otherwise the place did not name everything.
  if (known.confirmed !== null && !has(known, known.confirmed))
    stop(`Copy number ${known.confirmed} had arrived and is not named. The place is not complete.`);
}
for (const list of newestOf.values())
  if (list.confirmed !== null && !has(list, list.confirmed))
    stop(`Copy number ${list.confirmed} had arrived and is not named. The place is not complete.`);

// One line of databases, each restored from the one before, and none of them used after the next began.
const line = [...newestOf.values()].sort((a, b) => a.histories.length - b.histories.length);
const parted = line.some((list, i) => {
  const next = line[i + 1];
  return (
    next !== undefined &&
    (!isDeepStrictEqual(next.histories.slice(0, list.histories.length), list.histories) ||
      next.histories.length === list.histories.length ||
      list.seq > next.began[list.histories.length])
  );
});
let newest = line.at(-1);
if (said.database !== undefined) {
  newest = newestOf.get(said.database) ?? stop(`No list of this database: ${said.database}`);
  if (parted) console.log("Chosen by hand. What only the other database knew is not on this list.");
} else if (parted) {
  for (const list of line)
    console.error(`database ${mark(list)}: newest list number ${list.seq}, from ${list.made_at}`);
  stop(
    "The newest copies come from two databases that both went on after a restore. Stop and look which one was in use (runbook, section 5 E).",
  );
}
const text = `${JSON.stringify(newest)}\n`;
writeFileSync(join(out, "deletions.json"), text, { mode: 0o600 });
console.log(
  `The newest list is number ${newest.seq}, from ${newest.made_at}, of database ${mark(newest)}. Written: deletions.json (sha256 ${createHash("sha256").update(text).digest("hex")})`,
);
