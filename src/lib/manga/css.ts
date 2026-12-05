import {
  containerProblem,
  declarationProblem,
  mediaProblem,
  selectorProblem,
  type StyleRule,
} from "./model";

/**
 * Serialises a validated stylesheet, scoped under one page container (plan 2.2 step 5). Every
 * rule is re-checked here, so a stylesheet that was never validated still cannot escape: a
 * rule that fails is left out. The text is written by our code only, from parts that cannot
 * contain `{`, `}`, `;`, `<`, `>`, `\` or `@`.
 */
export type ReaderTheme = "light" | "dark";

const SCHEME = /\(prefers-color-scheme: (dark|light)\)/;

/**
 * The media condition of a rule when the reader forces a theme: the author's own
 * `prefers-color-scheme` rules for that theme apply, those for the other theme do not.
 * Returns undefined for "no condition left" and null for "drop the rule".
 */
function themedMedia(media: string, theme: ReaderTheme): string | undefined | null {
  const match = SCHEME.exec(media);
  if (!match) return media;
  if (/,| or /.test(media)) return media; // combined conditions: left to the system setting
  if (match[1] !== theme) return null;
  const rest = media
    .split(" and ")
    .filter((part) => !SCHEME.test(part))
    .join(" and ");
  return rest === "" ? undefined : rest;
}

export function scopedCss(rules: readonly StyleRule[], scope: string, theme?: ReaderTheme): string {
  const out: string[] = [];
  for (const original of rules) {
    let rule = original;
    if (theme && rule.media !== undefined) {
      const media = themedMedia(rule.media, theme);
      if (media === null) continue;
      rule = { ...rule, media };
      if (media === undefined) delete rule.media;
    }
    const selectors = rule.sel
      .split(",")
      .map((selector) => selector.trim())
      .filter((selector) => selectorProblem(selector) === null)
      .map((selector) =>
        selector.startsWith(":scope") ? `${scope}${selector.slice(6)}` : `${scope} ${selector}`,
      );
    const declarations = rule.decl.filter(
      ([property, value]) => !declarationProblem(property, value),
    );
    if (selectors.length === 0 || declarations.length === 0) continue;
    let body = `${selectors.join(", ")} { ${declarations.map(([p, v]) => `${p}: ${v};`).join(" ")} }`;
    if (rule.container !== undefined) {
      if (containerProblem(rule.container)) continue;
      body = `@container ${rule.container} { ${body} }`;
    }
    if (rule.media !== undefined) {
      if (mediaProblem(rule.media)) continue;
      body = `@media ${rule.media} { ${body} }`;
    }
    out.push(body);
  }
  return out.join("\n");
}
