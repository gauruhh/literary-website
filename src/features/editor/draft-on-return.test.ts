import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SaveResult } from "./autosave";
import { draftToOpen, followSave, forgetOpenedDrafts, type OpenedDraft } from "./draft-on-return";

const doc = (text: string) =>
  ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  }) as OpenedDraft["doc"];
const draft = (version: number, text = `Placeholder ${version}`): OpenedDraft => ({
  title: "Placeholder title",
  doc: doc(text),
  version,
  savedAt: "2026-12-26T00:00:00Z",
});
const saved = (version: number): SaveResult => ({
  kind: "saved",
  version,
  savedAt: "2026-12-26T00:00:01Z",
});
const never = () => Promise.reject(new Error("must not be asked"));

beforeEach(forgetOpenedDrafts);

describe("draftToOpen: coming back never shows older text", () => {
  it("opens the page's own draft the first time, without a request", async () => {
    const load = vi.fn(never);
    expect(await draftToOpen("work", draft(1), load)).toEqual({
      draft: draft(1),
      returning: false,
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("asks the server when the text is opened again: the page's draft is the old one", async () => {
    await draftToOpen("work", draft(1), never);
    const again = await draftToOpen("work", draft(1), async () => draft(4));
    expect(again).toEqual({ draft: draft(4), returning: true });
  });

  it("each text separately: a chapter opened for the first time uses its page", async () => {
    await draftToOpen("work", draft(1), never);
    expect((await draftToOpen("chapter", draft(2), never)).returning).toBe(false);
  });

  it("waits for the save sent on leaving, and for one more that follows it", async () => {
    await draftToOpen("work", draft(1), never);
    const order: string[] = [];
    let first!: (result: SaveResult) => void;
    let second!: (result: SaveResult) => void;
    void followSave(
      "work",
      { title: "Placeholder title", doc: doc("first") },
      new Promise((resolve) => (first = resolve)),
    ).then(() => {
      order.push("first");
      void followSave(
        "work",
        { title: "Placeholder title", doc: doc("second") },
        new Promise((resolve) => (second = resolve)),
      ).then(() => order.push("second"));
    });
    const opening = draftToOpen("work", draft(1), async () => {
      order.push("asked");
      return draft(3);
    });
    first(saved(2));
    await vi.waitFor(() => expect(order).toEqual(["first"]));
    second(saved(3));
    expect((await opening).draft.version).toBe(3);
    expect(order).toEqual(["first", "second", "asked"]);
  });

  it("without an answer it uses the newest text this tab has saved", async () => {
    await draftToOpen("work", draft(1), never);
    const sent = { title: "Placeholder new title", doc: doc("saved here") };
    await followSave("work", sent, Promise.resolve(saved(2)));
    for (const load of [never, async () => ({ error: "Placeholder refusal" })]) {
      const { draft: open } = await draftToOpen("work", draft(1), load);
      expect(open).toMatchObject({ ...sent, version: 2 });
    }
  });

  it("a server that never answers does not keep the editor closed", async () => {
    vi.useFakeTimers();
    await draftToOpen("work", draft(1), never);
    const opening = draftToOpen("work", draft(5), () => new Promise(() => undefined));
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await opening).draft).toEqual(draft(5));
    vi.useRealTimers();
  });

  it("a refused save changes nothing", async () => {
    await draftToOpen("work", draft(1), never);
    const conflict: SaveResult = { kind: "conflict", version: 9, savedAt: "" };
    await followSave("work", { title: "x", doc: doc("x") }, Promise.resolve(conflict));
    await followSave("work", { title: "x", doc: doc("x") }, never()).catch(() => undefined);
    expect((await draftToOpen("work", draft(1), never)).draft).toEqual(draft(1));
  });
});
