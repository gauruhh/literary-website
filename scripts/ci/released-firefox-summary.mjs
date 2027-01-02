#!/usr/bin/env node
// What the investigation with an ordinary Firefox found (e2e-firefox/), as one table: how many attempts
// of each journey went well, crashed or failed otherwise, and where. It judges nothing: the tests have
// already failed on every crash. An incomplete run is an error here, so it cannot pass for a clean one.
//   released-firefox-summary.mjs <attempts.jsonl> <expected attempts per line>
import { existsSync, readFileSync } from "node:fs";

const [file, each] = process.argv.slice(2);
const rows = existsSync(file)
  ? readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line))
  : [];
const groups = Map.groupBy(rows, (row) => `${row.journey}|${row.way}`);
const count = (list, result) => list.filter((row) => row.result === result).length;
console.log("## Ordinary Firefox: every attempt\n");
console.log(
  `Versions seen: ${[...new Set(rows.map((row) => row.version))].join(", ") || "none"}\n`,
);
console.log("| Journey | Way | ok | crash | other fault | Where it stopped |");
console.log("|---|---|---|---|---|---|");
for (const [key, list] of groups) {
  const [journey, way] = key.split("|");
  const where = [...new Set(list.filter((row) => row.result !== "ok").map((row) => row.step))];
  console.log(
    `| ${journey} | ${way} | ${count(list, "ok")} | ${count(list, "crash")} | ${count(list, "fault")} | ${where.join("; ")} |`,
  );
}
const complete = groups.size === 25 && [...groups.values()].every((l) => l.length === Number(each));
console.log(
  `\n${rows.length} attempts, ${count(rows, "crash")} crashes, ${count(rows, "fault")} other faults. ${complete ? "Complete." : "NOT COMPLETE: this says nothing about what is missing."}`,
);
if (!complete) process.exit(1);
