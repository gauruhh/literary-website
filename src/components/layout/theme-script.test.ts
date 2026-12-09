import { afterEach, describe, expect, it } from "vitest";
import { ThemeScript, themeScript } from "./ThemeScript";

type ScriptElement = {
  type: string;
  props: {
    type: string;
    suppressHydrationWarning: boolean;
    dangerouslySetInnerHTML: { __html: string };
  };
};

const render = () => ThemeScript() as unknown as ScriptElement;

describe("ThemeScript", () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("is an executable script in the server's HTML, so the theme applies before paint", () => {
    const element = render();
    expect(element.type).toBe("script");
    expect(element.props.type).toBe("text/javascript");
    expect(element.props.dangerouslySetInnerHTML.__html).toBe(themeScript);
    expect(themeScript).toContain('localStorage.getItem("theme")');
  });

  it("is inert text/plain when React renders it in the browser (no 'Encountered a script tag')", () => {
    (globalThis as { window?: unknown }).window = {};
    const element = render();
    expect(element.props.type).toBe("text/plain");
    expect(element.props.suppressHydrationWarning).toBe(true);
  });
});
