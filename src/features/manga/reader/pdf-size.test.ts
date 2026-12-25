import { describe, expect, it } from "vitest";
import { drawingScale, PIXEL_BUDGET, PIXEL_LIMIT } from "./pdf-size";

const A4 = { w: 595, h: 842 };
const pixels = (base: { w: number; h: number }, scale: number) => base.w * base.h * scale ** 2;

describe("how large a PDF page is drawn", () => {
  it("is as sharp as the screen at ordinary sizes, up to three device pixels", () => {
    expect(drawingScale(A4, 595, 1)).toBeCloseTo(1);
    expect(drawingScale(A4, 595, 2)).toBeCloseTo(2);
    expect(drawingScale(A4, 374, 4)).toBeCloseTo((374 / 595) * 3);
  });

  it("stays within the budget on a phone at 400%, still above two pixels per CSS pixel", () => {
    const scale = drawingScale(A4, 374 * 4, 3);
    expect(pixels(A4, scale)).toBeLessThanOrEqual(PIXEL_BUDGET * 1.0001);
    expect(scale / ((374 * 4) / A4.w)).toBeGreaterThan(2);
  });

  it("keeps the sharpness of a large screen at 400% (eight times the page, as before)", () => {
    expect(drawingScale(A4, 1400 * 4, 1)).toBeCloseTo(8, 1);
  });

  it("bounds very large pages", () => {
    const a1 = { w: 1684, h: 2384 };
    expect(pixels(a1, drawingScale(a1, 1400 * 4, 2))).toBeLessThanOrEqual(PIXEL_LIMIT * 1.0001);
  });
});
