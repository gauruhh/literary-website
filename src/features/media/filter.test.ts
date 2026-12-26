import { describe, expect, it } from "vitest";
import { filterMedia, mediaHref, parseMediaFilter } from "./filter";

const items = [
  { id: "a", kind: "image", filename: "Placeholder-Cover.png", derived: [] },
  { id: "b", kind: "image", filename: "नमुना.jpg", derived: [{ id: "b-960" }] },
  { id: "c", kind: "pdf", filename: "placeholder.pdf", derived: [] },
];
const ids = (q: string, show: string, used: Set<string> | null = new Set(["a"])) =>
  filterMedia(items, parseMediaFilter({ q, show }), used).map((item) => item.id);

describe("the media library's filter", () => {
  it("reads the address and ignores anything unknown", () => {
    expect(parseMediaFilter({ q: " x ", show: "pdf" })).toEqual({ q: "x", show: "pdf" });
    expect(parseMediaFilter({ q: ["x"], show: "toString" })).toEqual({ q: "", show: "all" });
  });

  it("finds by name and type", () => {
    expect(ids("", "all")).toEqual(["a", "b", "c"]);
    expect(ids("PLACEHOLDER", "all")).toEqual(["a", "c"]);
    expect(ids("नमुना", "image")).toEqual(["b"]);
    expect(ids("", "pdf")).toEqual(["c"]);
  });

  it("calls a file unused only when that is known", () => {
    expect(ids("", "unused")).toEqual(["b", "c"]);
    expect(ids("", "unused", null)).toEqual([]);
    // A manga page names a prepared copy, never the original.
    expect(ids("", "unused", new Set(["b-960"]))).toEqual(["a", "c"]);
  });

  it("keeps the rest of the filter in the address", () => {
    expect(mediaHref({ q: "x", show: "pdf" }, { show: "all" })).toBe("/admin/media?q=x");
    expect(mediaHref({ q: "", show: "all" }, {})).toBe("/admin/media");
  });
});
