import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearExistenceCache,
  existenceQuery,
  parsePublicAddress,
  publicAddressExists,
} from "./public-address";

const env = { url: "https://example.supabase.test", key: "publishable-test-key" };
const rows = (n: number) =>
  Promise.resolve(new Response(JSON.stringify(Array.from({ length: n }, () => ({ id: "x" })))));

beforeEach(() => clearExistenceCache());

describe("parsePublicAddress", () => {
  it("recognises works, chapters and collections in both locales", () => {
    expect(parsePublicAddress("/ne/works/a-poem")).toEqual({
      kind: "work",
      locale: "ne",
      work: "a-poem",
    });
    expect(parsePublicAddress("/en/works/a-story/chapter-2/")).toEqual({
      kind: "chapter",
      locale: "en",
      work: "a-story",
      chapter: "chapter-2",
    });
    expect(parsePublicAddress("/ne/collections/series-1")).toEqual({
      kind: "collection",
      locale: "ne",
      collection: "series-1",
    });
  });

  it("ignores every other page", () => {
    for (const path of [
      "/ne",
      "/en/poetry",
      "/ne/works",
      "/fr/works/a",
      "/ne/collections/a/b",
      "/ne/works/a/b/c",
      "/admin/works/a",
      "/media/123",
    ]) {
      expect(parsePublicAddress(path), path).toBeNull();
    }
  });
});

describe("existenceQuery", () => {
  it("asks only for an id, under the same conditions as the reading queries", () => {
    expect(existenceQuery({ kind: "work", locale: "ne", work: "a-poem" })).toBe(
      "works?select=id&slug=eq.a-poem&title=not.is.null&published_at=not.is.null&limit=1",
    );
    expect(
      existenceQuery({ kind: "chapter", locale: "en", work: "a-story", chapter: "two" }),
    ).toContain("work_sections!inner(id)");
    expect(existenceQuery({ kind: "collection", locale: "ne", collection: "s" })).toBe(
      "collections?select=id&slug=eq.s&limit=1",
    );
  });

  it("refuses anything that is not a slug, so nothing reaches the query string", () => {
    for (const bad of ["A", "a b", "a&slug=neq.x", "a,b", "-a", "a--b", "x".repeat(121)]) {
      expect(existenceQuery({ kind: "work", locale: "ne", work: bad }), bad).toBeNull();
      expect(
        existenceQuery({ kind: "chapter", locale: "ne", work: "ok", chapter: bad }),
        bad,
      ).toBeNull();
    }
  });
});

describe("publicAddressExists", () => {
  const work = { kind: "work", locale: "ne", work: "a-poem" } as const;

  it("answers exists or missing from the row count, with only the publishable key", async () => {
    const fetcher = vi.fn(() => rows(1));
    expect(await publicAddressExists(work, env, fetcher)).toBe("exists");
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${env.url}/rest/v1/${existenceQuery(work)}`);
    expect(init.headers).toEqual({ apikey: env.key, Accept: "application/json" });
    expect(await publicAddressExists({ ...work, work: "other" }, env, () => rows(0))).toBe(
      "missing",
    );
  });

  it("answers missing for an invalid slug without asking the database", async () => {
    const fetcher = vi.fn(() => rows(1));
    expect(await publicAddressExists({ ...work, work: "Bad Slug" }, env, fetcher)).toBe("missing");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fails open: errors, bad answers and timeouts are unknown and not cached", async () => {
    expect(
      await publicAddressExists(work, env, () =>
        Promise.resolve(new Response("", { status: 503 })),
      ),
    ).toBe("unknown");
    expect(
      await publicAddressExists(work, env, () => Promise.resolve(new Response('{"a":1}'))),
    ).toBe("unknown");
    expect(await publicAddressExists(work, env, () => Promise.reject(new Error("down")))).toBe(
      "unknown",
    );
    const fetcher = vi.fn(() => rows(1));
    expect(await publicAddressExists(work, env, fetcher)).toBe("exists");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("caches only exists, for 5 s; missing is asked again every time", async () => {
    let now = 0;
    const clock = () => now;
    const missing = vi.fn(() => rows(0));
    expect(await publicAddressExists(work, env, missing, clock)).toBe("missing");
    expect(await publicAddressExists(work, env, missing, clock)).toBe("missing");
    expect(missing).toHaveBeenCalledTimes(2);
    const published = vi.fn(() => rows(1));
    expect(await publicAddressExists(work, env, published, clock)).toBe("exists");
    now = 4_999;
    expect(await publicAddressExists(work, env, published, clock)).toBe("exists");
    expect(published).toHaveBeenCalledTimes(1);
    now = 5_001;
    expect(await publicAddressExists(work, env, missing, clock)).toBe("missing");
  });
});
