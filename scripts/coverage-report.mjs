// Coverage report against the TESTING.md target (section 1): >= 80% lines for src/lib/** and
// src/features/**/{schema,actions}.ts. Reads coverage/coverage-summary.json (per-file totals from
// the v8 provider) and prints, for the requirement's scope and for all of src/, the
// statements, branches, functions and lines covered. Writes the same table to the GitHub job
// summary when there is one. It never changes the files counted or the target. It fails (exit 1)
// when lines in the requirement's scope are below the target, or when nothing in that scope was
// measured (owner, 2026-12-14). Statements, branches and functions are reported, not enforced.
import { appendFileSync, readFileSync } from "node:fs";
import { relative } from "node:path";

const TARGET = 80;
// Per-file totals exactly as the provider computes them (Istanbul's standard definitions).
const data = JSON.parse(readFileSync("coverage/coverage-summary.json", "utf8"));

const inRequirement = (file) =>
  file.startsWith("src/lib/") || /^src\/features\/[^/]+\/(schema|actions)\.ts$/.test(file);

function count(entry) {
  return Object.fromEntries(
    ["statements", "branches", "functions", "lines"].map((m) => [
      m,
      [entry[m].covered, entry[m].total],
    ]),
  );
}

const groups = { requirement: [], all: [] };
const files = [];
for (const [abs, entry] of Object.entries(data)) {
  if (abs === "total") continue;
  const file = relative(process.cwd(), abs).replaceAll("\\", "/");
  const c = count(entry);
  files.push({ file, c });
  groups.all.push(c);
  if (inRequirement(file)) groups.requirement.push(c);
}

const metrics = ["statements", "branches", "functions", "lines"];
const pct = ([a, b]) => (b === 0 ? 100 : (100 * a) / b);
function total(list) {
  const t = Object.fromEntries(metrics.map((m) => [m, [0, 0]]));
  for (const c of list) {
    for (const m of metrics) {
      t[m][0] += c[m][0];
      t[m][1] += c[m][1];
    }
  }
  return t;
}

const rows = [];
const line = (label, n, t) =>
  `| ${label} | ${n} | ${metrics.map((m) => `${pct(t[m]).toFixed(1)}% (${t[m][0]}/${t[m][1]})`).join(" | ")} |`;
rows.push(
  "| Scope | Files | Statements | Branches | Functions | Lines |",
  "|---|---|---|---|---|---|",
);
const req = total(groups.requirement);
rows.push(
  line("Requirement: src/lib/** + features schema/actions", groups.requirement.length, req),
);
rows.push(line("All of src/", groups.all.length, total(groups.all)));
// No file in scope (for example paths that no longer match) is "not measured", never a pass.
const measured = groups.requirement.length > 0 && req.lines[1] > 0;
const verdict = !measured ? "NOT MEASURED" : pct(req.lines) >= TARGET ? "MET" : "NOT MET";
const out = [
  "## Unit test coverage (Vitest, v8)",
  "",
  ...rows,
  "",
  `Target: >= ${TARGET}% lines in the requirement's scope: **${verdict}** (${measured ? `${pct(req.lines).toFixed(1)}%` : "no files in scope"}).`,
  "",
  "Lowest requirement-scope files by lines (untested files count as 0%):",
  "",
  ...files
    .filter((f) => inRequirement(f.file) && f.c.lines[1] > 0)
    .sort((a, b) => pct(a.c.lines) - pct(b.c.lines))
    .slice(0, 25)
    .map((f) => `- ${f.file}: ${pct(f.c.lines).toFixed(1)}% (${f.c.lines[0]}/${f.c.lines[1]})`),
].join("\n");
console.log(out);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${out}\n`);
if (!measured) {
  console.error("No file of the requirement scope was found in the coverage summary.");
  process.exitCode = 1;
} else if (pct(req.lines) < TARGET) {
  console.error(`Line coverage in the requirement's scope is below ${TARGET}%.`);
  process.exitCode = 1;
}
