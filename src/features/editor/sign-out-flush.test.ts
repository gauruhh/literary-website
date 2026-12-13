import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushBeforeSignOut, registerSignOutFlush } from "./sign-out-flush";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("flushBeforeSignOut (OI-43 R3)", () => {
  it("waits for every open editor's flush", async () => {
    const done: string[] = [];
    const off = [
      registerSignOutFlush(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
        done.push("one");
      }),
      registerSignOutFlush(async () => {
        done.push("two");
      }),
    ];
    const flushed = flushBeforeSignOut();
    await vi.advanceTimersByTimeAsync(100);
    await flushed;
    expect(done.sort()).toEqual(["one", "two"]);
    off.forEach((unregister) => unregister());
  });

  it("never hangs sign-out, and a failing flush does not stop the others", async () => {
    const done: string[] = [];
    const off = [
      registerSignOutFlush(() => new Promise(() => undefined)), // never settles
      registerSignOutFlush(async () => {
        throw new Error("Placeholder failure");
      }),
      registerSignOutFlush(async () => {
        done.push("ran");
      }),
    ];
    const flushed = flushBeforeSignOut(5_000);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(flushed).resolves.toBeUndefined();
    expect(done).toEqual(["ran"]);
    off.forEach((unregister) => unregister());
  });

  it("forgets an editor once it unregisters", async () => {
    const flush = vi.fn(async () => undefined);
    registerSignOutFlush(flush)();
    await flushBeforeSignOut();
    expect(flush).not.toHaveBeenCalled();
  });
});
