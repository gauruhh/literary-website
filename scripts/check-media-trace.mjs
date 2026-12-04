// Build-output checks for the media pipeline (Phase 3 M5 checkpoint 2). Run after `next build`.
// 1. sharp and pdf.js never reach browser bundles (they are server-only).
// 2. The PDF worker and pdf.js are traced into the media page's server function (they are
//    loaded from disk at run time, so a missing file would only fail on the deployment).
// 3. pdf.js's optional native drawing package (@napi-rs/canvas, ~36 MB) is not shipped.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const failures = [];
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

const markers = /GlobalWorkerOptions|PDFDocumentProxy|limitInputPixels|libvips/;
for (const file of walk(".next/static").filter((f) => f.endsWith(".js"))) {
  if (markers.test(readFileSync(file, "utf8"))) failures.push(`server-only code in ${file}`);
}

const trace = JSON.parse(readFileSync(".next/server/app/admin/media/page.js.nft.json", "utf8"));
for (const needed of [
  "src/lib/media/pdf/worker.mjs",
  "src/lib/media/pdf/inspect-core.mjs",
  "node_modules/pdfjs-dist/legacy/build/pdf.mjs",
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
]) {
  if (!trace.files.some((file) => file.replaceAll("\\", "/").endsWith(needed))) {
    failures.push(`${needed} is not traced into /admin/media`);
  }
}
if (trace.files.some((file) => file.includes("@napi-rs"))) {
  failures.push("@napi-rs/canvas is traced into /admin/media (not needed to parse PDFs)");
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`✗ ${failure}`);
  process.exit(1);
}
console.log(`✓ media build checks passed (${trace.files.length} files traced into /admin/media)`);
