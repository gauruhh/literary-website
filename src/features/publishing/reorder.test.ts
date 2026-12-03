import { describe, expect, it } from "vitest";
import { canMove, focusAfterMove, moveMessage } from "./reorder";

describe("canMove", () => {
  it("allows only moves that stay inside the list", () => {
    expect(canMove(0, 3, -1)).toBe(false);
    expect(canMove(0, 3, 1)).toBe(true);
    expect(canMove(1, 3, -1)).toBe(true);
    expect(canMove(1, 3, 1)).toBe(true);
    expect(canMove(2, 3, -1)).toBe(true);
    expect(canMove(2, 3, 1)).toBe(false);
  });

  it("allows no move in a list of one", () => {
    expect(canMove(0, 1, -1)).toBe(false);
    expect(canMove(0, 1, 1)).toBe(false);
  });
});

describe("focusAfterMove", () => {
  it("keeps the same arrow while the item can keep moving", () => {
    expect(focusAfterMove(1, 3, -1)).toBe("up");
    expect(focusAfterMove(1, 3, 1)).toBe("down");
  });

  it("switches to the opposite arrow at the top or the bottom", () => {
    expect(focusAfterMove(0, 3, -1)).toBe("down");
    expect(focusAfterMove(2, 3, 1)).toBe("up");
  });
});

describe("moveMessage", () => {
  it("names the item and its new position", () => {
    expect(
      moveMessage({
        title: "नमुना अध्याय (placeholder)",
        moved: true,
        direction: -1,
        position: 1,
        total: 3,
      }),
    ).toBe("“नमुना अध्याय (placeholder)” moved to position 1 of 3.");
  });

  it("says which end the item is already at", () => {
    const base = { title: "Placeholder", moved: false, position: 1, total: 2 } as const;
    expect(moveMessage({ ...base, direction: -1 })).toBe("“Placeholder” is already first.");
    expect(moveMessage({ ...base, direction: 1 })).toBe("“Placeholder” is already last.");
  });
});
