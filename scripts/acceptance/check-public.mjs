// Visitor-side checks for the M5 owner acceptance session (docs/runbooks/m5-owner-acceptance.md).
// Anonymous requests only (no cookies, no keys): exactly what any visitor can see.
//   node scripts/acceptance/check-public.mjs published <base-url> <work-slug> <chapter-slug>
//     → the work and chapter pages load (en and ne), parts are listed, and every page file the
//       chapter uses is served (200, private no-cache, nosniff); the file ids are saved.
//   node scripts/acceptance/check-public.mjs withdrawn <base-url> <work-slug> <chapter-slug>
//     → after unpublishing: the chapter page is gone and every saved file id now answers 404.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const [mode, base, work, chapter] = process.argv.slice(2);
if (!["published", "withdrawn"].includes(mode) || !base || !work || !chapter) {
  console.error(
    "usage: check-public.mjs published|withdrawn <base-url> <work-slug> <chapter-slug>",
  );
  process.exit(2);
}
const state = `acceptance-placeholders/public-${work}-${chapter}.json`;
const failures = [];
const ok = (cond, message) => {
  console.log(`${cond ? "✓" : "✗"} ${message}`);
  if (!cond) failures.push(message);
};
const get = (path) => fetch(new URL(path, base), { redirect: "manual", cache: "no-store" });
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

if (mode === "published") {
  const ids = new Set();
  for (const locale of ["en", "ne"]) {
    const workPage = await get(`/${locale}/works/${work}`);
    const html = await workPage.text();
    ok(workPage.status === 200, `/${locale}/works/${work} loads (${workPage.status})`);
    ok(html.includes('data-testid="part-heading"'), `/${locale} work page lists parts`);
    const chapterPage = await get(`/${locale}/works/${work}/${chapter}`);
    const text = await chapterPage.text();
    ok(
      chapterPage.status === 200,
      `/${locale}/works/${work}/${chapter} loads (${chapterPage.status})`,
    );
    // Page entries travel in the page's data (escaped JSON): image widths, PDF copies, trees.
    const unescaped = text.replaceAll('\\"', '"');
    const uuid = new RegExp(UUID, "g");
    for (const pattern of [
      /"img":\[([^\]]*)\]/g,
      /"pdf":"([0-9a-f-]{36})"/g,
      /"tree":"([0-9a-f-]{36})"/g,
    ]) {
      for (const match of unescaped.matchAll(pattern)) {
        for (const id of match[1].match(uuid) ?? []) ids.add(id);
      }
    }
  }
  ok(ids.size > 0, `chapter page files found: ${ids.size}`);
  for (const id of ids) {
    const response = await get(`/media/${id}`);
    await response.arrayBuffer();
    ok(
      response.status === 200 &&
        /private/.test(response.headers.get("cache-control") ?? "") &&
        response.headers.get("x-content-type-options") === "nosniff",
      `/media/${id} served privately (${response.status}, ${response.headers.get("cache-control")})`,
    );
  }
  if (!existsSync("acceptance-placeholders")) mkdirSync("acceptance-placeholders");
  writeFileSync(state, JSON.stringify([...ids], null, 2));
  console.log(`saved ${ids.size} file ids to ${state}`);
} else {
  const ids = existsSync(state) ? JSON.parse(readFileSync(state, "utf8")) : [];
  ok(ids.length > 0, `saved file ids: ${ids.length} (run "published" first)`);
  for (const locale of ["en", "ne"]) {
    const response = await get(`/${locale}/works/${work}/${chapter}`);
    const text = await response.text();
    ok(
      !text.includes('data-testid="manga-reader"'),
      `/${locale} chapter no longer shows the reader`,
    );
  }
  for (const id of ids) {
    const response = await get(`/media/${id}`);
    await response.arrayBuffer();
    ok(response.status === 404, `/media/${id} withdrawn (${response.status})`);
  }
}
if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
