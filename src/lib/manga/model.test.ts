import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { mangaImportLimits as L } from "@/config/media";
import { detectMarkup } from "@/lib/media/markup";
import { scopedCss } from "./css";
import {
  attributeProblem,
  containerProblem,
  declarationProblem,
  mediaProblem,
  pageFileProblems,
  selectorProblem,
  styleFileProblems,
  type MangaElement,
  type PageFile,
} from "./model";
import { mangaDocSchema } from "./schema";
import { renderMangaNode } from "./react";

/* Fabricated placeholder pages only (CLAUDE.md rule 1). */

const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

const page = (root: MangaElement, extra: Partial<PageFile> = {}): PageFile => ({
  v: 1,
  kind: "page",
  id: "p1",
  w: 800,
  h: 1200,
  root,
  ...extra,
});

const validPage = page({
  t: "svg",
  a: { viewBox: "0 0 800 1200", id: "p1-art" },
  c: [
    {
      t: "defs",
      c: [
        {
          t: "linearGradient",
          a: { id: "p1-g" },
          c: [{ t: "stop", a: { offset: "0", "stop-color": "#fff" } }],
        },
      ],
    },
    { t: "rect", a: { width: "800", height: "1200", fill: "url(#p1-g)" } },
    { t: "path", a: { d: "M0 0 L800 1200", stroke: "#000", "stroke-width": "2" } },
    {
      t: "text",
      a: { x: "40", y: "80", "font-size": "32" },
      s: { "font-family": "var(--font-bangers), cursive" },
      c: ["Placeholder bubble"],
    },
    { t: "image", a: { href: PNG_1PX, width: "10", height: "10" } },
    { t: "use", a: { href: "#p1-g" } },
    {
      t: "foreignObject",
      a: { x: "10", y: "10", width: "200", height: "100" },
      c: [
        {
          t: "div",
          a: { class: "bubble" },
          s: { position: "absolute", left: "4px" },
          c: ["नमुना  संवाद\n(placeholder)"],
        },
      ],
    },
  ],
});

describe("page files (the server boundary)", () => {
  it("accepts a page built only from allowed parts", () => {
    expect(pageFileProblems(validPage)).toEqual([]);
  });

  it.each([
    ["script element", { t: "script", c: ["alert(1)"] }],
    ["iframe", { t: "iframe", a: { src: "https://example.org" } }],
    ["event handler", { t: "rect", a: { onclick: "alert(1)" } }],
    ["javascript: link", { t: "use", a: { href: "javascript:alert(1)" } }],
    ["external use", { t: "use", a: { href: "https://example.org/a.svg#x" } }],
    ["external image", { t: "image", a: { href: "https://example.org/a.png" } }],
    ["SVG image as data", { t: "image", a: { href: "data:image/svg+xml;base64,PHN2Zy8+" } }],
    ["HTML as data", { t: "img", a: { src: "data:text/html;base64,PHNjcmlwdD4=" } }],
    ["external url() fill", { t: "rect", a: { fill: "url(https://example.org/x)" } }],
    ["url() in a plain attribute", { t: "rect", a: { width: "url(#a)" } }],
    ["unknown attribute", { t: "rect", a: { formaction: "x" } }],
    ["fixed position", { t: "div", s: { position: "fixed" } }],
    ["huge z-index", { t: "div", s: { "z-index": "2147483647" } }],
    ["css expression", { t: "div", s: { width: "expression(alert(1))" } }],
    ["css external url", { t: "div", s: { "background-image": "url(https://example.org/t.png)" } }],
    ["css image-set", { t: "div", s: { "background-image": "image-set('x.png' 1x)" } }],
    ["unapproved font", { t: "div", s: { "font-family": "Comic Sans MS" } }],
    ["disallowed property", { t: "div", s: { behavior: "url(x.htc)" } }],
    ["important", { t: "div", s: { color: "red !important" } }],
    ["unknown field", { t: "div", x: "1" } as unknown as MangaElement],
    ["children of br", { t: "br", c: ["x"] }],
    ["not NFC text", { t: "p", c: ["é"] }],
  ])("refuses %s", (_, root) => {
    expect(pageFileProblems(page({ t: "div", c: [root as MangaElement] })).length).toBeGreaterThan(
      0,
    );
  });

  it("refuses an embedded image over the limit", () => {
    const big =
      "data:image/png;base64," + "A".repeat(Math.ceil((L.maxEmbeddedImageBytes * 4) / 3) + 8);
    expect(attributeProblem("image", "href", big)).toBe("embedded image too large");
  });

  it("refuses deep nesting, too many elements and too much path data", () => {
    let deep: MangaElement = { t: "g" };
    for (let i = 0; i < L.maxDepth + 2; i += 1) deep = { t: "g", c: [deep] };
    expect(pageFileProblems(page({ t: "svg", c: [deep] }))).toContain(
      "root/0" + "/0".repeat(L.maxDepth - 1) + "/0: nested too deeply",
    );
    const many = page({
      t: "svg",
      c: Array.from({ length: L.maxNodesPerPage + 1 }, () => ({ t: "g" })),
    });
    expect(pageFileProblems(many)).toContain("too many elements on the page");
    const path = "M0 0" + " L1 1".repeat(L.maxPathData / 5);
    expect(pageFileProblems(page({ t: "svg", c: [{ t: "path", a: { d: path } }] })).join()).toMatch(
      /value too long/,
    );
  });

  it("refuses bad page metadata", () => {
    expect(pageFileProblems({ ...validPage, id: "../x" })).toContain("page id");
    expect(pageFileProblems({ ...validPage, w: -1 })).toContain("page w");
    expect(pageFileProblems({ ...validPage, extra: 1 })).toContain("unknown field");
    expect(pageFileProblems(null)).toEqual(["not a page"]);
  });
});

