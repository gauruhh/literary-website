import { describe, expect, it } from "vitest";
import {
  baseMediaHeaders,
  contentDisposition,
  etagMatches,
  normaliseEtag,
  parseRange,
} from "./http";

describe("parseRange (one range; RFC 9110)", () => {
  const size = 1000;
  it.each([
    [null, { kind: "full" }],
    ["bytes=0-99", { kind: "partial", range: { start: 0, end: 99 } }],
    ["bytes=900-", { kind: "partial", range: { start: 900, end: 999 } }],
    ["bytes=900-5000", { kind: "partial", range: { start: 900, end: 999 } }],
    ["bytes=-100", { kind: "partial", range: { start: 900, end: 999 } }],
    ["bytes=-5000", { kind: "partial", range: { start: 0, end: 999 } }],
    ["bytes=999-999", { kind: "partial", range: { start: 999, end: 999 } }],
    ["bytes=1000-", { kind: "unsatisfiable" }],
    ["bytes=5000-6000", { kind: "unsatisfiable" }],
    ["bytes=-0", { kind: "unsatisfiable" }],
    // Ignored (the whole file is sent): several ranges, other units, bad syntax.
    ["bytes=0-1,5-6", { kind: "full" }],
    ["items=0-1", { kind: "full" }],
    ["bytes=5-1", { kind: "full" }],
    ["bytes=abc", { kind: "full" }],
    ["bytes=-", { kind: "full" }],
    ["bytes=99999999999999999999-", { kind: "full" }],
  ] as const)("%s", (header, expected) => {
    expect(parseRange(header, size)).toEqual(expected);
  });

  it("an empty file satisfies no range", () => {
    expect(parseRange("bytes=0-", 0)).toEqual({ kind: "unsatisfiable" });
  });
});

describe("ETags", () => {
  it("quotes Storage's tag and compares weakly", () => {
    expect(normaliseEtag("abc")).toBe('"abc"');
    expect(normaliseEtag('"abc"')).toBe('"abc"');
    expect(normaliseEtag('W/"abc"')).toBe('W/"abc"');
    expect(normaliseEtag("")).toBeNull();
    expect(etagMatches('"abc"', '"abc"')).toBe(true);
    expect(etagMatches('W/"abc"', '"abc"')).toBe(true);
    expect(etagMatches('"x", "abc"', '"abc"')).toBe(true);
    expect(etagMatches("*", '"abc"')).toBe(true);
    expect(etagMatches('"abd"', '"abc"')).toBe(false);
    expect(etagMatches(null, '"abc"')).toBe(false);
    expect(etagMatches('"abc"', null)).toBe(false);
  });
});

describe("contentDisposition: safe whatever the stored name", () => {
  it("keeps a plain name", () => {
    expect(contentDisposition("attachment", "page-01.png", "png")).toBe(
      `attachment; filename="page-01.png"; filename*=UTF-8''page-01.png`,
    );
  });

  it("encodes Nepali names and gives an ASCII fallback", () => {
    const value = contentDisposition("attachment", "पृष्ठ १.png", "png");
    expect(value).toMatch(/^attachment; filename="[\x20-\x7e]*"; filename\*=UTF-8''/);
    expect(value).toContain(encodeURIComponent("पृष्ठ"));
  });

  it("cannot break out of the header", () => {
    const value = contentDisposition(
      "attachment",
      'a"; filename=evil.html\r\nX-Evil: 1\/..',
      "png",
    );
    expect(value).not.toMatch(/[\r\n]/);
    // Exactly two parameters; the fallback is one quoted string with no quote inside it.
    expect(value.split(";").length).toBe(3);
    expect(value.match(/filename="/g)).toHaveLength(1);
    expect(/filename="([^"]*)";/.exec(value)?.[1]).not.toMatch(/["\\;]/);
    expect(value).not.toContain("/");
  });

  it("falls back when nothing printable is left", () => {
    expect(contentDisposition("inline", "\u0000\u0001", "pdf")).toBe(
      `inline; filename="file.pdf"; filename*=UTF-8''file.pdf`,
    );
  });
});

describe("baseMediaHeaders", () => {
  it("never lets a browser guess the type or run anything", () => {
    const image = baseMediaHeaders("image/webp");
    expect(image["X-Content-Type-Options"]).toBe("nosniff");
    expect(image["Content-Type"]).toBe("image/webp");
    expect(image["Content-Security-Policy"]).toMatch(/default-src 'none'.*sandbox/);
    const pdf = baseMediaHeaders("application/pdf");
    expect(pdf["Content-Security-Policy"]).toMatch(/^default-src 'none'/);
  });
});
