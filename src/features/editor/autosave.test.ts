import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTOSAVE_TIMING,
  AutosaveController,
  type AutosaveState,
  type SaveMode,
  type SaveResult,
} from "./autosave";

type Call = {
  mode: SaveMode;
  expected: number;
  content?: unknown;
  resolve: (result: SaveResult) => void;
  reject: (error: unknown) => void;
};

function setup(initialVersion = 1, online = { value: true }) {
  const calls: Call[] = [];
  const text = { value: "placeholder text" as unknown };
  const states: AutosaveState[] = [];
  const saved: [number, number][] = [];
  const controller = new AutosaveController(
    {
      save: (mode, expected, content) =>
        new Promise<SaveResult>((resolve, reject) =>
          calls.push({ mode, expected, content, resolve, reject }),
        ),
      capture: () => text.value,
      onState: (state) => states.push(state),
      onSaved: (seq, version) => saved.push([seq, version]),
      isOnline: () => online.value,
    },
    initialVersion,
  );
  const last = () => states[states.length - 1]!;
  return { controller, calls, states, saved, last, online, text };
}

const ok = (version: number): SaveResult => ({ kind: "saved", version, savedAt: `t${version}` });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("AutosaveController", () => {
  it("saves 1 s after typing stops, with the version it last saw", async () => {
    const { controller, calls, last, saved } = setup(3);
    controller.change();
    expect(last()).toEqual({ kind: "dirty" });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs - 1);
    expect(calls).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toMatchObject([{ mode: "autosave", expected: 3 }]);
    expect(last()).toEqual({ kind: "saving" });
    calls[0]!.resolve(ok(4));
    await vi.runOnlyPendingTimersAsync();
    expect(last()).toEqual({ kind: "saved", savedAt: "t4" });
    expect(saved).toEqual([[1, 4]]);
    expect(controller.currentVersion).toBe(4);
    expect(controller.hasUnsavedChanges).toBe(false);
  });

  it("saves at least every 5 s during continuous typing", async () => {
    const { controller, calls } = setup();
    for (let elapsed = 0; elapsed < AUTOSAVE_TIMING.maxWaitMs; elapsed += 500) {
      controller.change();
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(calls).toHaveLength(1);
  });

  it("runs one save at a time and saves later changes right after", async () => {
    const { controller, calls, last, saved } = setup(1);
    controller.change();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
    controller.change(); // typed while saving
    controller.saveNow(); // and pressed Save
    expect(calls).toHaveLength(1);
    calls[0]!.resolve(ok(2));
    await vi.advanceTimersByTimeAsync(0);
    expect(saved).toEqual([[1, 2]]); // the first save covered change 1 only
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ mode: "manual", expected: 2 });
    calls[1]!.resolve(ok(3));
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toEqual({ kind: "saved", savedAt: "t3" });
    expect(saved).toEqual([
      [1, 2],
      [2, 3],
    ]);
  });

  it("stops on a conflict and never overwrites until the author chooses", async () => {
    const { controller, calls, last } = setup(5);
    controller.change();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
    calls[0]!.resolve({ kind: "conflict", version: 7, savedAt: "other" });
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toEqual({ kind: "conflict", serverVersion: 7, serverSavedAt: "other" });
    expect(controller.hasUnsavedChanges).toBe(true);

    // More typing, Save and Retry all wait for the decision.
    controller.change();
    controller.saveNow();
    controller.retry();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toHaveLength(1);

    controller.keepMine();
    expect(calls[1]).toMatchObject({ mode: "overwrite", expected: 7 });
    calls[1]!.resolve(ok(8));
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toEqual({ kind: "saved", savedAt: "t8" });
  });

  it("taking the saved version resets to it", async () => {
    const { controller, calls, last } = setup(5);
    controller.change();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
    calls[0]!.resolve({ kind: "conflict", version: 7, savedAt: "other" });
    await vi.advanceTimersByTimeAsync(0);
    controller.reset(7, "other");
    expect(last()).toEqual({ kind: "saved", savedAt: "other" });
    expect(controller.hasUnsavedChanges).toBe(false);
    controller.change();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
    expect(calls[1]).toMatchObject({ mode: "autosave", expected: 7 });
  });

  it("goes offline when the network fails, keeps the changes, and retries", async () => {
    const online = { value: false };
    const { controller, calls, last } = setup(1, online);
    controller.change();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
    calls[0]!.reject(new TypeError("Failed to fetch"));
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toEqual({ kind: "offline" });
    expect(controller.hasUnsavedChanges).toBe(true);

    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.offlineRetryMs);
    expect(calls).toHaveLength(2);
    online.value = true;
    calls[1]!.resolve(ok(2));
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toEqual({ kind: "saved", savedAt: "t2" });
  });

  it("reports a failed save, retries with back-off, and can be retried by hand", async () => {
    const { controller, calls, last } = setup(1);
    controller.change();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
    calls[0]!.resolve({ kind: "error", message: "The draft could not be saved.", retry: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toEqual({ kind: "error", message: "The draft could not be saved." });

    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.errorRetryMs[0]);
    expect(calls).toHaveLength(2);
    calls[1]!.resolve({ kind: "error", message: "Again.", retry: true });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.errorRetryMs[0]);
    expect(calls).toHaveLength(2); // second delay is longer
    controller.retry();
    expect(calls).toHaveLength(3);
    calls[2]!.resolve(ok(2));
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toEqual({ kind: "saved", savedAt: "t2" });
  });

  it("a thrown error while online is a failed save, not offline", async () => {
    const { controller, calls, last } = setup(1);
    controller.change();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
    calls[0]!.reject(new Error("500"));
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toMatchObject({ kind: "error" });
  });

  it("does not retry errors that cannot succeed (for example an ended session)", async () => {
    const { controller, calls } = setup(1);
    controller.change();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
    calls[0]!.resolve({ kind: "error", message: "Session ended.", retry: false });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(calls).toHaveLength(1);
  });

  it("adopting a recovered copy saves it against the copy's base version", async () => {
    const { controller, calls } = setup(9);
    controller.adopt(4);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
    expect(calls[0]).toMatchObject({ mode: "autosave", expected: 4 });
  });

  describe("close (OI-43: the editor goes away without unloading the page)", () => {
    it("sends an unsaved change at once, with the text captured at that moment", async () => {
      const { controller, calls, text } = setup(7);
      controller.change();
      text.value = "placeholder typed just before leaving";
      controller.close();
      expect(calls).toMatchObject([
        { mode: "autosave", expected: 7, content: "placeholder typed just before leaving" },
      ]);
      text.value = "changed after closing";
      await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.maxWaitMs * 2);
      expect(calls).toHaveLength(1); // no timer survives the close
    });

    it("sends nothing when everything is saved", async () => {
      const { controller, calls } = setup();
      controller.change();
      await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
      calls[0]!.resolve(ok(2));
      await vi.runOnlyPendingTimersAsync();
      controller.close();
      expect(calls).toHaveLength(1);
    });

    it("never overwrites a conflict", async () => {
      const { controller, calls } = setup(1);
      controller.change();
      await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
      calls[0]!.resolve({ kind: "conflict", version: 5, savedAt: "t5" });
      await vi.runOnlyPendingTimersAsync();
      controller.change();
      controller.close();
      expect(calls).toHaveLength(1);
    });

    it("waits for a save in flight, then sends later changes with its new version", async () => {
      const { controller, calls, text } = setup(1);
      controller.change();
      await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
      expect(calls).toHaveLength(1);
      controller.change();
      text.value = "placeholder typed while saving";
      controller.close();
      expect(calls).toHaveLength(1);
      calls[0]!.resolve(ok(2));
      await vi.runOnlyPendingTimersAsync();
      expect(calls).toHaveLength(2);
      expect(calls[1]).toMatchObject({
        mode: "autosave",
        expected: 2,
        content: "placeholder typed while saving",
      });
    });

    it("adds nothing when the save in flight already covers every change", async () => {
      const { controller, calls } = setup(1);
      controller.change();
      await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
      controller.close();
      calls[0]!.resolve(ok(2));
      await vi.runOnlyPendingTimersAsync();
      expect(calls).toHaveLength(1);
    });

    it("swallows a failed final save (the local recovery copy keeps the text)", async () => {
      const { controller, calls } = setup(1);
      controller.change();
      controller.close();
      calls[0]!.reject(new TypeError("Failed to fetch"));
      await vi.runOnlyPendingTimersAsync();
      expect(calls).toHaveLength(1);
    });
  });

  describe("flush (OI-43 R3: save before signing out)", () => {
    it("resolves at once when everything is saved", async () => {
      const { controller, calls } = setup();
      await expect(controller.flush()).resolves.toBe(true);
      expect(calls).toHaveLength(0);
    });

    it("saves an unsaved change immediately, without waiting for the autosave delay", async () => {
      const { controller, calls } = setup(3);
      controller.change();
      const flushed = controller.flush();
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toMatchObject([{ mode: "autosave", expected: 3 }]);
      calls[0]!.resolve(ok(4));
      await expect(flushed).resolves.toBe(true);
      expect(controller.hasUnsavedChanges).toBe(false);
    });

    it("waits for a save in flight, then saves the changes made after it", async () => {
      const { controller, calls } = setup(1);
      controller.change();
      await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
      controller.change(); // typed while the first save is in flight
      const flushed = controller.flush();
      calls[0]!.resolve(ok(2));
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toHaveLength(2);
      expect(calls[1]).toMatchObject({ expected: 2 });
      calls[1]!.resolve(ok(3));
      await expect(flushed).resolves.toBe(true);
    });

    it("reports failure when the save is refused, so sign-out can warn", async () => {
      const { controller, calls } = setup(1);
      controller.change();
      const flushed = controller.flush();
      await vi.advanceTimersByTimeAsync(0);
      calls[0]!.resolve({ kind: "error", message: "Placeholder failure", retry: true });
      await expect(flushed).resolves.toBe(false);
      expect(controller.hasUnsavedChanges).toBe(true);
    });

    it("never overwrites a conflict", async () => {
      const { controller, calls } = setup(1);
      controller.change();
      await vi.advanceTimersByTimeAsync(AUTOSAVE_TIMING.idleMs);
      calls[0]!.resolve({ kind: "conflict", version: 5, savedAt: "t5" });
      await vi.runOnlyPendingTimersAsync();
      controller.change();
      await expect(controller.flush()).resolves.toBe(false);
      expect(calls).toHaveLength(1);
    });
  });
});
