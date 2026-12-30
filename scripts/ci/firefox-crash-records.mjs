#!/usr/bin/env node
// While the ordinary Firefox is driven by the test tool, its crash records lie in a throwaway profile
// that is deleted when the browser closes. This copies them out as they appear, and prints the few
// fields that say what kind of crash it was. Nothing is sent to Mozilla.
//   firefox-crash-records.mjs <folder>      runs until it is stopped
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const FIELDS = ["Version", "BuildID", "ReleaseChannel", "ProcessType", "MozCrashReason", "URL"];
const kept = new Set();
let running = true;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => (running = false));
const look = () => {
  for (const profile of readdirSync(tmpdir()).filter((name) => name.startsWith("playwright_"))) {
    for (const place of ["minidumps", "crashes"]) {
      const folder = join(tmpdir(), profile, place);
      if (!existsSync(folder)) continue;
      for (const name of readdirSync(folder)) {
        if (!/\.(dmp|extra)$/.test(name) || kept.has(name)) continue;
        copyFileSync(join(folder, name), join(out, name));
        // Only once it is copied: a file that is still being written is tried again.
        kept.add(name);
        if (!name.endsWith(".extra")) continue;
        const record = JSON.parse(readFileSync(join(out, name), "utf8"));
        const said = FIELDS.filter((field) => record[field] !== undefined);
        console.log(
          `CRASH RECORD ${said.map((field) => `${field}=${String(record[field]).slice(0, 200)}`).join(" · ")}`,
        );
      }
    }
  }
};
while (running) {
  try {
    look();
  } catch {
    // The profile went while it was read, or the record is not complete yet: the next look decides.
  }
  await new Promise((done) => setTimeout(done, 100));
}
console.log(`${kept.size} crash file(s) kept`);
