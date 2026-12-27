import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { cardMark, workCardPath } from "./address";
import { homeCard, workCard } from "./card";

vi.mock("server-only", () => ({}));

/** The size and kind of a card, and where the ink stands. */
async function look(card: Buffer) {
  const { width, height, format } = await sharp(card).metadata();
  const { data, info } = await sharp(card).raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => {
    const o = (y * info.width + x) * 3;
    return [data[o]!, data[o + 1]!, data[o + 2]!];
  };
  const isPaper = (x: number, y: number) =>
    at(x, y).every((value, i) => Math.abs(value - [0xf7, 0xf4, 0xec][i]!) < 12);
  return { width, height, format, at, isPaper };
}
const art = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#204060" } })
    .webp()
    .toBuffer();

describe("sharing cards", () => {
  it("are 1200 × 630 pictures, small enough for messaging apps", async () => {
    for (const card of [
      await homeCard("An independent literary space.", "en"),
      await workCard({ title: "Placeholder" }),
      await workCard({ title: "नमुना कविता", art: await art(800, 1200) }),
    ]) {
      expect(await look(card)).toMatchObject({ width: 1200, height: 630, format: "jpeg" });
      expect(card.length).toBeLessThan(300_000);
    }
  });

  it("show the whole artwork: a tall one at its own width, a wide one in the middle", async () => {
    const blue = (p: number[]) => p[2]! > 80 && p[0]! < 60;
    const tall = await look(await workCard({ title: "Placeholder", art: await art(800, 1200) }));
    // 630 high is 420 wide: nothing cut, nothing stretched.
    expect([blue(tall.at(5, 5)), blue(tall.at(412, 624)), tall.isPaper(428, 5)]).toEqual([
      true,
      true,
      true,
    ]);
    const wide = await look(await workCard({ title: "Placeholder", art: await art(1600, 800) }));
    expect([blue(wide.at(315, 315)), blue(wide.at(315, 100)), blue(wide.at(622, 315))]).toEqual([
      true,
      false,
      true,
    ]);
  });

  it("keep very long titles, in either script, inside the card", async () => {
    for (const title of [
      "A long placeholder title & <more> ".repeat(9),
      "लामो नमुना शीर्षक ".repeat(16),
    ]) {
      const card = await look(await workCard({ title, art: await art(1000, 1000) }));
      for (let i = 0; i < 40; i += 1) {
        expect(card.isPaper(1190, i * 15)).toBe(true);
        expect(card.isPaper(640 + i * 13, 624)).toBe(true);
      }
    }
  }, 30_000);

  it("have a new address when the title or the cover changes, and only then", () => {
    const path = workCardPath("placeholder", "Title", "c1");
    expect(path).toBe(workCardPath("placeholder", "Title", "c1"));
    expect(path).toMatch(/^\/share\/works\/placeholder\.jpg\?v=[0-9a-f]{10}$/);
    expect(cardMark("Title", "c2")).not.toBe(cardMark("Title", "c1"));
    expect(cardMark("Title 2", "c1")).not.toBe(cardMark("Title", "c1"));
  });
});
