#!/usr/bin/env node
// The newest copy of the list of deletions that the site keeps outside its database (runbook, section
// 5 E): fetches the copies of the last 30 days, takes the newest one, opens it and writes deletions.json
// for reconcile-deletions.sh. Reads only; prints no content.
//   RECOVERY_COPY_URL=… RECOVERY_COPY_TOKEN=… RECOVERY_COPY_KEY=… node open-list-copy.mjs <empty-output-dir>
import { createDecipheriv } from "node:crypto";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const { RECOVERY_COPY_URL: url, RECOVERY_COPY_TOKEN: token, RECOVERY_COPY_KEY: key } = process.env;
const out = process.argv[2];
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
if (!url || !token || !/^[0-9a-f]{64}$/.test(key ?? "") || !out)
  stop("Settings or folder missing.");
mkdirSync(out, { recursive: true });
if (readdirSync(out).length > 0) stop(`Not empty: ${out}`);

let newest = null;
for (let day = 0; day < 30; day++) {
  const file = `list-${String(day).padStart(2, "0")}.json`;
  const response = await fetch(`${url.replace(/\/+$/, "")}/${file}`, {
    headers: { authorization: `Bearer ${token}`, apikey: token },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  }).catch((error) => stop(`Not reachable: ${error.name}`));
  // Supabase Storage answers 400 for a file that is not there.
  if (response.status === 404 || response.status === 400) continue;
  if (!response.ok) stop(`Refused: ${response.status}`);
  const copy = await response.json();
  if (copy.format !== "gauruh-sealed-list" || copy.version !== 1)
    stop(`Not a sealed list: ${file}`);
  if (!newest || Date.parse(copy.made_at) > Date.parse(newest.made_at)) newest = copy;
}
if (!newest) stop("No copy found.");
const from = (value) => Buffer.from(value, "base64");
const decipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), from(newest.iv));
decipher.setAAD(Buffer.from(newest.made_at));
decipher.setAuthTag(from(newest.tag));
let text;
try {
  text = Buffer.concat([decipher.update(from(newest.data)), decipher.final()]).toString("utf8");
} catch {
  stop("The copy cannot be opened: another key, or it was changed.");
}
const list = JSON.parse(text);
if (list.format !== "gauruh-deletions" || list.made_at !== newest.made_at)
  stop("Not a list of deletions.");
// One line with a space after each colon, as the database writes it.
const spaced = (value) =>
  Array.isArray(value)
    ? `[${value.map(spaced).join(", ")}]`
    : value !== null && typeof value === "object"
      ? `{${Object.entries(value)
          .map(([name, one]) => `${JSON.stringify(name)}: ${spaced(one)}`)
          .join(", ")}}`
      : JSON.stringify(value);
writeFileSync(join(out, "deletions.json"), `${spaced(list)}\n`, { mode: 0o600 });
console.log(`The newest copy is from ${newest.made_at}. Written: deletions.json`);
