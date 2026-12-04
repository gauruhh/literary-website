import { describe, expect, it } from "vitest";
import { Limiter } from "./limiter";

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("Limiter", () => {
  it("runs one at a time, in order, and refuses beyond the queue", async () => {
    const limiter = new Limiter(1, 2);
    const order: string[] = [];
    let active = 0;
    let maxActive = 0;
    const job = (name: string) => async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      order.push(`start ${name}`);
      await tick();
      order.push(`end ${name}`);
      active -= 1;
      return name;
    };
    const results = await Promise.all([
      limiter.run(job("a")),
      limiter.run(job("b")),
      limiter.run(job("c")),
      limiter.run(job("d")), // the queue (2) is full
    ]);
    expect(results).toEqual([
      { busy: false, value: "a" },
      { busy: false, value: "b" },
      { busy: false, value: "c" },
      { busy: true },
    ]);
    expect(maxActive).toBe(1);
    expect(order).toEqual(["start a", "end a", "start b", "end b", "start c", "end c"]);
  });

  it("frees the slot when a task fails", async () => {
    const limiter = new Limiter(1, 0);
    await expect(
      limiter.run(async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await limiter.run(async () => 1)).toEqual({ busy: false, value: 1 });
  });
});