describe("stylesheets", () => {
  const style = (rules: unknown) => ({ v: 1, kind: "style", rules });

  it("accepts scoped, allow-listed rules", () => {
    expect(
      styleFileProblems(
        style([
          { sel: ":scope", decl: [["background-color", "#fff"]] },
          {
            sel: ".page > .bubble, svg text:first-child",
            decl: [["font-family", "var(--font-patrick-hand), cursive"]],
          },
          {
            sel: '[data-panel="2"] .x',
            decl: [["--ink", "#222"]],
            media: "(prefers-color-scheme: dark)",
          },
          { sel: ".p:nth-child(2n+1)", decl: [["fill", "url(#p1-g)"]] },
        ]),
      ),
    ).toEqual([]);
  });

  it.each([
    ["@import in a value", [{ sel: ".a", decl: [["color", "@import url(x)"]] }]],
    ["closing brace", [{ sel: ".a", decl: [["color", "red} body{color:red"]] }]],
    ["selector escaping the scope", [{ sel: "html body", decl: [["color", "red"]] }]],
    ["selector with escape", [{ sel: ".a\\:b", decl: [["color", "red"]] }]],
    ["selector with braces", [{ sel: ".a{}", decl: [["color", "red"]] }]],
    [
      "media query not allowed",
      [{ sel: ".a", decl: [["color", "red"]], media: "print and (min-resolution: 2dppx)" }],
    ],
    ["external url", [{ sel: ".a", decl: [["background-image", "url('//example.org/x.png')"]] }]],
  ])("refuses %s", (_, rules) => {
    expect(styleFileProblems(style(rules)).length).toBeGreaterThan(0);
  });

  it("selector and media helpers", () => {
    expect(selectorProblem(":scope")).toBeNull();
    expect(selectorProblem(":scope .page")).toBeNull();
    expect(selectorProblem("a:has(b)")).not.toBeNull();
    expect(selectorProblem("a::-webkit-scrollbar")).not.toBeNull();
    expect(mediaProblem("(min-width: 600px) and (prefers-color-scheme: dark)")).toBeNull();
    expect(mediaProblem("(min-width: 600px) { } .x")).not.toBeNull();
    expect(declarationProblem("position", "sticky")).not.toBeNull();
    expect(declarationProblem("z-index", "100")).toBeNull();
  });

  it("serialises every rule under the page container and drops rules that fail", () => {
    const css = scopedCss(
      [
        { sel: ":scope", decl: [["color", "#111"]] },
        { sel: ".bubble", decl: [["position", "absolute"]], media: "(prefers-color-scheme: dark)" },
        { sel: "html body", decl: [["color", "red"]] },
        { sel: ".x", decl: [["color", "red}"]] },
      ],
      '[data-manga-scope="s"]',
    );
    expect(css).toBe(
      '[data-manga-scope="s"] { color: #111; }\n@media (prefers-color-scheme: dark) { [data-manga-scope="s"] .bubble { position: absolute; } }',
    );
  });
});

describe("rendering (React elements from the allow-list only)", () => {
  it("renders text exactly, maps SVG names, and never emits script or handlers", () => {
    const html = renderToStaticMarkup(
      createElement("div", null, renderMangaNode(validPage.root, "r")),
    );
    expect(html).toContain('stroke-width="2"');
    expect(html).toContain('viewBox="0 0 800 1200"');
    expect(html).toContain('class="bubble"');
    expect(html).toContain("नमुना  संवाद\n(placeholder)");
    expect(html).not.toMatch(/<script|onclick|javascript:/i);
  });

  it("skips anything outside the allow-list even if validation was bypassed", () => {
    const html = renderToStaticMarkup(
      createElement(
        "div",
        null,
        renderMangaNode(
          {
            t: "g",
            a: { onclick: "alert(1)", "data-x": "1" },
            s: { position: "fixed", color: "red" },
            c: [{ t: "script", c: ["alert(1)"] }, { t: "iframe" }, "text"],
          },
          "r",
        ),
      ),
    );
    expect(html).toBe('<div><g data-x="1" style="color:red">text</g></div>');
  });
});

