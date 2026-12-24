import { describe, expect, it } from "vitest";
import { arrangeThreads, SHOWN_THREADS } from "./thread";

// Placeholder comments only: ids and order, no text.
type C = { id: string; parentId: string | null };
const top = (id: string): C => ({ id, parentId: null });
const reply = (id: string, parentId: string): C => ({ id, parentId });
const ids = (threads: { comment: C; replies: C[] }[]) =>
  threads.map((t) => [t.comment.id, ...t.replies.map((r) => r.id)]);

describe("arrangeThreads (newest first; owner, 2026-12-17)", () => {
  it("shows nothing for no comments", () => {
    expect(arrangeThreads([])).toEqual({ shown: [], rest: [] });
  });

  it("shows one comment and no disclosure", () => {
    const { shown, rest } = arrangeThreads([top("a")]);
    expect(ids(shown)).toEqual([["a"]]);
    expect(rest).toEqual([]);
  });

  it("shows exactly three threads without a disclosure", () => {
    const { shown, rest } = arrangeThreads([top("c"), top("b"), top("a")]);
    expect(SHOWN_THREADS).toBe(3);
    expect(ids(shown)).toEqual([["c"], ["b"], ["a"]]);
    expect(rest).toEqual([]);
  });

  it("puts the fourth and older threads behind the disclosure, newest first", () => {
    const { shown, rest } = arrangeThreads([top("e"), top("d"), top("c"), top("b"), top("a")]);
    expect(ids(shown)).toEqual([["e"], ["d"], ["c"]]);
    expect(ids(rest)).toEqual([["b"], ["a"]]);
  });

  it("keeps replies under their comment, oldest first, and does not count them as threads", () => {
    // Newest first, as queries.ts returns them: r3 and r2 answer a, r1 answers b.
    const input = [
      reply("r3", "a"),
      top("d"),
      reply("r2", "a"),
      top("c"),
      reply("r1", "b"),
      top("b"),
      top("a"),
    ];
    const { shown, rest } = arrangeThreads(input);
    expect(ids(shown)).toEqual([["d"], ["c"], ["b", "r1"]]);
    expect(ids(rest)).toEqual([["a", "r2", "r3"]]);
  });

  it("shows a reply whose comment is not public as a thread of its own, as before", () => {
    const { shown } = arrangeThreads([reply("r", "hidden"), top("a")]);
    expect(ids(shown)).toEqual([["r"], ["a"]]);
  });

  it("keeps every comment of a long list exactly once", () => {
    const input: C[] = [];
    for (let i = 400; i > 0; i -= 1) {
      input.push(i % 4 === 0 ? reply(`r${i}`, `t${i - 1}`) : top(`t${i}`));
    }
    const { shown, rest } = arrangeThreads(input);
    const all = [...shown, ...rest].flatMap((t) => [t.comment, ...t.replies]);
    expect(all).toHaveLength(400);
    expect(new Set(all.map((c) => c.id)).size).toBe(400);
    expect(shown).toHaveLength(3);
  });
});
