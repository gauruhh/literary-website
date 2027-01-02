#!/usr/bin/env node
// The newest list of deletions that is outside the database, with every deletion that was noted after it
// (runbook, section 5 E): asks the place which files there are, opens the newest lists and the notes they do
// not know, compares them with a list from somewhere else, and writes deletions.json for
// reconcile-deletions.sh. Reads only; prints no content.
//   RECOVERY_COPY_URL=https://api.backblazeb2.com RECOVERY_COPY_BUCKET=… RECOVERY_READ_TOKEN_ID=…
//   RECOVERY_READ_TOKEN=… RECOVERY_COPY_KEY=… node open-list-copy.mjs <empty-output-dir>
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
//       [--missing-list <code>:<number>]  only after it stopped because a list that this database had given out, or
//                                  with which it began, is not here, and you accept that what it said is not known
//       [--unread-notes <code>:<how many>]  only after it stopped because notes cannot be read whose deletions are on
//                                  the list, and you accept that they may have spoken of a newer list
// RECOVERY_READ_TOKEN (Backblaze: keyID and applicationKey) may list and read the files: the owner's, kept apart
// from the server, whose own key can only add files. Every answer that is not clear stops: a file that could
// not be read, one that has to be there and is not, a name that does not fit its content, two different lists
// under one number, or two databases that both went on after the same backup. The time decides nothing: each
// may know something the other does not. Then nothing is written, and the restored database stays closed.
// It opens the newest copies of each database, not every copy: about the older ones it says nothing.
// A list has to be whole, with the sum the database wrote into it (src/lib/recovery/seal.ts).
// Notes: a list says up to which number it knows the deletions. Those with a higher one are added, and
// their numbers have to follow each other without a gap. The last ones of all could be missing without
// anybody noticing: only the lost database knew them. The times it prints say how close the two are.
// A database may have left notes and no list. It counts like the others: whatever comes from two databases that both
// went on is never put together (fifth independent review, 1 January 2027, finding 3).
// That a note names a list does not say what was on it: only a list that was opened counts as here. And what an earlier
// database knew is judged by its lists from before the restore, never by what it wrote when it went on beside the
// chosen one (sixth independent review, 2 January 2027, R2 and R3).
// Every note is opened, also one whose deletions the list knows: a note that was sent again has an old deletion and the
// number of the newest list of that moment, and may be all that is left of that list. Which deletions are added and
// which lists were given out are two questions (independent review after the seventh push, 2 January 2027, S7-1).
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
  RECOVERY_COPY_BUCKET: bucket,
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
        "missing-list": { type: "string", multiple: true },
        "unread-notes": { type: "string", multiple: true },
      },
    });
  } catch (error) {
    return stop(error.message);
  }
};
const { values: said, positionals } = read();
const [out] = positionals;
if (!place || !bucket || !tokenId || !token || !/^[0-9a-f]{64}$/.test(key ?? "") || !out)
  stop(
    "Settings or folder missing (RECOVERY_COPY_URL, RECOVERY_COPY_BUCKET, RECOVERY_READ_TOKEN_ID, RECOVERY_READ_TOKEN, RECOVERY_COPY_KEY).",
  );
if ((said.known === undefined) === !said["nothing-to-compare"])
  stop("Say what to compare with: --known <deletions.json>, or --nothing-to-compare.");
const url = place.replace(/\/+$/, "");
mkdirSync(out, { recursive: true });
if (readdirSync(out).length > 0) stop(`Not empty: ${out}`);

