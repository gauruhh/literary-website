import { createHmac, randomBytes } from "node:crypto";

// A new key with every start: the counters hold no address that could be read back.
const salt = randomBytes(32);
export const mark = (kind: string, value: string) =>
  `${kind}:${createHmac("sha256", salt).update(value).digest("base64url")}`;

/**
 * How often messages may be sent: a sliding window, kept in this server's memory. Enough to stop
 * a script hammering one server; it starts empty after a restart and is not shared between
 * servers, so the hosting platform's own limit is added in Phase 8 (gauruh-email-setup.md).
 * Keys are never stored as given: the caller passes a hash (`mark`).
 */
type Rule = { most: number; within: number };

export function createLimiter(now: () => number = Date.now) {
  const seen = new Map<string, number[]>();
  return {
    /** Counts this attempt and answers whether it may go on; a refused one is not counted. */
    allow(keys: readonly (readonly [string, Rule])[]): boolean {
      const time = now();
      const recent = keys.map(([key, rule]) =>
        (seen.get(key) ?? []).filter((at) => time - at < rule.within),
      );
      if (recent.some((times, index) => times.length >= keys[index]![1].most)) return false;
      keys.forEach(([key], index) => seen.set(key, [...recent[index]!, time]));
      // Old keys do not pile up.
      if (seen.size > 5000) {
        const longest = Math.max(...keys.map(([, rule]) => rule.within));
        for (const [key, times] of seen) {
          if (time - (times.at(-1) ?? 0) >= longest) seen.delete(key);
        }
      }
      return true;
    },
  };
}
