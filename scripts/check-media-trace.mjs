// Build-output checks for the media pipeline (Phase 3 M5 checkpoint 2). Run after `next build`.
// 1. sharp never reaches browser bundles; pdf.js only as the reader's on-demand chunk.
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

// sharp never reaches the browser. pdf.js may, but only for the manga reader's PDF pages
// (M5, plan D1): in chunks loaded on demand, never in a page's initial scripts, and never the
// server's validator (legacy Node build) or the pipeline's worker.
const sharpMarkers = /limitInputPixels|libvips/;
const pdfMarkers = /GlobalWorkerOptions|PDFDocumentProxy/;
const serverPdfMarkers = /legacy\/build|inspectPdf|ACTIVE_NAMES|pdfWorkerHeapMb/;
const pdfChunks = [];
for (const file of walk(".next/static").filter((f) => f.endsWith(".js"))) {
  const text = readFileSync(file, "utf8");
  if (sharpMarkers.test(text)) failures.push(`server-only code (sharp) in ${file}`);
  if (pdfMarkers.test(text)) pdfChunks.push(path.basename(file));
  if (pdfMarkers.test(text) && serverPdfMarkers.test(text)) {
    failures.push(`server PDF validation code in ${file}`);
  }
}
if (pdfChunks.length > 1) failures.push(`pdf.js in ${pdfChunks.length} chunks (expected one)`);
// Initial scripts of every route: the build manifest and each client-reference manifest.
const initial = [
  ".next/build-manifest.json",
  ...walk(".next/server/app").filter((f) => f.endsWith("_client-reference-manifest.js")),
];
for (const manifest of initial) {
  const text = readFileSync(manifest, "utf8");
  for (const chunk of pdfChunks) {
    if (text.includes(chunk))
      failures.push(`pdf.js chunk ${chunk} is loaded initially (${manifest})`);
  }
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
