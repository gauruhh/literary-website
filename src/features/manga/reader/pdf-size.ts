/*
 * How large a PDF page is drawn (P7-6 A). Sharp at the size shown, up to 8 times the page's own
 * size as before, within a budget of pixels: a canvas takes 4 bytes for each, and a phone may
 * refuse very large ones.
 */

/** 16 megapixels (64 MB): enough for more than two device pixels per CSS pixel on any phone. */
export const PIXEL_BUDGET = 16_777_216;
/** Where one pixel per CSS pixel needs more than that (a large screen, far zoomed in). */
export const PIXEL_LIMIT = 2 * PIXEL_BUDGET;
/** A page's shape until it has been read (also the first size in reading.css). */
export const PORTRAIT = 0.7071;
const MAX_SCALE = 8;
const MAX_DENSITY = 3;

/** The scale to draw a page of `base` size (PDF points) shown `cssWidth` CSS pixels wide. */
export function drawingScale(
  base: { w: number; h: number },
  cssWidth: number,
  devicePixelRatio: number,
): number {
  const shown = cssWidth / base.w;
  const wanted = Math.min(shown * Math.min(devicePixelRatio || 1, MAX_DENSITY), MAX_SCALE);
  const area = base.w * base.h;
  const budget = Math.min(Math.max(PIXEL_BUDGET, shown * shown * area), PIXEL_LIMIT);
  return Math.min(wanted, Math.sqrt(budget / area));
}
