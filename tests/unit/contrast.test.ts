import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Guards DESIGN.md §2: text/background token pairs must meet WCAG 2.2 AA in both themes.
 * Reads the real stylesheet so a token change that breaks contrast fails CI.
 */
const css = readFileSync(
  fileURLToPath(new URL("../../src/styles/globals.css", import.meta.url)),
  "utf8",
);

function tokens(selector: string): Record<string, string> {
  const escaped = selector.replace(/[[\]"]/g, (c) => `\\${c}`);
  const block = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1];
  if (!block) throw new Error(`No CSS block for ${selector}`);
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1]!, m[2]!]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const light = tokens(":root");
const dark = { ...light, ...tokens('[data-theme="dark"]') };

/** [foreground, background, minimum ratio] */
const PAIRS: [string, string, number][] = [
  ["ink", "paper", 7], // body text: aim for AAA
  ["ink", "surface", 4.5],
  ["ink-muted", "paper", 4.5],
  ["ink-muted", "surface", 4.5],
  ["sepia-text", "paper", 4.5], // links / small sepia text
  ["sepia", "paper", 3], // large text & ornaments only
  ["paper", "ink", 4.5], // preview notice, ink spine
  ["paper", "sepia-text", 4.5], // sepia spine
  ["ink", "parchment", 4.5], // parchment spine
  ["on-night", "night", 4.5], // manga covers, night spine
  ["danger", "paper", 4.5], // form errors
];

describe.each([
  ["light", light],
  ["dark", dark],
])("%s theme contrast (WCAG 2.2 AA)", (_name, theme) => {
  it.each(PAIRS)("%s on %s ≥ %s:1", (fg, bg, min) => {
    const ratio = contrast(theme[fg]!, theme[bg]!);
    expect(ratio).toBeGreaterThanOrEqual(min);
  });
});
