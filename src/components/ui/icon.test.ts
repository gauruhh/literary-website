import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LITERARY_FORMS } from "@/lib/content/types";
import { FORM_ICON, ICON_PATHS, Icon, type IconName } from "./Icon";

const render = (props: { name: IconName; label?: string; className?: string }) =>
  renderToStaticMarkup(createElement(Icon, props));

describe("Icon (P7-2 outline set)", () => {
  it("is decorative by default: hidden from assistive technology, not focusable", () => {
    const html = render({ name: "search" });
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('focusable="false"');
    expect(html).not.toContain("role=");
  });

  it("is named content only when given a label", () => {
    const html = render({ name: "lock", label: "Protected" });
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Protected"');
    expect(html).not.toContain("aria-hidden");
  });

  it("draws an outline in the current colour on the 24 px grid", () => {
    const html = render({ name: "book", className: "size-5" });
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('fill="none"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('stroke-width="1.5"');
    expect(html).toContain("size-5");
  });

  it("has an icon for every literary form, and every path is drawable", () => {
    for (const form of LITERARY_FORMS) expect(ICON_PATHS[FORM_ICON[form]]).toBeTruthy();
    for (const path of Object.values(ICON_PATHS)) expect(path).toMatch(/^[Mm][\d\s.,a-zA-Z-]+$/);
  });
});
