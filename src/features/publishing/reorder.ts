/*
 * Rules for the keyboard-accessible ordering lists (chapters of a work, works of a collection).
 * Pure functions, shared by the client component and its unit tests.
 */

export type Direction = -1 | 1;
export type Control = "up" | "down" | "action";

/** Whether the item at `index` (0-based) can move one place in `direction`. */
export function canMove(index: number, total: number, direction: Direction): boolean {
  return direction < 0 ? index > 0 : index < total - 1;
}

/**
 * The arrow that keeps keyboard focus after a move, so that pressing Enter again repeats the
 * move: the same arrow on the same item, or the opposite arrow once the item has reached the
 * top or the bottom of the list (where the same arrow is no longer available).
 */
export function focusAfterMove(index: number, total: number, direction: Direction): "up" | "down" {
  if (canMove(index, total, direction)) return direction < 0 ? "up" : "down";
  return direction < 0 ? "down" : "up";
}

/** What the single message area says after a move (positions are 1-based for people). */
export function moveMessage({
  title,
  moved,
  direction,
  position,
  total,
}: {
  title: string;
  moved: boolean;
  direction: Direction;
  position: number;
  total: number;
}): string {
  if (moved) return `“${title}” moved to position ${position} of ${total}.`;
  return `“${title}” is already ${direction < 0 ? "first" : "last"}.`;
}
