#!/usr/bin/env node
// The newest list of deletions that is outside the database (runbook, section 5 E): asks the place which
// copies there are, opens the newest ones, compares them with a list from somewhere else, and writes
// deletions.json for reconcile-deletions.sh. Reads only; prints no content.
//   RECOVERY_COPY_URL=… RECOVERY_READ_TOKEN=… RECOVERY_COPY_KEY=… node open-list-copy.mjs <empty-output-dir>
//       --known <deletions.json>   the newest list from GitHub (open.sh), which does not depend on this
//                                  place: it says which database is in use and which copies must be here
//       --nothing-to-compare       there is no such list. Then nobody can say whether the place named
//                                  all its files, and that is a decision, not a default
//       [--database <code>]        only after it stopped at two databases, and you know which one was in use.
//                                  Refused when there is nothing to decide: it never chooses an older list
//       [--expired <code>:<number>]  a copy that had arrived, of a database that another one has followed, and
//                                  that you know to be deleted by the 30-day rule. Never for a database in use
// RECOVERY_READ_TOKEN may list and read the files: the owner's, kept apart from the server, whose own token
// can only add files. Every answer that is not clear stops: a copy that could not be read, one that has to be
// there and is not, a name that does not fit its content, two different lists under one number, or two
// databases that both went on after the same backup. The time decides nothing: each may know something the
// other does not. Then nothing is written, and the restored database stays closed.
// It opens the newest copies of each database, not every copy: about the older ones it says nothing.
// A list has to be whole, with the sum the database wrote into it (src/lib/recovery/seal.ts).
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { databaseMark, isWholeList, openList } from "../../src/lib/recovery/seal.ts";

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
        expired: { type: "string", multiple: true },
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

const mark = (list) => databaseMark(list.histories);
const open = async (name) => {
  const copy = await ask(`${url}/${name}`);
  const [, histories, seq, database] = NAME.exec(name);
  if (copy?.format !== "gauruh-sealed-list" || copy.version !== 2)
    stop(`Not a sealed list: ${name}`);
  if (copy.seq !== Number(seq) || typeof copy.made_at !== "string")
    stop(`The name and the content do not fit: ${name}`);
  let list;
  try {
    list = openList(copy, key);
  } catch {
    stop("The copy cannot be opened: another key, or it was changed.");
  }
  if (!isWholeList(list) || list.seq !== copy.seq || list.made_at !== copy.made_at)
    stop(`Not a whole list of deletions of this version: ${name}`);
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
// Whose copies that had arrived have to be here.
const needed = [...newestOf.values()];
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
  if (!isWholeList(known))
    stop("The list to compare with is not a whole list of deletions of this version.");
  const same = newestOf.get(mark(known));
  if (same?.seq === known.seq && !isDeepStrictEqual(same, known))
    stop("Two different lists have the same number. Stop and look.");
  if (!same || known.seq > same.seq) newestOf.set(mark(known), known);
  needed.push(known);
}

// One database follows another when it was restored from it and the other wrote no list after that. What the
// followed one knew is in the next one's list, too. More than one that nobody follows: both went on.
const lists = [...newestOf.values()];
const follows = (next, list) =>
  next.histories.length > list.histories.length &&
  isDeepStrictEqual(next.histories.slice(0, list.histories.length), list.histories) &&
  list.seq <= next.began[list.histories.length];
const last = lists.filter((list) => !lists.some((next) => follows(next, list)));

// Known to have arrived, so it has to be here; otherwise the place did not name everything. The place deletes
// a copy after 30 days. A database in use sends one every day, so its newest is never that old; for one that
// another has followed it is normal, and decides nothing: the later list is taken in any case.
const DAY = 86_400_000;
const expired = new Set(said.expired);
for (const list of needed) {
  if (list.confirmed === null || has(list, list.confirmed)) continue;
  const copy = `${mark(list)}:${list.confirmed}`;
  const followed = lists.some((next) => follows(next, list));
  if (followed && Date.now() - Date.parse(list.made_at) > 30 * DAY)
    console.log(
      `Copy ${copy} is not there any more: older than 30 days, and a later database followed.`,
    );
  else if (followed && expired.has(copy))
    console.log(`Copy ${copy} is not there; you said that it was deleted after its 30 days.`);
  else
    stop(
      `Copy number ${list.confirmed} had arrived and is not named. The place is not complete.${followed ? ` A later database followed this one. If you know that the copy was deleted after its 30 days: --expired ${copy}` : ""}`,
    );
}

let [newest] = last;
if (last.length > 1) {
  for (const list of last)
    console.error(`database ${mark(list)}: newest list number ${list.seq}, from ${list.made_at}`);
  if (said.database === undefined)
    stop(
      "The newest copies come from two databases that both went on after a restore. Stop and look which one was in use (runbook, section 5 E).",
    );
  newest = last.find((list) => mark(list) === said.database);
  if (!newest) stop(`None of these databases: ${said.database}`);
  console.log("Chosen by hand. What only the other database knew is not on this list.");
} else if (said.database !== undefined) {
  stop(
    `There is nothing to decide: database ${mark(newest)} followed all others, and its newest list is number ${newest.seq}. Run this without --database.`,
  );
}
const text = `${JSON.stringify(newest)}\n`;
writeFileSync(join(out, "deletions.json"), text, { mode: 0o600 });
console.log(
  `The newest list is number ${newest.seq}, from ${newest.made_at}, of database ${mark(newest)}. Written: deletions.json (sha256 ${createHash("sha256").update(text).digest("hex")})`,
);
// The words of the policies lie beside the list from GitHub; a restore may need them (reconcile-deletions.sh).
const words = said.known === undefined ? "" : join(dirname(said.known), "policies.json");
if (existsSync(words)) copyFileSync(words, join(out, "policies.json"));
console.log(
  `Opened and compared: the newest copies of ${newestOf.size} database(s), of ${copies.length} file(s). The older ones were not opened.`,
);
