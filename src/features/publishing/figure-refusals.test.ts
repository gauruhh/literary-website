import { describe, expect, it } from "vitest";
import { FIGURE_PUBLISH_REFUSAL } from "./figure-refusals";

describe("FIGURE_PUBLISH_REFUSAL", () => {
  it("matches exactly the four messages of migration 16", () => {
    for (const message of [
      "Image 1 has no image chosen.",
      "Image 2 is not an image of this work.",
      "Image 3 needs alternative text, or must be marked decorative.",
      "Image 12 is marked decorative, so its alternative text must be empty.",
    ]) {
      expect(FIGURE_PUBLISH_REFUSAL.test(message)).toBe(true);
    }
  });

  it("matches nothing else", () => {
    for (const message of [
      "There is no text to publish.",
      "Image 1 has no image chosen. Extra",
      "Image x is not an image of this work.",
      'duplicate key value violates unique constraint "media_pkey"',
    ]) {
      expect(FIGURE_PUBLISH_REFUSAL.test(message)).toBe(false);
    }
  });
});
