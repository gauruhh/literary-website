import { deflateSync } from "node:zlib";
import sharp from "sharp";

/*
 * FABRICATED media fixtures for tests (Phase 3 M5 checkpoint 2). Everything is generated in
 * code: geometric patterns, hatching and the word "PLACEHOLDER". No real artwork, photograph,
 * manga page or literary text is used or imitated.
 */

/** Grey line art: 1 px hatching, thin diagonals and small blocky "lettering" (placeholder). */
export function lineArtRaw(width: number, height: number): Buffer {
  const px = Buffer.alloc(width * height, 255);
  const set = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < width && y < height) px[y * width + x] = 0;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x % 6 === 0 && y < height / 2) set(x, y); // vertical hatching, 1 px every 6 px
      if ((x + y) % 23 === 0) set(x, y); // thin diagonal strokes
    }
  }
  // Panel borders (2 px).
  for (let x = 0; x < width; x += 1) for (const y of [0, 1, height - 2, height - 1]) set(x, y);
  for (let y = 0; y < height; y += 1) for (const x of [0, 1, width - 2, width - 1]) set(x, y);
  // Small "speech balloon" text made of 1 px strokes (a 3 × 5 block font of placeholder glyphs).
  const glyph = [0b111, 0b101, 0b111, 0b100, 0b100];
  for (let row = 0; row < 12; row += 1) {
    for (let col = 0; col < 40; col += 1) {
      const ox = Math.floor(width * 0.55) + col * 4;
      const oy = Math.floor(height * 0.6) + row * 7;
      glyph.forEach((bits, gy) => {
        for (let gx = 0; gx < 3; gx += 1) if (bits & (4 >> gx)) set(ox + gx, oy + gy);
      });
    }
  }
  return px;
}

export async function lineArtPng(width = 2400, height = 3400): Promise<Buffer> {
  return sharp(lineArtRaw(width, height), { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
}

/** A smooth "photo-like" gradient with noise (placeholder; no real photograph). */
export async function photoLike(
  width: number,
  height: number,
  format: "jpeg" | "png" | "webp" | "avif" = "jpeg",
): Promise<Buffer> {
  const channels = 3;
  const px = Buffer.alloc(width * height * channels);
  let seed = 7;
  const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 17) - 8;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * channels;
      px[i] = Math.max(0, Math.min(255, Math.round((x / width) * 255) + noise()));
      px[i + 1] = Math.max(0, Math.min(255, Math.round((y / height) * 255) + noise()));
      px[i + 2] = Math.max(0, Math.min(255, 128 + noise()));
    }
  }
  return sharp(px, { raw: { width, height, channels } })[format]().toBuffer();
}

/** A PNG with a transparent left half and an opaque red right half. */
export async function transparentPng(width = 800, height = 400): Promise<Buffer> {
  const px = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (x >= width / 2) {
        px[i] = 220;
        px[i + 3] = 255;
      }
    }
  }
  return sharp(px, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}

/**
 * A JPEG stored sideways with EXIF orientation 6 ("turn 90° clockwise to display"), fake GPS
 * coordinates, a camera note, an XMP packet and a Display P3 colour profile: all must be gone
 * from derived images. The left (top when displayed) quarter is black.
 */
