// Phase 7 (P7-1): the design specimens must never be part of a normal build. Run after
// `npm run build` without DESIGN_SPECIMENS: fails if any route, page or chunk of /specimen
// exists in .next. The specimen files use the `.specimen.tsx` page extension, which
// next.config.ts recognises only when DESIGN_SPECIMENS=1.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

if (process.env.DESIGN_SPECIMENS === "1") {
  console.error("Run this check on a build made without DESIGN_SPECIMENS.");
  process.exit(1);
}
const problems = [];
if (existsSync(".next/server/app/specimen")) problems.push(".next/server/app/specimen exists");
for (const manifest of [".next/app-path-routes-manifest.json", ".next/routes-manifest.json"]) {
  if (existsSync(manifest) && readFileSync(manifest, "utf8").includes("/specimen")) {
    problems.push(`${manifest} mentions /specimen`);
  }
}
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/specimen/i.test(entry.name)) problems.push(`${path}`);
  }
}
if (existsSync(".next/server")) walk(".next/server");
if (!existsSync(".next/server")) problems.push("no .next/server: build first");
if (problems.length > 0) {
  console.error(`Design specimens found in a normal build:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("No design specimen route in this build.");
