#!/usr/bin/env node
// The newest list of deletions that is outside the database, with every deletion that was noted after it
// (runbook, section 5 E): asks the place which files there are, opens the newest lists and the notes they do
// not know, compares them with a list from somewhere else, and writes deletions.json for
// reconcile-deletions.sh. Reads only; prints no content.
//   RECOVERY_COPY_URL=https://api.backblazeb2.com RECOVERY_READ_TOKEN_ID=… RECOVERY_READ_TOKEN=…
//   RECOVERY_COPY_KEY=… node open-list-copy.mjs <empty-output-dir>
//       --known <deletions.json>   the newest list from GitHub (open.sh), which does not depend on this
//                                  place: it says which database is in use and which copies must be here
//       --nothing-to-compare       there is no such list. Then nobody can say whether the place named
//                                  all its files, and that is a decision, not a default
//       [--database <code>]        only after it stopped at two databases, and you know which one was in use.
//                                  Refused when there is nothing to decide: it never chooses an older list
//       [--expired <code>:<number>]  a copy that had arrived, of a database that another one has followed, and
//                                  that you know to be deleted by the 30-day rule. Never for a database in use
//       [--missing-notes <code>:<how many>]  only after it stopped because notes are missing, and you accept
//                                  that what they say can come back
// RECOVERY_READ_TOKEN (Backblaze: keyID and applicationKey) may list and read the files: the owner's, kept apart
// from the server, whose own key can only add files. Every answer that is not clear stops: a file that could
// not be read, one that has to be there and is not, a name that does not fit its content, two different lists
// under one number, or two databases that both went on after the same backup. The time decides nothing: each
// may know something the other does not. Then nothing is written, and the restored database stays closed.
// It opens the newest copies of each database, not every copy: about the older ones it says nothing.
// A list has to be whole, with the sum the database wrote into it (src/lib/recovery/seal.ts).
// Notes: a list says up to which number it knows the deletions. Every note with a higher one is opened, and
// their numbers have to follow each other without a gap. The last ones of all could be missing without
// anybody noticing: only the lost database knew them. The times it prints say how close the two are.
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
import {
  databaseMark,
  isWholeList,
  isWholeNote,
  listSum,
  open as unseal,
} from "../../src/lib/recovery/seal.ts";

const {
  RECOVERY_COPY_URL: place,
  RECOVERY_READ_TOKEN_ID: tokenId,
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
        "missing-notes": { type: "string", multiple: true },
      },
    });
  } catch (error) {
    return stop(error.message);
  }
};
const { values: said, positionals } = read();
const [out] = positionals;
if (!place || !tokenId || !token || !/^[0-9a-f]{64}$/.test(key ?? "") || !out)
  stop(
    "Settings or folder missing (RECOVERY_COPY_URL, RECOVERY_READ_TOKEN_ID, RECOVERY_READ_TOKEN, RECOVERY_COPY_KEY).",
  );
if ((said.known === undefined) === !said["nothing-to-compare"])
  stop("Say what to compare with: --known <deletions.json>, or --nothing-to-compare.");
const url = place.replace(/\/+$/, "");
mkdirSync(out, { recursive: true });
if (readdirSync(out).length > 0) stop(`Not empty: ${out}`);

const ask = async (address, authorization) => {
  const response = await fetch(address, {
    headers: { authorization },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => stop(`Not reachable: ${error.name}`));
  // Also "not found": the place has just said that the file is there, so this is no empty place.
  if (!response.ok) stop(`Refused: ${response.status}. Which copy is the newest is not known.`);
  return response.text().catch(() => stop("The place gave an answer that cannot be read."));
};
const asJson = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return stop("The place gave an answer that cannot be read.");
  }
};

const signedIn = asJson(
  await ask(
    `${url}/b2api/v4/b2_authorize_account`,
    `Basic ${Buffer.from(`${tokenId}:${token}`).toString("base64")}`,
  ),
);
const { apiUrl, downloadUrl, allowed } = signedIn?.apiInfo?.storageApi ?? {};
const pass = signedIn?.authorizationToken;
if (!apiUrl || !downloadUrl || !pass || allowed?.buckets?.length !== 1)
  stop("This key does not belong to exactly one bucket, or the place gave another answer.");

