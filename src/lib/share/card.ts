import "server-only";
import { join } from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { siteConfig } from "@/config/site";
import { CARD } from "./card-size";

/*
 * Sharing cards, 1200 × 630 (the owner's three references, 2026-12-28). Drawn on the server with
 * the site's own fonts, so Nepali conjuncts and matras are shaped exactly as on the page. Only
 * what the caller passes is drawn: a public title, and public artwork, never cut or stretched.
 */

const PAPER = "#f7f4ec";
const SURFACE = "#ede7db";
const INK = "#292620";
const MUTED = "#685f56";
const SCARLET = "#ff0018";

const file = (...path: string[]) => join(process.cwd(), "src", "assets", ...path);
const FONTS = ["Gelasio.ttf", "Gelasio-Italic.ttf", "NotoSerifDevanagari.ttf"];
const SERIF = "Gelasio, Noto Serif Devanagari";

const escapeMarkup = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Drawn = { data: Buffer; width: number; height: number };
type Style = { size: number; colour: string; italic?: boolean; width?: number };

async function text(value: string, style: Style, fontfile?: string): Promise<Drawn> {
  const { data, info } = await sharp({
    text: {
      text: `<span foreground="${style.colour}">${escapeMarkup(value)}</span>`,
      font: `${SERIF} ${style.italic ? "Italic " : ""}${style.size}`,
      ...(fontfile ? { fontfile } : {}),
      ...(style.width ? { width: style.width } : {}),
      align: "centre",
      wrap: "word-char",
      rgba: true,
      dpi: 72,
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** The site's font files, made known to the text engine once per process. */
let fonts: Promise<unknown> | null = null;
const loadFonts = () =>
  (fonts ??= (async () => {
    for (const name of FONTS) await text("a", { size: 10, colour: INK }, file("fonts", name));
  })().catch((error: unknown) => {
    fonts = null;
    throw error;
  }));

/** The largest size, down to a small one, at which the title fits; its lines are evened out. */
async function title(value: string, size: number, width: number, height: number): Promise<Drawn> {
  let drawn: Drawn | null = null;
  let used = size;
  for (; used > 20; used = Math.floor(used * 0.9)) {
    drawn = await text(value, { size: used, colour: INK, width });
    if (drawn.height <= height && drawn.width <= width) break;
  }
  // A lonely last word reads badly: the narrowest width that needs no further line.
  // (One line more adds a whole line's height; a matra or a descender only a little.)
  let [low, high] = [Math.floor(width * 0.5), width];
  while (drawn && high - low > 24) {
    const middle = Math.floor((low + high) / 2);
    const narrower = await text(value, { size: used, colour: INK, width: middle });
    if (narrower.height <= drawn.height + used * 0.4 && narrower.width <= middle) {
      drawn = narrower;
      high = middle;
    } else low = middle;
  }
  return drawn!;
}

const rule = (width: number): OverlayOptions["input"] => ({
  create: { width, height: 4, channels: 3, background: SCARLET },
});

const centred = (item: Drawn, centre: number, top: number): OverlayOptions => ({
  input: item.data,
  left: Math.round(centre - item.width / 2),
  top: Math.round(top),
});

const card = (layers: OverlayOptions[]) =>
  sharp({ create: { ...CARD, channels: 3, background: PAPER } })
    .composite(layers)
    // Small enough for every messaging app, with the scarlet kept sharp.
    .jpeg({ quality: 90, chromaSubsampling: "4:4:4", mozjpeg: true })
    .toBuffer();

/** The home page's card: the signature, the name, the tagline and the short scarlet rule. */
export async function homeCard(tagline: string, lang: "ne" | "en"): Promise<Buffer> {
  await loadFonts();
  const [name, line] = await Promise.all([
    text(siteConfig.name, { size: 131, colour: INK, italic: true }),
    text(tagline, { size: 42, colour: MUTED, italic: lang === "en" }),
  ]);
  return card([
    { input: file("brand", "share-signature.png"), left: 488, top: 69 },
    centred(name, 600, 300),
    centred(line, 600, 458),
    { input: rule(72), left: 564, top: 552 },
  ]);
}

/** A work's card: its original title and the author, beside its whole artwork when it is public. */
export async function workCard(work: { title: string; art?: Buffer | null }): Promise<Buffer> {
  await loadFonts();
  const layers: OverlayOptions[] = [];
  let left = 0;
  if (work.art) {
    // The whole picture, never enlarged past its frame: a tall one takes only its own width, a
    // wide one stands in the middle of the square panel.
    const { data, info } = await sharp(work.art)
      .rotate()
      .resize({ width: CARD.height, height: CARD.height, fit: "inside" })
      .png()
      .toBuffer({ resolveWithObject: true });
    left = info.height >= CARD.height - 1 ? info.width : CARD.height;
    if (left !== info.width || info.height < CARD.height) {
      layers.push({
        input: { create: { width: left, height: CARD.height, channels: 3, background: SURFACE } },
        left: 0,
        top: 0,
      });
    }
    layers.push({ input: data, left: 0, top: Math.round((CARD.height - info.height) / 2) });
  }
  const centre = (left + CARD.width) / 2;
  const space = CARD.width - left;
  const [brand, name, author] = await Promise.all([
    text(siteConfig.name, { size: 42, colour: INK, italic: true }),
    title(work.title, work.art ? 98 : 134, space - (work.art ? 120 : 200), 235),
    text(siteConfig.author, { size: work.art ? 36 : 41, colour: MUTED, italic: true }),
  ]);
  const smiley = await sharp(file("brand", "share-smiley.png"))
    .png()
    .toBuffer({ resolveWithObject: true });
  const gap = 20;
  const start = centre - (smiley.info.width + gap + brand.width) / 2;
  layers.push(
    { input: smiley.data, left: Math.round(start), top: 86 },
    {
      input: brand.data,
      left: Math.round(start + smiley.info.width + gap),
      top: Math.round(113 - brand.height / 2),
    },
  );
  // The title, the rule and the author stand together in the middle of what is left.
  const block = name.height + 50 + 4 + 50 + author.height;
  let top = Math.max(190, (work.art ? 379 : 368) - block / 2);
  layers.push(centred(name, centre, top));
  top += name.height + 50;
  layers.push({ input: rule(66), left: Math.round(centre - 33), top: Math.round(top) });
  layers.push(centred(author, centre, top + 54));
  return card(layers);
}
