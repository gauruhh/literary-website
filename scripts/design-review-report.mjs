// Phase 7 design review (P7-0 baseline, P7-1 specimens): turns test-results/design-review/
// report.jsonl into a Markdown summary (GitHub job summary and summary.md) and an offline
// gallery (index.html) next to the screenshots in the uploaded artifact. Records findings; it
// never fails the run.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const ROOT = "test-results/design-review";
const file = `${ROOT}/report.jsonl`;
if (!existsSync(file)) {
  console.log("No design review records.");
  process.exit(0);
}
const rows = readFileSync(file, "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const shots = rows.filter((r) => r.kind === "baseline" || r.kind === "specimen");
const measures = rows.filter((r) => r.kind === "measure");

const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const WIDTHS = [390, 820, 1440, 3440];

const md = ["# Phase 7 design review", ""];
for (const kind of ["baseline", "specimen"]) {
  const list = shots.filter((r) => r.kind === kind);
  if (list.length === 0) continue;
  md.push(
    `## ${kind === "baseline" ? "P7-0: current site" : "P7-1: specimens"} (${list.length} page states)`,
    "",
    "| Page | Locale · theme | HTTP | Horizontal overflow at | axe (WCAG 2.2 AA) | Fonts |",
    "|---|---|---|---|---|---|",
  );
  for (const r of list) {
    md.push(
      `| ${r.name} | ${r.locale} · ${r.theme} | ${r.status ?? "—"} | ${r.overflowAt.length ? r.overflowAt.join(", ") + " px" : "none"} | ${r.error ? `error: ${r.error}` : r.axe.length ? r.axe.join("; ") : "clean"} | ${r.fontKb} KB / ${r.fontFiles} |`,
    );
  }
  const axeIssues = list.filter((r) => r.axe.length > 0).length;
  const overflow = list.filter((r) => r.overflowAt.length > 0).length;
  const errors = list.filter((r) => r.error).length;
  md.push(
    "",
    `Totals: ${axeIssues} with axe findings, ${overflow} with overflow, ${errors} not captured.`,
    "",
  );
}
if (measures.length > 0) {
  md.push(
    "## Lab measurements (mobile 412 px, Slow 4G, 4x CPU)",
    "",
    ...measures.map((m) => `- ${m.line}`),
    "",
  );
}
const summary = md.join("\n");
writeFileSync(`${ROOT}/summary.md`, summary);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
console.log(summary);

// Offline gallery: one section per page, light and dark side by side for each locale.
const html = [
  '<!doctype html><html lang="en"><meta charset="utf-8"><title>Phase 7 design review</title>',
  "<style>body{font:15px/1.5 system-ui,sans-serif;margin:2rem;background:#fafafa;color:#222}",
  "section{margin:2.5rem 0}h2{margin:.25rem 0}figure{margin:0}figcaption{font-size:13px;color:#555}",
  ".row{display:flex;gap:1rem;overflow-x:auto;align-items:flex-start;padding-bottom:.5rem}",
  ".row img{display:block;width:260px;border:1px solid #ccc}.row figure.w390 img{width:140px}",
  "nav a{margin-right:.75rem}</style>",
  "<h1>Phase 7 design review: screenshots</h1>",
  "<p>Fabricated content only. P7-0 is the current site; P7-1 is the specimen of the owner's selected direction. Select an image to open it at full size. See summary.md for the findings.</p>",
];
for (const kind of ["specimen", "baseline"]) {
  const names = [...new Set(shots.filter((r) => r.kind === kind).map((r) => r.name))];
  if (names.length === 0) continue;
  html.push(
    `<h2 id="${kind}">${kind === "specimen" ? "P7-1 specimens" : "P7-0 current site"}</h2><nav>`,
  );
  html.push(...names.map((n) => `<a href="#${kind}-${esc(n)}">${esc(n)}</a>`), "</nav>");
  for (const name of names) {
    html.push(`<section id="${kind}-${esc(name)}"><h3>${esc(name)}</h3>`);
    for (const r of shots.filter((x) => x.kind === kind && x.name === name)) {
      html.push(`<p>${esc(r.locale)} · ${esc(r.theme)} — ${esc(r.url)}</p><div class="row">`);
      for (const w of WIDTHS) {
        const src = `${kind}/${name}/${r.locale}-${r.theme}-${w}.jpg`;
        if (!existsSync(`${ROOT}/${src}`)) continue;
        html.push(
          `<figure class="w${w}"><a href="${esc(src)}"><img loading="lazy" src="${esc(src)}" alt="${esc(`${name}, ${r.locale}, ${r.theme}, ${w} px`)}"></a><figcaption>${w} px</figcaption></figure>`,
        );
      }
      html.push("</div>");
    }
    html.push("</section>");
  }
}
writeFileSync(`${ROOT}/index.html`, html.join("\n"));
