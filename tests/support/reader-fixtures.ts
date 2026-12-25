import type { BrowserContext } from "@playwright/test";

/*
 * Fabricated, labelled placeholder pages for the reader's own tests (P7-6 A): pictures, imported
 * pages and a PDF, answered by the test itself in place of /media/<id>, so any page size can be
 * tried without uploading files. An id carries what it stands for.
 */

const id = (tail: string) => `00000000-0000-4000-8000-${tail}`;
const four = (value: number) => String(value).padStart(4, "0");
export const PDF_ID = id("0000000bd001");

/** A picture of a given size. */
export const imagePage = (n: number, w: number, h: number) => ({
  id: `p${n}`,
  img: [{ id: id(`0000${four(w)}${four(h)}`), w }],
  w,
  h,
  alt: { ne: "", en: `Placeholder page ${n}` },
});
/** An imported (HTML) page, 800 wide; its height is not known before its file is here. */
export const treePage = (n: number, h: number) => ({
  id: `p${n}`,
  tree: id(`00a${String(n).padStart(3, "0")}00${four(h)}`),
  w: null,
  h: null,
});
export const pdfPage = (n: number) => ({ id: `p${n}`, pdf: PDF_ID, n, w: null, h: null });

const svg = (w: number, h: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#e9dfc8"/><rect x="8" y="8" width="${w - 16}" height="${h - 16}" fill="none" stroke="#333" stroke-width="8"/><text x="${w / 2}" y="${h / 2}" font-size="48" text-anchor="middle">PLACEHOLDER ${w} x ${h}</text></svg>`;

const tree = (n: number, h: number) => ({
  v: 1,
  kind: "page",
  id: `p${n}`,
  w: null,
  h: null,
  root: {
    t: "div",
    c: [
      {
        t: "svg",
        a: { viewBox: `0 0 800 ${h}` },
        c: [
          { t: "rect", a: { width: "800", height: String(h), fill: "#dfe8f0" } },
          { t: "text", a: { x: "400", y: "200", "font-size": "48" }, c: [`PLACEHOLDER ${n}`] },
        ],
      },
    ],
  },
});

/** A PDF of `pages` A5 pages with lines of text and `strokes` drawn lines on each. */
export function placeholderPdf(pages: number, strokes = 300): Buffer {
  const [w, h] = [420, 595];
  const objects = new Map<number, string>();
  const ids = Array.from({ length: pages }, (_, i) => 10 + i * 2);
  objects.set(1, "<< /Type /Catalog /Pages 2 0 R >>");
  objects.set(
    2,
    `<< /Type /Pages /Kids [${ids.map((i) => `${i} 0 R`).join(" ")}] /Count ${pages} >>`,
  );
  objects.set(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  for (const [n, page] of ids.entries()) {
    let body = "";
    for (let i = 0; i < strokes; i += 1) {
      body += `${(i * 37) % w} ${(i * 53) % h} m ${(i * 91 + n) % w} ${(i * 17) % h} l S\n`;
    }
    for (let line = 0; line < 30; line += 1) {
      body += `BT /F1 11 Tf 30 ${h - 40 - line * 17} Td (PLACEHOLDER page ${n + 1}, fabricated line ${line + 1}) Tj ET\n`;
    }
    objects.set(
      page,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${page + 1} 0 R >>`,
    );
    objects.set(page + 1, `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  }
  let out = "%PDF-1.7\n";
  const offsets = new Map<number, number>();
  for (const [n, object] of [...objects].sort(([a], [b]) => a - b)) {
    offsets.set(n, out.length);
    out += `${n} 0 obj\n${object}\nendobj\n`;
  }
  const size = Math.max(...objects.keys()) + 1;
  const start = out.length;
  out += `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let i = 1; i < size; i += 1) {
    const offset = offsets.get(i);
    out +=
      offset === undefined
        ? "0000000000 65535 f \n"
        : `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/** Answers the placeholder ids above, each after `delay` ms. */
export async function servePlaceholders(
  context: BrowserContext,
  { pdf, delay = 0 }: { pdf?: Buffer; delay?: number } = {},
) {
  await context.route(/\/media\/00000000-0000-4000-8000-[0-9a-f]{12}$/, async (route) => {
    const tail = new URL(route.request().url()).pathname.slice(-12);
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (pdf && PDF_ID.endsWith(tail)) {
      return route.fulfill({ contentType: "application/pdf", body: pdf });
    }
    const imported = /^00a(\d{3})00(\d{4})$/.exec(tail);
    if (imported) {
      return route.fulfill({ json: tree(Number(imported[1]), Number(imported[2])) });
    }
    const picture = /^0000(\d{4})(\d{4})$/.exec(tail);
    if (picture) {
      return route.fulfill({
        contentType: "image/svg+xml",
        body: svg(Number(picture[1]), Number(picture[2])),
      });
    }
    return route.fulfill({ status: 404 });
  });
}
