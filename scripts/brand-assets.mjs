// The site's logo files, made from the owner's original artwork (src/assets/brand/originals):
// smaller copies only, never redrawn, recoloured, stretched or cropped. Run after the owner
// replaces an original:  node scripts/brand-assets.mjs
import sharp from "sharp";

const from = "src/assets/brand/originals";
const to = "src/assets/brand";
const small = (file, width) => sharp(`${from}/${file}.png`).resize({ width, kernel: "lanczos3" });
const webp = { lossless: true, effort: 6 };

// Shown at up to 56 px, 150 px and 89 px: three device pixels for each.
await small("smiley-cream", 168).webp(webp).toFile(`${to}/smiley.webp`);
await small("signature-cream", 450).webp(webp).toFile(`${to}/signature.webp`);
await small("signature-outline", 267).webp(webp).toFile(`${to}/signature-outline.webp`);
// Email programs do not all show WebP: a PNG at a fixed public address, shown at 48 px.
await small("smiley-cream", 144)
  .png({ compressionLevel: 9 })
  .toFile("public/brand/gauruh-smiley.png");
// The sharing cards (src/lib/share/card.ts) stand on the same cream, so they show the artwork
// itself: the signature 224 px wide, and the smiley without the thin edge of its disc, 54 px high.
await sharp(`${from}/signature-outline.png`)
  .trim()
  .resize({ width: 224 })
  .png()
  .toFile(`${to}/share-signature.png`);
const face = await sharp(`${from}/smiley-cream.png`)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const box = { x0: Infinity, y0: Infinity, x1: 0, y1: 0 };
for (let y = 0; y < face.info.height; y++) {
  for (let x = 0; x < face.info.width; x++) {
    const at = (y * face.info.width + x) * 4;
    // The thin edge of the disc becomes the cream it stands on; the drawing itself is untouched.
    if (Math.hypot(x - 599.5, y - 599.5) > 585) face.data.set([0xf7, 0xf4, 0xec, 255], at);
    // The scarlet strokes only: red with little green.
    if (face.data[at] > 200 && face.data[at + 1] < 60) {
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y);
      box.y1 = Math.max(box.y1, y);
    }
  }
}
await sharp(face.data, { raw: { width: face.info.width, height: face.info.height, channels: 4 } })
  .extract({
    left: box.x0 - 4,
    top: box.y0 - 4,
    width: box.x1 - box.x0 + 9,
    height: box.y1 - box.y0 + 9,
  })
  .resize({ height: 54 })
  .png()
  .toFile(`${to}/share-smiley.png`);
