/*
 * A minimal ZIP writer (PKWARE APPNOTE 6.3): stored (uncompressed) entries, CRC-32, UTF-8 file
 * names (general-purpose flag bit 11). No dependency; the archives open in every standard
 * reader (Windows Explorer, macOS Archive Utility, `unzip`, Python's zipfile, 7-Zip).
 *
 * Stored entries keep the files byte-for-byte as written, which is what an export of
 * literature needs; text compresses well, but exports are small. Limits: fewer than 65,535
 * entries and under 4 GiB in total (no ZIP64), far beyond one work.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export type ZipEntry = { name: string; data: Uint8Array | string };

/** MS-DOS date and time (local fields; we use UTC), 2-second resolution. */
function dosDateTime(date: Date) {
  const year = Math.max(1980, date.getUTCFullYear());
  return {
    time: (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1),
    date: ((year - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate(),
  };
}

const MAX_U16 = 0xffff;
const MAX_U32 = 0xffffffff;

/** Valid entry names: relative, forward slashes, no "..", no empty segments. */
function checkName(name: string) {
  if (
    name.length === 0 ||
    name.startsWith("/") ||
    name.includes("\\") ||
    name.split("/").some((part) => part === "" || part === "." || part === "..") ||
    /[\u0000-\u001F\u007F]/.test(name)
  ) {
    throw new Error(`Invalid ZIP entry name: ${JSON.stringify(name)}`);
  }
}

/** One entry: its local header with the data, and its line for the directory at the end. */
function record(entry: ZipEntry, seen: Set<string>, modified: Date, offset: number) {
  checkName(entry.name);
  if (seen.has(entry.name)) throw new Error(`Duplicate ZIP entry: ${entry.name}`);
  seen.add(entry.name);
  const encoder = new TextEncoder();
  const { time, date } = dosDateTime(modified);
  const name = encoder.encode(entry.name);
  const data = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
  const crc = crc32(data);

  const local = new Uint8Array(30 + name.length + data.length);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true); // local file header signature
  lv.setUint16(4, 20, true); // version needed: 2.0
  lv.setUint16(6, 0x0800, true); // flags: UTF-8 names
  lv.setUint16(8, 0, true); // method: stored
  lv.setUint16(10, time, true);
  lv.setUint16(12, date, true);
  lv.setUint32(14, crc, true);
  lv.setUint32(18, data.length, true); // compressed size
  lv.setUint32(22, data.length, true); // uncompressed size
  lv.setUint16(26, name.length, true);
  lv.setUint16(28, 0, true); // extra field length
  local.set(name, 30);
  local.set(data, 30 + name.length);

  const central = new Uint8Array(46 + name.length);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true); // central directory header signature
  cv.setUint16(4, 0x0314, true); // made by: Unix, 2.0 (so permissions below are read)
  cv.setUint16(6, 20, true);
  cv.setUint16(8, 0x0800, true);
  cv.setUint16(10, 0, true);
  cv.setUint16(12, time, true);
  cv.setUint16(14, date, true);
  cv.setUint32(16, crc, true);
  cv.setUint32(20, data.length, true);
  cv.setUint32(24, data.length, true);
  cv.setUint16(28, name.length, true);
  cv.setUint16(30, 0, true); // extra
  cv.setUint16(32, 0, true); // comment
  cv.setUint16(34, 0, true); // disk number
  cv.setUint16(36, 0, true); // internal attributes
  cv.setUint32(38, (0o100644 << 16) >>> 0, true); // external: regular file, rw-r--r--
  cv.setUint32(42, offset, true);
  central.set(name, 46);
  return { local, central };
}

/** The end of the archive: where its directory is. */
function ending(centrals: Uint8Array[], offset: number) {
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); // end of central directory signature
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(
    12,
    centrals.reduce((sum, part) => sum + part.length, 0),
    true,
  );
  ev.setUint32(16, offset, true);
  return end;
}

/** The archive piece by piece, one entry in memory at a time. */
export async function* streamZip(
  entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>,
  modified = new Date(),
): AsyncGenerator<Uint8Array> {
  const seen = new Set<string>();
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for await (const entry of entries) {
    if (centrals.length + 1 >= MAX_U16) throw new Error("Too many ZIP entries");
    const { local, central } = record(entry, seen, modified, offset);
    centrals.push(central);
    offset += local.length;
    if (offset > MAX_U32) throw new Error("ZIP too large");
    yield local;
  }
  yield* centrals;
  yield ending(centrals, offset);
}

export function createZip(entries: ZipEntry[], modified = new Date()): Uint8Array {
  if (entries.length >= MAX_U16) throw new Error("Too many ZIP entries");
  const seen = new Set<string>();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const { local, central } = record(entry, seen, modified, offset);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
    if (offset > MAX_U32) throw new Error("ZIP too large");
  }
  const parts = [...locals, ...centrals, ending(centrals, offset)];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
