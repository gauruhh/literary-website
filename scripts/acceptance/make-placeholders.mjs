// Placeholder files for the M5 owner acceptance session (docs/runbooks/m5-owner-acceptance.md).
// FABRICATED content only: numbered coloured pages, a cover and a two-page PDF. Not literature.
//   node scripts/acceptance/make-placeholders.mjs [output folder]   (default: acceptance-placeholders)
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const out = path.resolve(process.argv[2] ?? "acceptance-placeholders");
mkdirSync(out, { recursive: true });

const page = (label, hue) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1800">
  <rect width="100%" height="100%" fill="hsl(${hue},45%,88%)"/>
  <rect x="60" y="60" width="1080" height="1680" fill="none" stroke="hsl(${hue},40%,35%)" stroke-width="12"/>
  <text x="600" y="820" font-family="sans-serif" font-size="150" text-anchor="middle" fill="hsl(${hue},40%,25%)">${label}</text>
  <text x="600" y="1000" font-family="sans-serif" font-size="60" text-anchor="middle" fill="hsl(${hue},40%,25%)">PLACEHOLDER (not literature)</text>
</svg>`);

const files = [
  ["page-1.png", page("PAGE 1", 210)],
  ["page-2.png", page("PAGE 2", 120)],
  ["page-10.png", page("PAGE 10", 20)], // must come after page-2 (file-name order, numeric)
  ["cover.png", page("COVER", 280)],
];
const written = [];
for (const [name, svg] of files) {
  const bytes = await sharp(svg).png().toBuffer();
  writeFileSync(path.join(out, name), bytes);
  written.push([name, bytes]);
}

// A minimal valid two-page PDF (A5, standard font, correct cross-reference table).
function pdf(pages) {
  const objects = new Map();
  const ids = Array.from({ length: pages }, (_, i) => 10 + i * 2);
  objects.set(1, "<< /Type /Catalog /Pages 2 0 R >>");
  objects.set(
    2,
    `<< /Type /Pages /Kids [${ids.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages} >>`,
  );
  objects.set(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  ids.forEach((id, i) => {
    const stream = `BT /F1 36 Tf 90 330 Td (PDF PAGE ${i + 1}) Tj ET BT /F1 14 Tf 90 290 Td (PLACEHOLDER - not literature) Tj ET`;
    objects.set(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`,
    );
    objects.set(id + 1, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  const order = [...objects.keys()].sort((a, b) => a - b);
  const size = order.at(-1) + 1;
  let text = "%PDF-1.7\n";
  const offsets = new Map();
  for (const id of order) {
    offsets.set(id, Buffer.byteLength(text, "latin1"));
    text += `${id} 0 obj\n${objects.get(id)}\nendobj\n`;
  }
  const xref = Buffer.byteLength(text, "latin1");
  text += `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let id = 1; id < size; id += 1) {
    const at = offsets.get(id);
    text +=
      at === undefined ? "0000000000 65535 f \n" : `${String(at).padStart(10, "0")} 00000 n \n`;
  }
  text += `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(text, "latin1");
}
const doc = pdf(2);
writeFileSync(path.join(out, "placeholder-2-pages.pdf"), doc);
written.push(["placeholder-2-pages.pdf", doc]);

const sums = written.map(
  ([name, bytes]) => `${createHash("sha256").update(bytes).digest("hex")}  ${name}`,
);
writeFileSync(path.join(out, "SHA256SUMS.txt"), `${sums.join("\n")}\n`);
console.log(`Placeholder files written to ${out}:`);
for (const line of sums) console.log(`  ${line}`);
