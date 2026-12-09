/*
 * Resume position (Phase 4 R3): where a reader stopped in a work with chapters. Kept only in
 * the reader's own browser (localStorage); nothing is sent to the server.
 */

export type ResumePoint = { chapter: string; scroll: number };

export const resumeKey = (workId: string) => `resume:${workId}`;
/** Set when the reader follows the "continue reading" link, so the chapter restores the scroll. */
export const RESUME_REQUEST_KEY = "resume:request";

export function parseResumePoint(raw: string | null): ResumePoint | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { chapter, scroll } = value as Record<string, unknown>;
    if (typeof chapter !== "string" || !/^[a-z0-9-]{1,120}$/.test(chapter)) return null;
    const fraction = typeof scroll === "number" && Number.isFinite(scroll) ? scroll : 0;
    return { chapter, scroll: Math.min(1, Math.max(0, fraction)) };
  } catch {
    return null;
  }
}

/** How far down the page the reader is, from 0 to 1. */
export function scrollFraction(scrollY: number, scrollHeight: number, viewport: number): number {
  const range = scrollHeight - viewport;
  return range > 0 ? Math.min(1, Math.max(0, scrollY / range)) : 0;
}