// Every version of every file, page after page. A rule of the place hides a file after a day: that is a newer
// version called "hide", and what lies under it can still be read by its own number.
const NAME = /^(list|note)-(\d{4})-(\d{12})-([0-9a-f]{12})-[0-9a-f]{12}\.json$/;
const stored = [];
const met = new Set();
for (let from = ""; ;) {
  const page = asJson(
    await ask(
      `${apiUrl}/b2api/v4/b2_list_file_versions?bucketId=${encodeURIComponent(allowed.buckets[0].id)}&maxFileCount=1000${from}`,
      pass,
    ),
  );
  if (
    !Array.isArray(page?.files) ||
    page.files.some((one) => typeof one?.fileName !== "string" || typeof one.fileId !== "string")
  )
    stop("The place gave an answer that cannot be read.");
  const before = met.size;
  for (const { fileName, fileId, action, contentSha1 } of page.files) {
    if (met.has(fileId)) continue;
    met.add(fileId);
    if (action === "hide") continue;
    if (action !== "upload") stop(`Something else than a file is in this place: ${action}`);
    const parts = NAME.exec(fileName);
    if (!parts) stop("There are files with other names in this place.");
    const [, kind, histories, seq, database] = parts;
    stored.push({ name: fileName, id: fileId, sha1: contentSha1, kind, histories, seq, database });
  }
  if (page.nextFileName === null) break;
  if (typeof page.nextFileName !== "string" || typeof page.nextFileId !== "string")
    stop("The place gave an answer that cannot be read.");
  if (met.size === before)
    stop("The place names the same files again and again. Whether there are more is not known.");
  from = `&startFileName=${encodeURIComponent(page.nextFileName)}&startFileId=${encodeURIComponent(page.nextFileId)}`;
}
const byNumber = (a, b) => Number(a.seq) - Number(b.seq);
const copies = stored.filter(({ kind }) => kind === "list").sort(byNumber);
const notes = stored.filter(({ kind }) => kind === "note").sort(byNumber);
if (copies.length === 0 && (notes.length === 0 || said.known === undefined))
  stop("No copy found, or this key may not list the files.");

const mark = (list) => databaseMark(list.histories);
const load = async ({ name, id, sha1, kind, histories, seq, database }) => {
  const text = await ask(
    `${downloadUrl}/b2api/v4/b2_download_file_by_id?fileId=${encodeURIComponent(id)}`,
    pass,
  );
  if (createHash("sha1").update(text).digest("hex") !== sha1)
    stop(`Not what was stored there: ${name}`);
  const copy = asJson(text);
  if (copy?.format !== `gauruh-sealed-${kind}` || copy.version !== (kind === "list" ? 2 : 1))
    stop(`Not a sealed ${kind}: ${name}`);
  if (copy.seq !== Number(seq) || typeof copy.made_at !== "string")
    stop(`The name and the content do not fit: ${name}`);
  let content;
  try {
    content = unseal(copy, key);
  } catch {
    stop("The copy cannot be opened: another key, or it was changed.");
  }
  if (
    !(kind === "list" ? isWholeList : isWholeNote)(content) ||
    content.seq !== copy.seq ||
    content.made_at !== copy.made_at
  )
    stop(`Not a whole ${kind === "list" ? "list" : "note"} of deletions of this version: ${name}`);
  if (content.histories.length !== Number(histories) || mark(content) !== database)
    stop(`The name and the content do not fit: ${name}`);
  return content;
};

// The newest list of each database: every file that has its highest number has to say the same.
const newestOf = new Map();
for (const database of new Set(copies.map((one) => one.database))) {
  const own = copies.filter((one) => one.database === database);
  const last = own.at(-1).seq;
  const [list, ...others] = await Promise.all(own.filter((one) => one.seq === last).map(load));
  if (others.some((other) => !isDeepStrictEqual(other, list)))
    stop("Two different lists have the same number. Stop and look.");
  newestOf.set(database, list);
}
// Whose copies that had arrived have to be here.
const needed = [...newestOf.values()];
const has = (list, seq) =>
  copies.some((one) => one.database === mark(list) && Number(one.seq) === seq);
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

