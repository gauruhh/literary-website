// Build-output checks for the media pipeline (Phase 3 M5 checkpoint 2). Run after `next build`.
// 1. sharp never reaches browser bundles; pdf.js only as the reader's on-demand chunk.
// 2. The PDF worker and pdf.js are traced into the server function of each page that takes
//    uploads (they are
//    loaded from disk at run time, so a missing file would only fail on the deployment).
// 3. pdf.js's optional native drawing package (@napi-rs/canvas, ~36 MB) is not shipped.
// 4. The editor (TipTap/ProseMirror) is never part of a public page (Phase 3 AC): no public
//    route reaches an editor chunk, following on-demand chunk references.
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

// The editor never reaches a public page. Its chunk is loaded on demand, so follow every chunk
// reachable from each route's client-reference manifest (chunks name the chunks they load).
const chunkText = new Map(
  walk(".next/static")
    .filter((f) => f.endsWith(".js"))
    .map((f) => [path.basename(f), readFileSync(f, "utf8")]),
);
const chunkNames = [...chunkText.keys()];
const named = (text) => chunkNames.filter((name) => text.includes(name));
const reachable = (text) => {
  const seen = new Set(named(text));
  const queue = [...seen];
  while (queue.length > 0) {
    for (const next of named(chunkText.get(queue.pop()) ?? "")) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
};
const editorMarkers = /prosemirror-view|ProseMirror-hideselection|@tiptap\/core/;
const editorChunks = chunkNames.filter((name) => editorMarkers.test(chunkText.get(name)));
const routeManifests = walk(".next/server/app").filter((f) =>
  f.endsWith("_client-reference-manifest.js"),
);
let editorPages = 0;
for (const manifest of routeManifests) {
  const chunks = reachable(readFileSync(manifest, "utf8"));
  if (!editorChunks.some((chunk) => chunks.has(chunk))) continue;
  if (manifest.replaceAll("\\", "/").includes("/server/app/admin/")) editorPages += 1;
  else failures.push(`the editor is reachable from a public route (${manifest})`);
}
// Positive control: the admin editor pages must reach it, or the markers are stale.
if (editorPages === 0) failures.push("no admin page reaches the editor (the check is stale)");

// Every page that takes uploads runs the PDF check in its own server function.
const UPLOAD_PAGES = ["admin/media", "admin/works/[id]/chapters/[sectionId]"];
const traced = UPLOAD_PAGES.map((page) => {
  const { files } = JSON.parse(readFileSync(`.next/server/app/${page}/page.js.nft.json`, "utf8"));
  for (const needed of [
    "src/lib/media/pdf/worker.mjs",
    "src/lib/media/pdf/inspect-core.mjs",
    "node_modules/pdfjs-dist/legacy/build/pdf.mjs",
    "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
  ]) {
    if (!files.some((file) => file.replaceAll("\\", "/").endsWith(needed))) {
      failures.push(`${needed} is not traced into /${page}`);
    }
  }
  if (files.some((file) => file.includes("@napi-rs"))) {
    failures.push(`@napi-rs/canvas is traced into /${page} (not needed to parse PDFs)`);
  }
  return `${files.length} files traced into /${page}`;
});

if (failures.length > 0) {
  for (const failure of failures) console.error(`✗ ${failure}`);
  process.exit(1);
}
console.log(
  `✓ media build checks passed (${traced.join(", ")}; editor reachable only from ${editorPages} admin pages)`,
);