export async function jpegWithMetadata(width = 1200, height = 600): Promise<Buffer> {
  const px = Buffer.alloc(width * height * 3, 200);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width / 4; x += 1) px.fill(0, (y * width + x) * 3, (y * width + x) * 3 + 3);
  }
  return sharp(px, { raw: { width, height, channels: 3 } })
    .withIccProfile("p3")
    .withMetadata({ orientation: 6 })
    .withExifMerge({
      IFD0: { Make: "PLACEHOLDER-CAMERA", Artist: "PLACEHOLDER" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "27/1 42/1 0/1",
        GPSLongitudeRef: "E",
        GPSLongitude: "85/1 19/1 0/1",
      },
    })
    .withXmp(
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>PLACEHOLDER</dc:creator></rdf:Description></rdf:RDF></x:xmpmeta>',
    )
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** An animated (two-frame) WebP. */
export async function animatedWebp(): Promise<Buffer> {
  const frame = (value: number) =>
    sharp({ create: { width: 64, height: 64, channels: 3, background: { r: value, g: 0, b: 0 } } })
      .png()
      .toBuffer();
  return sharp([await frame(0), await frame(255)], { join: { animated: true } })
    .webp()
    .toBuffer();
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (data: Buffer) => {
  let c = 0xffffffff;
  for (const byte of data) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/**
 * A decompression bomb: a complete, valid PNG of `side × side` pixels (default 6 000 × 6 000 =
 * 36 MP, 108 MB decoded) that is only about 100 KB, because every row is zeros. With `rows`
 * smaller than `side` the pixel data is cut short and only the header is "huge" (use it for
 * extreme sizes such as 20 000 × 20 000). The server must refuse both from the header,
 * without decoding.
 */
export function pngBomb(side = 6_000, rows = side): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(side, 0);
  ihdr.writeUInt32BE(side, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc(rows * (side * 3 + 1));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ── PDFs ──────────────────────────────────────────────────────────────────────────────── */

export type PdfOptions = {
  pages?: number;
  /** Extra entries in the catalog dictionary, e.g. "/OpenAction 9 0 R". */
  catalog?: string;
  /** Extra entries in the first page's dictionary, e.g. "/Annots [9 0 R]". */
  firstPage?: string;
  /** Extra numbered objects (numbers from 100 upwards are free). */
  objects?: Record<number, string>;
  /** Extra trailer entries, e.g. an /Encrypt reference. */
  trailer?: string;
  /** Declared /Count of the page tree, when it should differ from the real number. */
  declaredCount?: number;
};

/**
 * A minimal, valid PDF 1.7 with `pages` blank A5 pages, each showing the word PLACEHOLDER in a
 * standard font. Correct cross-reference table, so pdf.js parses it without recovery.
 */
export function buildPdf(options: PdfOptions = {}): Buffer {
  const pages = options.pages ?? 1;
  const objects = new Map<number, string>();
  const pageIds = Array.from({ length: pages }, (_, i) => 10 + i * 2);
  objects.set(1, `<< /Type /Catalog /Pages 2 0 R ${options.catalog ?? ""} >>`);
  objects.set(
    2,
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${options.declaredCount ?? pages} >>`,
  );
  objects.set(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const stream = "BT /F1 18 Tf 72 500 Td (PLACEHOLDER) Tj ET";
  pageIds.forEach((id, i) => {
    objects.set(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R ${i === 0 ? (options.firstPage ?? "") : ""} >>`,
    );
    objects.set(id + 1, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  for (const [id, body] of Object.entries(options.objects ?? {})) objects.set(Number(id), body);

  const ids = [...objects.keys()].sort((a, b) => a - b);
  const size = ids[ids.length - 1]! + 1;
  let out = "%PDF-1.7\n%âãÏÓ\n";
  const offsets = new Map<number, number>();
  for (const id of ids) {
    offsets.set(id, Buffer.byteLength(out, "latin1"));
    out += `${id} 0 obj\n${objects.get(id)}\nendobj\n`;
  }
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${size}\n0000000000 65535 f \n`;
  for (let id = 1; id < size; id += 1) {
    const offset = offsets.get(id);
    out +=
      offset === undefined
        ? "0000000000 65535 f \n"
        : `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${size} /Root 1 0 R ${options.trailer ?? ""} >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/** Ready-made hostile or unusual PDFs (all fabricated). */
export const hostilePdfs = {
  /** Document-level JavaScript run on open. */
  openActionJavaScript: () =>
    buildPdf({
      catalog: "/OpenAction 100 0 R",
      objects: { 100: "<< /Type /Action /S /JavaScript /JS (app.alert\\('PLACEHOLDER'\\);) >>" },
    }),
  /** JavaScript in the document's name tree. */
  namedJavaScript: () =>
    buildPdf({
      catalog: "/Names << /JavaScript 100 0 R >>",
      objects: {
        100: "<< /Names [(placeholder) 101 0 R] >>",
        101: "<< /S /JavaScript /JS (app.alert\\(1\\);) >>",
      },
    }),
  /** A link that launches a local program. */
  launchAction: () =>
    buildPdf({
      firstPage: "/Annots [100 0 R]",
      objects: {
        100: "<< /Type /Annot /Subtype /Link /Rect [0 0 100 100] /A << /S /Launch /F (calc.exe) >> >>",
      },
    }),
  /** A link to a javascript: address. */
  javascriptUri: () =>
    buildPdf({
      firstPage: "/Annots [100 0 R]",
      objects: {
        100: "<< /Type /Annot /Subtype /Link /Rect [0 0 100 100] /A << /S /URI /URI (javascript:alert\\(1\\)) >> >>",
      },
    }),
  /** An ordinary web link: allowed. */
  webLink: () =>
    buildPdf({
      firstPage: "/Annots [100 0 R]",
      objects: {
        100: "<< /Type /Annot /Subtype /Link /Rect [0 0 100 100] /A << /S /URI /URI (https://example.org/placeholder) >> >>",
      },
    }),
  /** An embedded file (attachment) in the name tree. */
  embeddedFile: () =>
    buildPdf({
      catalog: "/Names << /EmbeddedFiles 100 0 R >>",
      objects: {
        100: "<< /Names [(placeholder.txt) 101 0 R] >>",
        101: "<< /Type /Filespec /F (placeholder.txt) /EF << /F 102 0 R >> >>",
        102: "<< /Type /EmbeddedFile /Length 11 >>\nstream\nPLACEHOLDER\nendstream",
      },
    }),
  /** A file-attachment annotation on the first page. */
  attachmentAnnotation: () =>
    buildPdf({
      firstPage: "/Annots [100 0 R]",
      objects: {
        100: "<< /Type /Annot /Subtype /FileAttachment /Rect [0 0 20 20] /FS 101 0 R >>",
        101: "<< /Type /Filespec /F (placeholder.txt) /EF << /F 102 0 R >> >>",
        102: "<< /Type /EmbeddedFile /Length 11 >>\nstream\nPLACEHOLDER\nendstream",
      },
    }),
  /** A form field with a JavaScript action. */
  formJavaScript: () =>
    buildPdf({
      catalog: "/AcroForm << /Fields [100 0 R] >>",
      firstPage: "/Annots [100 0 R]",
      objects: {
        100: "<< /Type /Annot /Subtype /Widget /FT /Tx /T (placeholder) /Rect [0 0 100 20] /P 10 0 R /AA << /K << /S /JavaScript /JS (event.rc = true;) >> >> >>",
      },
    }),
  /** An XFA form. */
  xfa: () =>
    buildPdf({
      catalog: "/AcroForm << /Fields [] /XFA 100 0 R >>",
      objects: {
        100: '<< /Length 44 >>\nstream\n<xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/"/>\nendstream',
      },
    }),
  /**
   * Password-protected: a Standard security handler whose /U value matches no password, so
   * the document cannot be opened without one.
   */
  encrypted: () =>
    buildPdf({
      trailer:
        "/Encrypt 100 0 R /ID [<00112233445566778899aabbccddeeff> <00112233445566778899aabbccddeeff>]",
      objects: {
        100: `<< /Filter /Standard /V 1 /R 2 /O <${"ab".repeat(32)}> /U <${"cd".repeat(32)}> /P -4 >>`,
      },
    }),
  /** Cut off half-way. */
  truncated: () => {
    const full = buildPdf({ pages: 3 });
    return full.subarray(0, Math.floor(full.length / 2));
  },
  /** Not a PDF at all after the header. */
  garbage: () => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(2048, 0x41)]),
};
