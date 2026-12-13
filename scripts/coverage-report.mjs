// Coverage report against the TESTING.md target (section 1): >= 80% lines for src/lib/** and
// src/features/**/{schema,actions}.ts. Reads coverage/coverage-final.json (per-file counts from
// the v8 provider) and prints, for the requirement's scope and for all of src/, the
// statements, branches, functions and lines covered. Writes the same table to the GitHub job
// summary when there is one. Reports only: it never changes the files counted or the target.
import { appendFileSync, readFileSync } from "node:fs";
import { relative } from "node:path";

const TARGET = 80;
const data = JSON.parse(readFileSync("coverage/coverage-final.json", "utf8"));

const inRequirement = (file) =>
  file.startsWith("src/lib/") || /^src\/features\/[^/]+\/(schema|actions)\.ts$/.test(file);

function count(entry) {
  const s = Object.values(entry.s);
  const f = Object.values(entry.f);
  const b = Object.values(entry.b).flat();
  // Lines: a line is covered when every statement starting on it ran at least once.
  const lines = new Map();
  for (const [id, loc] of Object.entries(entry.statementMap)) {
    const line = loc.start.line;
    lines.set(line, (lines.get(line) ?? true) && entry.s[id] > 0);
  }
  return {
    statements: [s.filter((n) => n > 0).length, s.length],
    branches: [b.filter((n) => n > 0).length, b.length],
    functions: [f.filter((n) => n > 0).length, f.length],
    lines: [[...lines.values()].filter(Boolean).length, lines.size],
  };
}

const groups = { requirement: [], all: [] };
const files = [];
for (const [abs, entry] of Object.entries(data)) {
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
const verdict = pct(req.lines) >= TARGET ? "MET" : "NOT MET";
const out = [
  "## Unit test coverage (Vitest, v8)",
  "",
  ...rows,
  "",
  `Target: >= ${TARGET}% lines in the requirement's scope: **${verdict}** (${pct(req.lines).toFixed(1)}%).`,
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