describe("chapter documents", () => {
  it("requires the exact shape", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const doc = {
      type: "manga",
      pages: [{ id: "p1", tree: id, w: 800, h: null }],
      media: [id],
      style: id,
      import: {
        original: id,
        filename: "placeholder.html",
        sha256: "a".repeat(64),
        format: "html",
        rule: "data-page",
        report: [{ level: "warning", code: "font-substituted", message: "x", count: 2 }],
        warnings: ["x"],
      },
    };
    expect(mangaDocSchema.safeParse(doc).success).toBe(true);
    expect(mangaDocSchema.safeParse({ ...doc, extra: 1 }).success).toBe(false);
    expect(
      mangaDocSchema.safeParse({ ...doc, pages: [{ id: "p 1", tree: id, w: 1, h: 1 }] }).success,
    ).toBe(false);
  });
});

describe("HTML and SVG originals are identified from their bytes", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  it.each([
    ["<!DOCTYPE html><html><body>x</body></html>", "html"],
    ['﻿<!-- placeholder -->\n<html lang="ne">', "html"],
    ['<svg xmlns="http://www.w3.org/2000/svg"/>', "svg"],
    ['<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>', "svg"],
  ])("%s", (text, format) => {
    expect(detectMarkup(bytes(text))).toEqual({ ok: true, format });
  });

  it("refuses entities, binary data and other text", () => {
    expect(
      detectMarkup(bytes('<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "x">]><svg/>')).ok,
    ).toBe(false);
    expect(detectMarkup(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0xff, 0xfe])).ok).toBe(false);
    expect(detectMarkup(bytes("plain text")).ok).toBe(false);
    expect(detectMarkup(bytes("<script>alert(1)</script>")).ok).toBe(false);
  });
});

describe("container queries and range media conditions", () => {
  it("accepts container and range conditions, refuses anything else", () => {
    expect(containerProblem("(min-width: 500px)")).toBeNull();
    expect(containerProblem("panel (width > 30em) and (orientation: landscape)")).toBeNull();
    expect(containerProblem("style(--x: 1)")).not.toBeNull();
    expect(containerProblem("(min-width: 1px) { } .x")).not.toBeNull();
    expect(mediaProblem("(width <= 600px)")).toBeNull();
  });

  it("serialises a rule inside @container (and @media) under the scope", () => {
    const rule = {
      sel: ".t",
      decl: [["font-size", "clamp(18px, 5cqw, 40px)"]] as [string, string][],
      container: "(min-width: 500px)",
      media: "(prefers-color-scheme: dark)",
    };
    expect(styleFileProblems({ v: 1, kind: "style", rules: [rule] })).toEqual([]);
    expect(scopedCss([rule], "[s]")).toBe(
      "@media (prefers-color-scheme: dark) { @container (min-width: 500px) { [s] .t { font-size: clamp(18px, 5cqw, 40px); } } }",
    );
    expect(
      styleFileProblems({ v: 1, kind: "style", rules: [{ ...rule, container: "style(--a)" }] }),
    ).not.toEqual([]);
    expect(scopedCss([{ ...rule, container: "x) { body { color: red" }], "[s]")).toBe("");
  });
});

describe("reader themes", () => {
  const rules = [
    { sel: ".a", decl: [["color", "#111"]] as [string, string][] },
    {
      sel: ".a",
      decl: [["color", "#eee"]] as [string, string][],
      media: "(prefers-color-scheme: dark)",
    },
    {
      sel: ".b",
      decl: [["color", "#000"]] as [string, string][],
      media: "(min-width: 600px) and (prefers-color-scheme: light)",
    },
  ];
  it("follows the device when no theme is forced", () => {
    expect(scopedCss(rules, "[s]")).toContain("@media (prefers-color-scheme: dark)");
  });
  it("applies the author's dark rules unconditionally and drops the light ones", () => {
    expect(scopedCss(rules, "[s]", "dark")).toBe(
      "[s] .a { color: #111; }\n[s] .a { color: #eee; }",
    );
  });
  it("applies the author's light rules, keeping their other conditions", () => {
    expect(scopedCss(rules, "[s]", "light")).toBe(
      "[s] .a { color: #111; }\n@media (min-width: 600px) { [s] .b { color: #000; } }",
    );
  });
});