const ask = async (address, authorization, fail = stop) => {
  const response = await fetch(address, {
    headers: { authorization },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => fail(`Not reachable: ${error.name}`));
  // Also "not found": the place has just said that the file is there, so this is no empty place.
  if (!response.ok) fail(`Refused: ${response.status}. Which copy is the newest is not known.`);
  return response.text().catch(() => fail("The place gave an answer that cannot be read."));
};
const asJson = (text, fail = stop) => {
  try {
    return JSON.parse(text);
  } catch {
    return fail("The place gave an answer that cannot be read.");
  }
};

const signedIn = asJson(
  await ask(
    `${url}/b2api/v4/b2_authorize_account`,
    `Basic ${Buffer.from(`${tokenId}:${token}`).toString("base64")}`,
  ),
);
const { apiUrl, downloadUrl, s3ApiUrl, allowed } = signedIn?.apiInfo?.storageApi ?? {};
const pass = signedIn?.authorizationToken;
if (!apiUrl || !downloadUrl || !pass || allowed?.buckets?.length !== 1)
  stop("This key does not belong to exactly one bucket, or the place gave another answer.");
// A key for another place would show old or foreign copies, or none, as if that were all there is.
if (allowed.buckets[0].id !== bucket)
  stop("This key belongs to another bucket than RECOVERY_COPY_BUCKET.");
if (!/^https:\/\/s3\.eu-central-\d+\.backblazeb2\.com$/.test(s3ApiUrl ?? ""))
  stop("This bucket is not in the region EU Central.");

// Every version of every file, page after page. A rule of the place hides a file after a day: that is a newer
// version called "hide", and what lies under it can still be read by its own number.
const NAME = /^(list|note)-(\d{4})-(\d{12})-([0-9a-f]{12})-[0-9a-f]{12}\.json$/;
const stored = [];
const met = new Set();
for (let from = ""; ;) {
  const page = asJson(
    await ask(
      `${apiUrl}/b2api/v4/b2_list_file_versions?bucketId=${encodeURIComponent(bucket)}&maxFileCount=1000${from}`,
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
// `fail` ends this one, like stop.
const load = async ({ name, id, sha1, kind, histories, seq, database }, fail = stop) => {
  const text = await ask(
    `${downloadUrl}/b2api/v4/b2_download_file_by_id?fileId=${encodeURIComponent(id)}`,
    pass,
    fail,
  );
  if (createHash("sha1").update(text).digest("hex") !== sha1)
    fail(`Not what was stored there: ${name}`);
  const copy = asJson(text, fail);
  if (copy?.format !== `gauruh-sealed-${kind}` || copy.version !== (kind === "list" ? 2 : 1))
    fail(`Not a sealed ${kind}: ${name}`);
  if (copy.seq !== Number(seq) || typeof copy.made_at !== "string")
    fail(`The name and the content do not fit: ${name}`);
  let content;
  try {
    content = unseal(copy, key);
  } catch {
    fail("The copy cannot be opened: another key, or it was changed.");
  }
  if (
    !(kind === "list" ? isWholeList : isWholeNote)(content) ||
    content.seq !== copy.seq ||
    content.made_at !== copy.made_at
  )
    fail(`Not a whole ${kind === "list" ? "list" : "note"} of deletions of this version: ${name}`);
  if (content.histories.length !== Number(histories) || mark(content) !== database)
    fail(`The name and the content do not fit: ${name}`);
  return content;
};

// The newest list of each database: every file that has its highest number has to say the same.
const newestOf = new Map();
for (const database of new Set(copies.map((one) => one.database))) {
  const own = copies.filter((one) => one.database === database);
  const last = own.at(-1).seq;
  const [list, ...others] = await Promise.all(
    own.filter((one) => one.seq === last).map((one) => load(one)),
  );
  if (others.some((other) => !isDeepStrictEqual(other, list)))
    stop("Two different lists have the same number. Stop and look.");
  newestOf.set(database, list);
}
// Whose copies that had arrived have to be here.
const needed = [...newestOf.values()];
let known;
const has = (list, seq) =>
  copies.some((one) => one.database === mark(list) && Number(one.seq) === seq);
if (said.known !== undefined) {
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

// What the notes say, each opened once, a few at a time: after a long trouble with the lists there may be many. One
// that cannot be read says nothing: the reason is kept, and whoever needs that note stops with it.
const openedNotes = new Map();
const unread = new Map();
for (let at = 0; at < notes.length; at += 8)
  await Promise.all(
    notes.slice(at, at + 8).map((one) =>
      load(one, (why) => {
        throw new Error(why);
      }).then(
        (note) => openedNotes.set(one.id, note),
        (error) => unread.set(one.id, error.message),
      ),
    ),
  );
// Every note about something that a list up to this number does not know. Each of them is needed.
const notesOf = (database, above) => {
  const own = notes.filter((one) => one.database === database && Number(one.seq) > above);
  for (const { id } of own) if (unread.has(id)) stop(unread.get(id));
  return own.map(({ id }) => openedNotes.get(id));
};
// One number is one deletion. The same one twice is a note that was sent again.
const agreed = (database, began, own) => {
  const said = new Map();
  for (const note of own) {
    if (!isDeepStrictEqual(note.began, began))
      stop(`Database ${database} says two different things about where it began. Stop and look.`);
    for (const [number, ...what] of note.records) {
      if (said.has(number) && !isDeepStrictEqual(said.get(number), what))
        stop(
          `Two notes of database ${database} say different things under number ${number}. Stop and look.`,
        );
      said.set(number, what);
    }
  }
};
// Everything there is of each database: its newest list, if there is one, and the notes about what this list does not
// know. `last` is the highest number it has given to a list, as far as anything here says: also a note whose deletions
// are on the list.
const databases = new Map();
let doubts = "";
for (const database of new Set([...newestOf.keys(), ...notes.map((one) => one.database)])) {
  const list = newestOf.get(database);
  const own = notesOf(database, list?.numbered ?? 0);
  if (!list && own.length === 0) continue;
  const { histories, began } = list ?? own[0];
  const stored = notes.filter((one) => one.database === database);
  const everyNote = stored.flatMap(({ id }) => openedNotes.get(id) ?? []);
  agreed(database, began, everyNote);
  const last = Math.max(list?.seq ?? 0, ...everyNote.map((note) => note.lists));
  databases.set(database, { database, list, notes: own, histories, began, last });
  const silent = stored.filter(({ id }) => unread.has(id));
  if (silent.length === 0) continue;
  if (said["unread-notes"]?.includes(`${database}:${silent.length}`)) {
    console.log(
      `Accepted: ${silent.length} note(s) of database ${database} cannot be read. Whether they spoke of a newer list is not known.`,
    );
    continue;
  }
  for (const { name, id } of silent) console.error(`${name}: ${unread.get(id)}`);
  doubts += `${silent.length} note(s) of database ${database} cannot be read. Their deletions are on its list, but they may say that a newer list was given out. Try again, and look at the place. If you accept that this is not known: --unread-notes ${database}:${silent.length}\n`;
}
if (doubts) stop(doubts.trimEnd());

// One database follows another when it was restored from it and the other gave no list a number after that. What the
// followed one knew is in the next one's list, too. More than one that nobody follows: both went on. A database
// that has left only notes counts like one with a list: its notes say the same about where it came from.
const comesFrom = (next, one) =>
  next.histories.length > one.histories.length &&
  isDeepStrictEqual(next.histories.slice(0, one.histories.length), one.histories);
const follows = (next, one) =>
  comesFrom(next, one) && (one.last ?? one.seq) <= next.began[one.histories.length];
const all = [...databases.values()];
const last = all.filter((one) => !all.some((next) => follows(next, one)));
const lists = [...newestOf.values()];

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

let [chosen] = last;
if (last.length > 1) {
  for (const { database, list, notes: own, last: given } of last)
    console.error(
      `database ${database}: ${list ? `newest list number ${list.seq}, from ${list.made_at}` : "no list"}, ${own.length} note(s) after it${own.length > 0 ? `, the last from ${own.at(-1).made_at}` : ""}${list && given > list.seq ? `; a note says that it had given out list number ${given}` : ""}`,
    );
  // Nobody here can know when the one in use was restored, only from which list on it knows nothing of the other.
  if (last.some((one) => last.some((next) => comesFrom(next, one))))
    console.error(
      "One of them comes from the other. If you choose the later one, it also gets what the earlier one had noted before its next list: whether that was before or after the restore is not known, and a reader wanted it gone.",
    );
  if (said.database === undefined)
    stop(
      "The newest copies come from two databases that both went on after a restore. Stop and look which one was in use (runbook, section 5 E).",
    );
  chosen = last.find(({ database }) => database === said.database);
  if (!chosen) stop(`None of these databases: ${said.database}`);
  console.log(
    "Chosen by hand. What only the other database knew is not on this list, except what is counted below as taken, too.",
  );
} else if (said.database !== undefined) {
  stop(
    `There is nothing to decide: database ${chosen.database} followed all others${chosen.list ? `, and its newest list is number ${chosen.list.seq}` : ""}. Run this without --database.`,
  );
}

// The list to begin with: its own, or, if it was lost before it had written one, the newest of the database it was
// restored from, from before that.
const before = async ({ database, list, last: highest }, bound) => {
  if (highest <= bound) return list;
  const own = copies.filter((one) => one.database === database && Number(one.seq) <= bound);
  const older = own.filter((one) => one.seq === own.at(-1).seq);
  const there = await Promise.all(older.map((one) => load(one)));
  // The one from GitHub and the newest one count as well, also when the place has others.
  for (const one of [list, known])
    if (one && mark(one) === database && one.seq <= bound) there.push(one);
  const highestThere = Math.max(...there.map(({ seq }) => seq));
  const [found, ...others] = there.filter(({ seq }) => seq === highestThere);
  if (others.some((other) => !isDeepStrictEqual(other, found)))
    stop("Two different lists have the same number. Stop and look.");
  return found;
};
const line = all
  .filter((one) => comesFrom(chosen, one))
  .sort((a, b) => b.histories.length - a.histories.length);
let newest = chosen.list;
for (const one of line) {
  if (newest) break;
  newest = await before(one, chosen.began[one.histories.length]);
  if (!newest && one.list)
    stop(
      `Database ${chosen.database} has no list, and none of database ${one.database} from before it is here.`,
    );
}
if (!newest) stop(`Database ${chosen.database} has no list, and no database before it has one.`);
if (!chosen.list)
  console.log(
    `Database ${chosen.database} has notes and no list: it was lost right after it had opened. Only its deletions are known.`,
  );
// The highest list this database knew of: the one it began with, or the last one it gave out, as its notes say. That
// one has to be here. What a note says about its number is no content.
const start = chosen.began.at(-1);
const needs = Math.max(start, chosen.last);
const lost = newest.seq < needs;
if (lost) {
  if (!said["missing-list"]?.includes(`${chosen.database}:${needs}`))
    stop(
      `Database ${chosen.database} ${needs === start ? "began with" : "had given out"} list number ${needs}, and the newest one here is number ${newest.seq}. Either the place is not complete, or that list never arrived. If you have a newer list, use --known. If you accept that what it said is not known: --missing-list ${chosen.database}:${needs}`,
    );
  console.log(`Accepted: list number ${needs} is not here.`);
}

// What was deleted after that list: in the database itself and in those it goes back to, until it went its own
// way. The notes of another one that went on are left out, after somebody has said which one was in use.
const added = new Map();
let latest = "";
const onIt = new Set(newest.records.map(([kind, id]) => `${kind} ${id}`));
let numbered = newest.numbered;
for (const one of [chosen, ...line]) {
  const { database, histories, began } = one;
  const bound = one === chosen ? Infinity : chosen.began[histories.length];
  // An earlier database: its newest list from before the restore. A later one is about a time that the chosen one
  // does not come from.
  const own = one === chosen ? one.list : await before(one, bound);
  const above = notesOf(database, own?.numbered ?? 0);
  agreed(database, began, above);
  const opened = above.filter(({ lists: at }) => at <= bound);
  if (above.length > opened.length)
    console.log(
      `Left out: ${above.length - opened.length} note(s) of database ${database} from after its list number ${bound}, when it went on beside the chosen one.`,
    );
  if (opened.length === 0) continue;
  const highest = Math.max(...opened.map(({ seq }) => seq));
  // A number below one that was given before that list was given before it, too, whichever note still says it.
  const records = above.flatMap((note) => note.records).filter(([number]) => number <= highest);
  // An earlier database that had lists, which have ended after their 30 days: the later ones took over what it
  // knew, so only what is still here is counted.
  const hadLists = one !== chosen && bound > began.at(-1);
  const known =
    own?.numbered ?? (hadLists ? Math.min(...records.map(([number]) => number)) - 1 : 0);
  const numbers = new Set();
  for (const note of opened)
    if (Date.parse(note.made_at) > (Date.parse(latest) || 0)) latest = note.made_at;
  for (const [number, kind, id, at] of records) {
    if (number <= known) continue;
    numbers.add(number);
    if (!onIt.has(`${kind} ${id}`)) added.set(`${kind} ${id}`, [kind, id, at]);
  }
  if (numbers.size === 0) continue;
  if (one === chosen) numbered = highest;
  else if (!follows(chosen, one))
    console.log(
      `Taken, too: ${numbers.size} deletion(s) that database ${database} had noted after its list number ${own?.seq ?? "(none here)"} and before the next one. Whether that was before or after the restore is not known.`,
    );
  const missing = highest - known - numbers.size;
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
for (const { database, notes: own } of all)
  if (
    own.length > 0 &&
    database !== chosen.database &&
    !line.some((one) => one.database === database)
  )
    console.log(`Left out: ${own.length} note(s) of database ${database}, which was not in use.`);
const from = `The newest list is number ${newest.seq}, from ${newest.made_at}, of database ${mark(newest)}.`;
if (added.size > 0 || !chosen.list || chosen.last > newest.seq) {
  // In one order, whatever order the files have, so the same files always give the same list. It carries the name of
  // the database it is about, also when that one had written no list: whoever is restored with it follows that
  // database, and its notes are not taken for those of a stranger later on.
  newest = {
    ...newest,
    histories: chosen.histories,
    began: chosen.began,
    seq: Math.max(newest.seq, chosen.last, chosen.began.at(-1)),
    ...(numbered === undefined ? {} : { numbered }),
    records: [...newest.records, ...[...added.values()].sort((a, b) => (`${a}` < `${b}` ? -1 : 1))],
  };
  newest.sum = listSum(newest);
  if (!isWholeList(newest)) stop("The list with the notes would not be whole.");
}
const text = `${JSON.stringify(newest)}\n`;
writeFileSync(join(out, "deletions.json"), text, { mode: 0o600 });
console.log(
  `${from} Written: deletions.json (sha256 ${createHash("sha256").update(text).digest("hex")})`,
);
console.log(
  added.size > 0
    ? `Added from notes: ${added.size} deletion(s) that this list did not know yet, the last note from ${latest}.`
    : lost
      ? `No deletion had to be added. What list number ${needs} said is not known.`
      : unread.size > 0
        ? "No note that can be read says more than this list."
        : "No note says more than this list.",
);
// The words of the policies lie beside the list from GitHub; a restore may need them (reconcile-deletions.sh).
const words = said.known === undefined ? "" : join(dirname(said.known), "policies.json");
if (existsSync(words)) copyFileSync(words, join(out, "policies.json"));
console.log(
  `Opened and compared: ${openedNotes.size} of ${notes.length} note(s), and the newest copies of ${newestOf.size} database(s), of ${copies.length} list(s). The older ones were not opened.`,
);
