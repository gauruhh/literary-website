import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { crc32, createZip, streamZip } from "./index";

/** Reads a stored-only archive back through its central directory (independent of the writer). */
function readZip(zip: Uint8Array) {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const endAt = zip.length - 22;
  expect(view.getUint32(endAt, true)).toBe(0x06054b50);
  const count = view.getUint16(endAt + 10, true);
  let at = view.getUint32(endAt + 16, true);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const files: Record<string, Uint8Array> = {};
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    expect(view.getUint16(at + 8, true) & 0x0800).toBe(0x0800);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(zip.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    const dataAt = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = zip.subarray(dataAt, dataAt + size);
    expect(crc32(data)).toBe(crc);
    files[name] = data;
    at += 46 + nameLength;
  }
  return files;
}

const hasPython = (() => {
  try {
    execFileSync("python3", ["--version"], { stdio: "ignore" });
    return "python3";
  } catch {
    try {
      execFileSync("python", ["--version"], { stdio: "ignore" });
      return "python";
    } catch {
      return null;
    }
  }
})();

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe("createZip", () => {
  // Placeholder text only (never real literature in tests).
  const verse = "[प्लेसहोल्डर] पङ्क्ति एक\n\tइन्डेन्ट गरिएको पङ्क्ति  \n\n[placeholder] line";

  it("round-trips names and bytes exactly, including Devanagari and whitespace", () => {
    const zip = createZip([
      { name: "README.txt", data: "Placeholder export\n" },
      { name: "draft/कविता.txt", data: verse },
      { name: "empty.txt", data: "" },
      { name: "bin.dat", data: new Uint8Array([0, 255, 10, 13]) },
    ]);
    const files = readZip(zip);
    expect(Object.keys(files)).toEqual(["README.txt", "draft/कविता.txt", "empty.txt", "bin.dat"]);
    expect(new TextDecoder().decode(files["draft/कविता.txt"])).toBe(verse);
    expect(files["empty.txt"]!.length).toBe(0);
    expect([...files["bin.dat"]!]).toEqual([0, 255, 10, 13]);
  });

  it("gives the same bytes piece by piece", async () => {
    const entries = [
      { name: "a.txt", data: verse },
      { name: "pictures/b.webp", data: new Uint8Array([1, 2, 3]) },
    ];
    const at = new Date("2027-01-05T00:00:00Z");
    const parts: Uint8Array[] = [];
    for await (const part of streamZip(entries, at)) parts.push(part);
    expect(Buffer.concat(parts).equals(Buffer.from(createZip(entries, at)))).toBe(true);
    await expect(async () => {
      for await (const part of streamZip([entries[0]!, entries[0]!])) void part;
    }).rejects.toThrow(/Duplicate/);
  });

  it("refuses unsafe or duplicate names", () => {
    for (const name of ["", "/abs.txt", "../up.txt", "a/../b", "a\\b", "a//b", "a\u0000b"]) {
      expect(() => createZip([{ name, data: "x" }])).toThrow();
    }
    expect(() =>
      createZip([
        { name: "a.txt", data: "1" },
        { name: "a.txt", data: "2" },
      ]),
    ).toThrow(/Duplicate/);
  });

  it.runIf(hasPython)("is read and verified by Python's zipfile", () => {
    const dir = mkdtempSync(join(tmpdir(), "zip-test-"));
    try {
      const path = join(dir, "test.zip");
      writeFileSync(
        path,
        createZip([
          { name: "README.txt", data: "Placeholder\n" },
          { name: "draft/कविता.txt", data: verse },
        ]),
      );
      const script = [
        "import sys, zipfile, json",
        "z = zipfile.ZipFile(sys.argv[1])",
        "assert z.testzip() is None",
        "print(json.dumps({n: z.read(n).decode('utf-8') for n in z.namelist()}))",
      ].join("\n");
      const out = execFileSync(hasPython!, ["-I", "-c", script, path], { encoding: "utf8" });
      expect(JSON.parse(out)).toEqual({ "README.txt": "Placeholder\n", "draft/कविता.txt": verse });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