// What was deleted after that list. From its own database, from those it goes back to, and from one that was
// restored from it and lost before it had written a list. The notes of another one that went on are left out
// only after somebody has said which database was in use.
const startsWith = (long, short) => isDeepStrictEqual(long.slice(0, short.length), short);
const added = new Map();
let latest = "";
for (const database of new Set(notes.map((one) => one.database))) {
  const own = newestOf.get(database);
  const listed = own?.numbered ?? 0;
  const opened = [];
  // A few at a time: after a long trouble with the lists there may be many.
  const open = notes.filter((one) => one.database === database && Number(one.seq) > listed);
  for (let at = 0; at < open.length; at += 8)
    opened.push(...(await Promise.all(open.slice(at, at + 8).map(load))));
  if (opened.length === 0) continue;
  const { histories } = opened[0];
  if (!startsWith(newest.histories, histories) && !startsWith(histories, newest.histories)) {
    if (said.database === undefined)
      stop(
        `There are notes of another database, ${database}, that went on. Stop and look which one was in use (runbook, section 5 E).`,
      );
    console.log(
      `Left out: ${opened.length} note(s) of database ${database}, which was not in use.`,
    );
    continue;
  }
  // An earlier database whose lists have ended after their 30 days: the later ones took over what it knew, so
  // only what is still here is counted.
  const earlier = !own && histories.length < newest.histories.length;
  const known = earlier ? opened[0].records[0][0] - 1 : listed;
  if (!own && !earlier)
    console.log(
      `Database ${database} has notes and no list: it was lost right after it had opened. Only its deletions are known.`,
    );
  const numbers = new Set();
  for (const note of opened) {
    if (Date.parse(note.made_at) > (Date.parse(latest) || 0)) latest = note.made_at;
    for (const [number, kind, id, at] of note.records) {
      if (number <= known) continue;
      numbers.add(number);
      added.set(`${kind} ${id}`, [kind, id, at]);
    }
  }
  const missing = Math.max(...numbers) - known - numbers.size;
  if (missing > 0) {
    if (!said["missing-notes"]?.includes(`${database}:${missing}`))
      stop(
        `${missing} deletion(s) of database ${database} are on no list and in no note, although later ones are. The place is not complete. If you accept that they can come back: --missing-notes ${database}:${missing}`,
      );
    console.log(
      `Accepted: ${missing} deletion(s) of database ${database} are not known and can come back.`,
    );
  }
}
for (const [kind, id] of newest.records) added.delete(`${kind} ${id}`);
if (added.size > 0) {
  newest = { ...newest, records: [...newest.records, ...added.values()] };
  newest.sum = listSum(newest);
  if (!isWholeList(newest)) stop("The list with the notes would not be whole.");
}
const text = `${JSON.stringify(newest)}\n`;
writeFileSync(join(out, "deletions.json"), text, { mode: 0o600 });
console.log(
  `The newest list is number ${newest.seq}, from ${newest.made_at}, of database ${mark(newest)}. Written: deletions.json (sha256 ${createHash("sha256").update(text).digest("hex")})`,
);
console.log(
  added.size > 0
    ? `Added from notes: ${added.size} deletion(s) that this list did not know yet, the last note from ${latest}.`
    : "No note says more than this list.",
);
// The words of the policies lie beside the list from GitHub; a restore may need them (reconcile-deletions.sh).
const words = said.known === undefined ? "" : join(dirname(said.known), "policies.json");
if (existsSync(words)) copyFileSync(words, join(out, "policies.json"));
console.log(
  `Opened and compared: the newest copies of ${newestOf.size} database(s), of ${copies.length} list(s) and ${notes.length} note(s). The older ones were not opened.`,
);
