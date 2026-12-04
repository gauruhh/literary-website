import { declarationProblem, mediaProblem, selectorProblem, type StyleRule } from "./model";

/**
 * Serialises a validated stylesheet, scoped under one page container (plan 2.2 step 5). Every
 * rule is re-checked here, so a stylesheet that was never validated still cannot escape: a
 * rule that fails is left out. The text is written by our code only, from parts that cannot
 * contain `{`, `}`, `;`, `<`, `>`, `\` or `@`.
 */
export function scopedCss(rules: readonly StyleRule[], scope: string): string {
  const out: string[] = [];
  for (const rule of rules) {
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
    const body = `${selectors.join(", ")} { ${declarations.map(([p, v]) => `${p}: ${v};`).join(" ")} }`;
    if (rule.media !== undefined) {
      if (mediaProblem(rule.media)) continue;
      out.push(`@media ${rule.media} { ${body} }`);
    } else out.push(body);
  }
  return out.join("\n");
}
