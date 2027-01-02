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
  // Hex values and aliases (`--ink-muted: var(--muted)`); aliases are resolved per theme below.
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6}|var\(--[\w-]+\))/g)].map((m) => [
      m[1]!,
      m[2]!,
    ]),
  );
}

/** Resolves `var(--name)` aliases against the theme's own values. */
function resolve(theme: Record<string, string>): Record<string, string> {
  const value = (name: string, seen = new Set<string>()): string => {
    const raw = theme[name];
    if (raw === undefined) throw new Error(`Unknown token --${name}`);
    const alias = /^var\(--([\w-]+)\)$/.exec(raw)?.[1];
    if (!alias) return raw;
    if (seen.has(name)) throw new Error(`Circular token --${name}`);
    return value(alias, seen.add(name));
  };
  return Object.fromEntries(Object.keys(theme).map((name) => [name, value(name)]));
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

const rawLight = tokens(":root");
const light = resolve(rawLight);
const dark = resolve({ ...rawLight, ...tokens('[data-theme="dark"]') });

/** [foreground, background, minimum ratio] */
const PAIRS: [string, string, number][] = [
  ["ink", "paper", 7], // body text: aim for AAA
  ["ink", "surface", 4.5],
  ["muted", "paper", 4.5],
  ["muted", "surface", 4.5],
  ["signature-text", "paper", 4.5], // small scarlet text
  ["signature-text", "surface", 4.5],
  ["interactive", "paper", 4.5], // small interactive scarlet (owner, 2026-12-28)
  ["signature", "surface", 3], // bright scarlet icons on the quiet surface
  ["signature", "paper", 3], // scarlet: rules, icons, indicators and large text only
  ["focus", "paper", 3], // focus ring (non-text, WCAG 1.4.11)
  ["focus", "surface", 3],
  ["control-border", "paper", 3], // form-field boundaries (WCAG 1.4.11)
  ["paper", "ink", 4.5], // buttons, preview notice, ink spine
  ["ink", "rule", 4.5], // text on a rule-coloured spine
  ["on-night", "night", 4.5], // manga covers, night spine
  ["danger", "paper", 4.5], // form errors
  ["cover-ink-light", "cover-1", 4.5], // titles on typographic covers (P7-3)
  ["cover-ink-light", "cover-2", 4.5],
  ["cover-ink-dark", "cover-3", 4.5],
  // Earlier names, now aliases: the components that still use them stay accessible.
  ["ink-muted", "paper", 4.5],
  ["ink-muted", "surface", 4.5],
  ["sepia-text", "paper", 4.5],
  ["sepia", "paper", 3],
  ["paper", "sepia-text", 4.5],
  ["ink", "parchment", 4.5],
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
