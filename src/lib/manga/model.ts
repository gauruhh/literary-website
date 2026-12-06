import { z } from "zod";
import { mangaImportLimits as L } from "@/config/media";

/*
 * The imported manga page model (Phase 3 M5 checkpoint 3; plan section 2.2). ONE allow-list,
 * used by the browser converter (to decide what it keeps and report what it drops), by the
 * server (strict validation: the security boundary) and by the renderer (which maps only what
 * is listed here to React elements). Nothing in an imported file is ever rendered as markup.
 *
 * A page is a tree of elements: { t: tag, a: attributes, s: inline style, c: children }, where
 * a child is an element or a text string (exactly as written, NFC). The stylesheet is a list of
 * rules whose selectors are already rewritten to the page ids; the renderer scopes every rule
 * under the page container.
 */

export type MangaElement = {
  t: string;
  a?: Record<string, string>;
  s?: Record<string, string>;
  c?: MangaChild[];
};
export type MangaChild = MangaElement | string;

export type PageFile = {
  v: 1;
  kind: "page";
  id: string;
  w: number | null;
  h: number | null;
  root: MangaElement;
};
export type StyleRule = {
  sel: string;
  decl: [string, string][];
  media?: string;
  container?: string;
};
export type StyleFile = { v: 1; kind: "style"; rules: StyleRule[] };

/* ── Elements ──────────────────────────────────────────────────────────────────────────── */

const SVG_ELEMENTS = [
  "svg",
  "g",
  "defs",
  "symbol",
  "use",
  "title",
  "desc",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "textPath",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "pattern",
  "filter",
  "marker",
  "image",
  "foreignObject",
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDistantLight",
  "feDropShadow",
  "feFlood",
  "feFuncA",
  "feFuncB",
  "feFuncG",
  "feFuncR",
  "feGaussianBlur",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "fePointLight",
  "feSpecularLighting",
  "feSpotLight",
  "feTile",
  "feTurbulence",
] as const;

const HTML_ELEMENTS = [
  "div",
  "section",
  "article",
  "figure",
  "figcaption",
  "header",
  "footer",
  "main",
  "aside",
  "p",
  "span",
  "br",
  "strong",
  "em",
  "b",
  "i",
  "u",
  "s",
  "small",
  "sup",
  "sub",
  "mark",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "ul",
  "ol",
  "li",
  "img",
  "hr",
] as const;

export const SVG_TAGS: ReadonlySet<string> = new Set(SVG_ELEMENTS);
export const HTML_TAGS: ReadonlySet<string> = new Set(HTML_ELEMENTS);
export const VOID_TAGS: ReadonlySet<string> = new Set(["br", "img", "hr"]);

/**
 * Dropped together with everything inside them (and reported). Any other element that is not
 * allowed is unwrapped: its children are kept, the element itself is reported.
 */
export const DROPPED_WITH_CONTENT: ReadonlySet<string> = new Set([
  "script",
  "style",
  "template",
  "noscript",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "link",
  "meta",
  "base",
  "form",
  "input",
  "button",
  "select",
  "option",
  "textarea",
  "canvas",
  "video",
  "audio",
  "source",
  "track",
  "picture",
  "dialog",
  "nav",
  "animate",
  "animateMotion",
  "animateTransform",
  "set",
  "mpath",
  "feImage",
  "head",
]);

/* ── Attributes ────────────────────────────────────────────────────────────────────────── */

const GLOBAL_ATTRIBUTES = [
  "id",
  "class",
  "lang",
  "dir",
  "title",
  "role",
  "aria-label",
  "aria-hidden",
];

const SVG_ATTRIBUTES = [
  // geometry and structure
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "fx",
  "fy",
  "fr",
  "width",
  "height",
  "d",
  "points",
  "viewBox",
  "preserveAspectRatio",
  "transform",
  "pathLength",
  "href",
  "version",
  // presentation
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-miterlimit",
  "stroke-opacity",
  "opacity",
  "clip-path",
  "clip-rule",
  "mask",
  "filter",
  "color",
  "display",
  "visibility",
  "overflow",
  "paint-order",
  "vector-effect",
  "shape-rendering",
  "text-rendering",
  "image-rendering",
  "color-interpolation",
  "color-interpolation-filters",
  "mix-blend-mode",
  "isolation",
  "marker-start",
  "marker-mid",
  "marker-end",
  // text
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-variant",
  "font-stretch",
  "text-anchor",
  "dominant-baseline",
  "alignment-baseline",
  "baseline-shift",
  "letter-spacing",
  "word-spacing",
  "text-decoration",
  "writing-mode",
  "dx",
  "dy",
  "rotate",
  "textLength",
  "lengthAdjust",
  "startOffset",
  "method",
  "spacing",
  "side",
  "xml:space",
  // gradients, patterns, clips, masks, markers
  "offset",
  "stop-color",
  "stop-opacity",
  "gradientUnits",
  "gradientTransform",
  "spreadMethod",
  "patternUnits",
  "patternContentUnits",
  "patternTransform",
  "clipPathUnits",
  "maskUnits",
  "maskContentUnits",
  "markerWidth",
  "markerHeight",
  "refX",
  "refY",
  "orient",
  "markerUnits",
  // filters
  "filterUnits",
  "primitiveUnits",
  "in",
  "in2",
  "result",
  "stdDeviation",
  "edgeMode",
  "mode",
  "operator",
  "k1",
  "k2",
  "k3",
  "k4",
  "values",
  "type",
  "tableValues",
  "slope",
  "intercept",
  "amplitude",
  "exponent",
  "flood-color",
  "flood-opacity",
  "lighting-color",
  "surfaceScale",
  "diffuseConstant",
  "specularConstant",
  "specularExponent",
  "kernelMatrix",
  "kernelUnitLength",
  "order",
  "divisor",
  "bias",
  "targetX",
  "targetY",
  "preserveAlpha",
  "radius",
  "baseFrequency",
  "numOctaves",
  "seed",
  "stitchTiles",
  "scale",
  "xChannelSelector",
  "yChannelSelector",
  "azimuth",
  "elevation",
  "z",
  "pointsAtX",
  "pointsAtY",
  "pointsAtZ",
  "limitingConeAngle",
];

const HTML_ATTRIBUTES = ["width", "height", "src", "alt"];

export const ALLOWED_ATTRIBUTES: ReadonlySet<string> = new Set([
  ...GLOBAL_ATTRIBUTES,
  ...SVG_ATTRIBUTES,
  ...HTML_ATTRIBUTES,
]);

/** `data-*` attributes are kept (comics use them for page and panel markers). */
export const DATA_ATTRIBUTE = /^data-[a-z0-9-]{1,40}$/;

export function isAllowedAttributeName(name: string): boolean {
  return ALLOWED_ATTRIBUTES.has(name) || DATA_ATTRIBUTE.test(name);
}

/** Attributes that may hold `url(#id)`. */
const URL_ATTRIBUTES = new Set([
  "fill",
  "stroke",
  "clip-path",
  "mask",
  "filter",
  "marker-start",
  "marker-mid",
  "marker-end",
]);

const ID = /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/;
const CLASS_LIST = /^[A-Za-z0-9_ -]{0,500}$/;
export const DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Decoded byte length of a base64 payload. */
export function base64Bytes(payload: string): number {
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  return (payload.length / 4) * 3 - padding;
}

/** Every `url(…)` in a value must point to an id inside the page. */
const URL_REFERENCE = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
export function onlyLocalUrls(value: string): boolean {
  for (const match of value.matchAll(URL_REFERENCE)) {
    if (!/^#[A-Za-z][A-Za-z0-9_.:-]*$/.test(match[2] ?? "")) return false;
  }
  return !/url\s*\(/i.test(value.replace(URL_REFERENCE, ""));
}

const DANGEROUS_VALUE = /javascript:|vbscript:|data:text|expression\s*\(|[<>\\]|&#|@import/i;

/** Why an attribute value is refused, or null when it is allowed. */
export function attributeProblem(tag: string, name: string, value: string): string | null {
  if (!isAllowedAttributeName(name)) return "attribute not allowed";
  if (name === "href") {
    if (tag === "image") {
      if (!DATA_IMAGE.test(value)) return "image source must be an embedded PNG, JPEG or WebP";
      return base64Bytes(DATA_IMAGE.exec(value)![2]!) > L.maxEmbeddedImageBytes
        ? "embedded image too large"
        : null;
    }
    if (
      tag === "use" ||
      tag === "textPath" ||
      tag === "linearGradient" ||
      tag === "radialGradient" ||
      tag === "pattern" ||
      tag === "filter"
    ) {
      return /^#[A-Za-z][A-Za-z0-9_.:-]*$/.test(value) ? null : "reference outside the page";
    }
    return "link not allowed";
  }
  if (name === "src") {
    if (tag !== "img" || !DATA_IMAGE.test(value))
      return "image source must be an embedded PNG, JPEG or WebP";
    return base64Bytes(DATA_IMAGE.exec(value)![2]!) > L.maxEmbeddedImageBytes
      ? "embedded image too large"
      : null;
  }
  const max = name === "d" || name === "points" ? L.maxPathData : L.maxAttributeLength;
  if (value.length > max) return "value too long";
  if (name === "id") return ID.test(value) ? null : "invalid id";
  if (name === "class") return CLASS_LIST.test(value) ? null : "invalid class";
  if (DANGEROUS_VALUE.test(value)) return "unsafe value";
  if (/url\s*\(/i.test(value)) {
    if (!URL_ATTRIBUTES.has(name)) return "url() not allowed here";
    if (!onlyLocalUrls(value)) return "reference outside the page";
  }
  return null;
}

/* ── CSS ───────────────────────────────────────────────────────────────────────────────── */

const CSS_PROPERTIES = [
  // box and layout
  "display",
  "box-sizing",
  "width",
  "height",
  "min-width",
  "min-height",
  "max-width",
  "max-height",
  "aspect-ratio",
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "margin-block",
  "margin-inline",
  "padding",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "padding-block",
  "padding-inline",
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "inset",
  "z-index",
  "overflow",
  "overflow-x",
  "overflow-y",
  "float",
  "clear",
  "vertical-align",
  "object-fit",
  "object-position",
  // flex and grid
  "flex",
  "flex-direction",
  "flex-wrap",
  "flex-flow",
  "flex-grow",
  "flex-shrink",
  "flex-basis",
  "order",
  "gap",
  "row-gap",
  "column-gap",
  "align-items",
  "align-content",
  "align-self",
  "justify-content",
  "justify-items",
  "justify-self",
  "place-items",
  "place-content",
  "place-self",
  "grid",
  "grid-template",
  "grid-template-columns",
  "grid-template-rows",
  "grid-template-areas",
  "grid-area",
  "grid-column",
  "grid-row",
  "grid-column-start",
  "grid-column-end",
  "grid-row-start",
  "grid-row-end",
  "grid-auto-flow",
  "grid-auto-columns",
  "grid-auto-rows",
  // borders and backgrounds
  "border",
  "border-top",
  "border-right",
  "border-bottom",
  "border-left",
  "border-width",
  "border-style",
  "border-color",
  "border-radius",
  "border-image-source",
  "border-image-slice",
  "border-image-width",
  "border-image-outset",
  "border-image-repeat",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-left-radius",
  "border-bottom-right-radius",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "outline",
  "outline-width",
  "outline-style",
  "outline-color",
  "outline-offset",
  "background",
  "background-position-x",
  "background-position-y",
  "background-attachment",
  "background-color",
  "background-image",
  "background-position",
  "background-size",
  "background-repeat",
  "background-clip",
  "background-origin",
  "box-shadow",
  "opacity",
  "visibility",
  "filter",
  "backdrop-filter",
  "clip-path",
  "mix-blend-mode",
  "isolation",
  "transform",
  "transform-origin",
  "transform-box",
  "rotate",
  "scale",
  "translate",
  // text
  "color",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-variant",
  "font-stretch",
  "line-height",
  "letter-spacing",
  "word-spacing",
  "text-align",
  "text-align-last",
  "text-indent",
  "text-transform",
  "text-decoration",
  "text-decoration-line",
  "text-decoration-color",
  "text-decoration-style",
  "text-decoration-thickness",
  "text-underline-offset",
  "text-shadow",
  "text-overflow",
  "text-wrap",
  "white-space",
  "word-break",
  "overflow-wrap",
  "hyphens",
  "direction",
  "unicode-bidi",
  "writing-mode",
  "text-orientation",
  "content",
  "container",
  "container-type",
  "container-name",
  "quotes",
  "list-style",
  "list-style-type",
  "list-style-position",
  // svg
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-miterlimit",
  "stroke-opacity",
  "stop-color",
  "stop-opacity",
  "paint-order",
  "vector-effect",
  "text-anchor",
  "dominant-baseline",
  "shape-rendering",
  "text-rendering",
  "image-rendering",
  "marker",
  "marker-start",
  "marker-mid",
  "marker-end",
  "mask",
  "clip-rule",
  "flood-color",
  "flood-opacity",
  "lighting-color",
] as const;

export const ALLOWED_CSS_PROPERTIES: ReadonlySet<string> = new Set(CSS_PROPERTIES);
const CUSTOM_PROPERTY = /^--[A-Za-z0-9_-]{1,60}$/;

/** Properties left out on purpose; reported as information, not as warnings. */
export const IGNORED_CSS_PROPERTIES: ReadonlySet<string> = new Set([
  "cursor",
  "pointer-events",
  "user-select",
  "-webkit-user-select",
  "touch-action",
  "will-change",
  "scroll-behavior",
  "-webkit-tap-highlight-color",
]);

export const ALLOWED_POSITIONS: ReadonlySet<string> = new Set(["static", "relative", "absolute"]);
export const MAX_Z_INDEX = 100;

export const GENERIC_FONTS: ReadonlySet<string> = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-rounded",
  "ui-monospace",
  "inherit",
  "initial",
  "unset",
]);

/** Approved self-hosted fonts for imported manga (owner decision D6), by family name. */
export const APPROVED_FONTS: Readonly<Record<string, string>> = {
  bangers: "var(--font-bangers)",
  "patrick hand": "var(--font-patrick-hand)",
};

/** A font-family list using only approved or generic families (values produced by the converter). */
export function fontFamilyProblem(value: string): string | null {
  for (const raw of value.split(",")) {
    const family = raw.trim();
    if (Object.values(APPROVED_FONTS).includes(family)) continue;
    if (GENERIC_FONTS.has(family.toLowerCase())) continue;
    if (/^var\(--[A-Za-z0-9_-]+\)$/.test(family)) continue;
    return `font "${family}" is not approved`;
  }
  return null;
}

/** Why a declaration is refused, or null when it is allowed. */
export function declarationProblem(property: string, value: string): string | null {
  if (!ALLOWED_CSS_PROPERTIES.has(property) && !CUSTOM_PROPERTY.test(property)) {
    return "property not allowed";
  }
  if (value.length > L.maxAttributeLength) return "value too long";
  if (/[;{}<>\\@]/.test(value) || DANGEROUS_VALUE.test(value) || /!\s*important/i.test(value)) {
    return "unsafe value";
  }
  if (/\b(image-set|image|element|cross-fade|src)\s*\(|-moz-binding|behavior/i.test(value)) {
    return "unsafe value";
  }
  if (/url\s*\(/i.test(value) && !onlyLocalUrls(value)) return "reference outside the page";
  if (property === "position" && !ALLOWED_POSITIONS.has(value.trim().toLowerCase())) {
    return "position not allowed";
  }
  if (property === "z-index") {
    const z = Number(value.trim());
    if (!(value.trim() === "auto" || (Number.isInteger(z) && Math.abs(z) <= MAX_Z_INDEX))) {
      return "z-index out of range";
    }
  }
  if (property === "background-attachment" && /fixed/i.test(value)) return "position not allowed";
  if (property === "font-family") return fontFamilyProblem(value);
  return null;
}

const SIMPLE_SELECTOR =
  /^(?:\*|[A-Za-z][A-Za-z0-9-]*)?(?:\.[A-Za-z_-][A-Za-z0-9_-]*|#[A-Za-z][A-Za-z0-9_.-]*|\[[a-z][a-z0-9-]*(?:[~|^$*]?="[^"\\<>]*")?\]|::?(?:first-child|last-child|only-child|first-of-type|last-of-type|only-of-type|empty|hover|focus|before|after|first-letter|first-line|nth-child\([0-9n+-]{1,20}\)|nth-of-type\([0-9n+-]{1,20}\)|nth-last-child\([0-9n+-]{1,20}\)))*$/;

/**
 * Selectors are a strict subset: compound selectors of types, classes, ids, simple attribute
 * tests and a few pseudo-classes, joined by descendant, child and sibling combinators. A
 * leading `:scope` stands for the page container (the converter maps html/body/:root to it).
 */
export function selectorProblem(selector: string): string | null {
  if (selector.length === 0 || selector.length > 500) return "selector length";
  let rest = selector.trim();
  if (rest.startsWith(":scope")) rest = rest.slice(6);
  // Split into compound selectors and combinators, outside brackets and parentheses only.
  const parts: string[] = [];
  let current = "";
  let nesting = 0;
  let quoted = false;
  for (const char of rest) {
    if (char === '"') quoted = !quoted;
    if (!quoted && (char === "[" || char === "(")) nesting += 1;
    if (!quoted && (char === "]" || char === ")")) nesting -= 1;
    if (nesting < 0) return "selector not allowed";
    if (
      !quoted &&
      nesting === 0 &&
      (char === " " || char === ">" || char === "+" || char === "~")
    ) {
      if (current) parts.push(current);
      current = "";
      if (char !== " ") parts.push(char);
      continue;
    }
    current += char;
  }
  if (current) parts.push(current);
  if (nesting !== 0 || quoted) return "selector not allowed";
  for (const part of parts) {
    if (part === ">" || part === "+" || part === "~") continue;
    if (!SIMPLE_SELECTOR.test(part)) return "selector not allowed";
    // The document root is the page container (`:scope`), never html, body or :root.
    if (/^(?:html|body|:root|head)(?![A-Za-z0-9-])/i.test(part)) return "selector not allowed";
  }
  return null;
}

/** One size test: `(min-width: 40em)` or the range form `(width < 600px)`. */
const SIZE_TEST = String.raw`(?:min-|max-)?(?:width|height|inline-size|block-size): [0-9.]{1,6}(?:px|em|rem)|(?:width|height|inline-size|block-size) [<>]=? [0-9.]{1,6}(?:px|em|rem)`;
const MEDIA_CONDITION = new RegExp(
  String.raw`^(?:(?:only |not )?(?:screen|all)(?: and )?)?(?:\((?:prefers-color-scheme: (?:dark|light)|${SIZE_TEST}|orientation: (?:portrait|landscape))\)(?: and | or |, )?)*$`,
);
const CONTAINER_CONDITION = new RegExp(
  String.raw`^(?:[a-z][a-z0-9-]{0,40} )?(?:not )?(?:\((?:${SIZE_TEST}|orientation: (?:portrait|landscape))\)(?: and | or )?)+$`,
);

/** Why an @container condition is refused (an optional container name, then size tests). */
export function containerProblem(condition: string): string | null {
  return condition.length <= 200 && CONTAINER_CONDITION.test(condition.trim())
    ? null
    : "container condition not allowed";
}

export function mediaProblem(condition: string): string | null {
  return condition.length <= 200 && MEDIA_CONDITION.test(condition.trim())
    ? null
    : "media condition not allowed";
}

/* ── Validation (server boundary; also used in the browser and before rendering) ───────── */

type Counter = { nodes: number; path: number };

function checkElement(
  element: unknown,
  depth: number,
  counter: Counter,
  path: string,
  issues: string[],
): void {
  if (issues.length > 20) return;
  if (depth > L.maxDepth) {
    issues.push(`${path}: nested too deeply`);
    return;
  }
  if (typeof element !== "object" || element === null || Array.isArray(element)) {
    issues.push(`${path}: not an element`);
    return;
  }
  const keys = Object.keys(element);
  if (keys.some((key) => !["t", "a", "s", "c"].includes(key))) {
    issues.push(`${path}: unknown field`);
    return;
  }
  const { t, a, s, c } = element as Record<string, unknown>;
  if (typeof t !== "string" || (!SVG_TAGS.has(t) && !HTML_TAGS.has(t))) {
    issues.push(`${path}: element ${String(t).slice(0, 40)} not allowed`);
    return;
  }
  counter.nodes += 1;
  if (a !== undefined) {
    if (typeof a !== "object" || a === null || Array.isArray(a)) issues.push(`${path}: attributes`);
    else
      for (const [name, value] of Object.entries(a)) {
        if (typeof value !== "string") {
          issues.push(`${path}@${name}: not text`);
          continue;
        }
        const problem = attributeProblem(t, name, value);
        if (problem) issues.push(`${path}@${name.slice(0, 40)}: ${problem}`);
        if (name === "d" || name === "points") counter.path += value.length;
      }
  }
  if (s !== undefined) {
    if (typeof s !== "object" || s === null || Array.isArray(s)) issues.push(`${path}: style`);
    else
      for (const [property, value] of Object.entries(s)) {
        const problem =
          typeof value === "string" ? declarationProblem(property, value) : "not text";
        if (problem) issues.push(`${path} style ${property.slice(0, 40)}: ${problem}`);
      }
  }
  if (c !== undefined) {
    if (!Array.isArray(c)) {
      issues.push(`${path}: children`);
      return;
    }
    if (VOID_TAGS.has(t) && c.length > 0) issues.push(`${path}: ${t} cannot have children`);
    c.forEach((child, index) => {
      if (typeof child === "string") {
        counter.nodes += 1;
        if (child.length > L.maxTextLength) issues.push(`${path}/${index}: text too long`);
        if (child !== child.normalize("NFC")) issues.push(`${path}/${index}: text not NFC`);
      } else checkElement(child, depth + 1, counter, `${path}/${index}`, issues);
    });
  }
}

/** Every problem in a page file (empty when valid). */
export function pageFileProblems(value: unknown): string[] {
  const issues: string[] = [];
  if (typeof value !== "object" || value === null || Array.isArray(value)) return ["not a page"];
  const page = value as Record<string, unknown>;
  if (Object.keys(page).some((key) => !["v", "kind", "id", "w", "h", "root"].includes(key))) {
    issues.push("unknown field");
  }
  if (page.v !== 1 || page.kind !== "page") issues.push("not a page file");
  if (typeof page.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(page.id)) issues.push("page id");
  for (const key of ["w", "h"] as const) {
    const n = page[key];
    if (!(n === null || (typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 100_000))) {
      issues.push(`page ${key}`);
    }
  }
  const counter = { nodes: 0, path: 0 };
  checkElement(page.root, 0, counter, "root", issues);
  if (counter.nodes > L.maxNodesPerPage) issues.push("too many elements on the page");
  if (counter.path > L.maxPathDataPerPage) issues.push("too much path data on the page");
  return issues;
}

/** Every problem in a stylesheet file (empty when valid). */
export function styleFileProblems(value: unknown): string[] {
  const issues: string[] = [];
  if (typeof value !== "object" || value === null || Array.isArray(value)) return ["not a style"];
  const style = value as Record<string, unknown>;
  if (Object.keys(style).some((key) => !["v", "kind", "rules"].includes(key))) {
    issues.push("unknown field");
  }
  if (style.v !== 1 || style.kind !== "style" || !Array.isArray(style.rules)) {
    return [...issues, "not a style file"];
  }
  if (style.rules.length > L.maxCssRules) issues.push("too many rules");
  let declarations = 0;
  style.rules.forEach((rule: unknown, index) => {
    if (issues.length > 20) return;
    if (typeof rule !== "object" || rule === null) return void issues.push(`rule ${index}`);
    const r = rule as Record<string, unknown>;
    if (Object.keys(r).some((key) => !["sel", "decl", "media", "container"].includes(key))) {
      issues.push(`rule ${index}: unknown field`);
    }
    if (typeof r.sel !== "string") return void issues.push(`rule ${index}: selector`);
    for (const selector of r.sel.split(",")) {
      const problem = selectorProblem(selector.trim());
      if (problem) issues.push(`rule ${index}: ${problem}`);
    }
    if (r.media !== undefined) {
      const problem = typeof r.media === "string" ? mediaProblem(r.media) : "media";
      if (problem) issues.push(`rule ${index}: ${problem}`);
    }
    if (r.container !== undefined) {
      const problem = typeof r.container === "string" ? containerProblem(r.container) : "container";
      if (problem) issues.push(`rule ${index}: ${problem}`);
    }
    if (!Array.isArray(r.decl)) return void issues.push(`rule ${index}: declarations`);
    for (const pair of r.decl) {
      declarations += 1;
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        typeof pair[1] !== "string"
      ) {
        issues.push(`rule ${index}: declaration`);
        continue;
      }
      const problem = declarationProblem(pair[0], pair[1]);
      if (problem) issues.push(`rule ${index} ${pair[0].slice(0, 40)}: ${problem}`);
    }
  });
  if (declarations > L.maxCssDeclarations) issues.push("too many declarations");
  return issues;
}

/* ── The chapter document (`manga_doc`) as the application writes it ────────────────────── */

const uuid = z.uuid();

export const reportItemSchema = z
  .object({
    level: z.enum(["info", "warning"]),
    code: z.string().regex(/^[a-z0-9-]{1,40}$/),
    message: z.string().min(1).max(300),
    count: z.number().int().min(1).max(10_000_000),
  })
  .strict();
export type ReportItem = z.infer<typeof reportItemSchema>;

export const PAGE_RULES = ["data-page", "containers", "svg", "standalone-svg"] as const;
export type PageRule = (typeof PAGE_RULES)[number];

const pageId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const size = z.number().positive().max(100_000);
const altText = z.string().max(1000);

/** A vector page: a validated page tree (HTML/SVG import). */
export const treePageSchema = z
  .object({ id: pageId, tree: uuid, w: size.nullable(), h: size.nullable() })
  .strict();

/**
 * An image page: the WebP variants of one image original (never the original itself), in
 * ascending width, with the page's alt text copied from the media library when it was added.
 */
export const imagePageSchema = z
  .object({
    id: pageId,
    img: z
      .array(z.object({ id: uuid, w: z.number().int().positive().max(100_000) }).strict())
      .min(1)
      .max(8),
    w: size,
    h: size,
    alt: z.object({ ne: altText, en: altText }).strict(),
  })
  .strict();

/** A PDF page: page `n` of the served copy of a PDF original (drawn by pdf.js in the reader). */
export const pdfPageSchema = z
  .object({
    id: pageId,
    pdf: uuid,
    n: z.number().int().min(1).max(10_000),
    w: size.nullable(),
    h: size.nullable(),
  })
  .strict();

export const mangaPageSchema = z.union([treePageSchema, imagePageSchema, pdfPageSchema]);
export type MangaPageEntry = z.infer<typeof mangaPageSchema>;
export type TreePageEntry = z.infer<typeof treePageSchema>;
export type ImagePageEntry = z.infer<typeof imagePageSchema>;
export type PdfPageEntry = z.infer<typeof pdfPageSchema>;
export const isTreePage = (page: MangaPageEntry): page is TreePageEntry => "tree" in page;
export const isImagePage = (page: MangaPageEntry): page is ImagePageEntry => "img" in page;
export const isPdfPage = (page: MangaPageEntry): page is PdfPageEntry => "pdf" in page;

/** Every derived file a document uses (requirement R1: built on the server, from the pages). */
export function docMedia(pages: readonly MangaPageEntry[], style?: string | null): string[] {
  const ids = new Set<string>();
  for (const page of pages) {
    if (isTreePage(page)) ids.add(page.tree);
    else if (isImagePage(page)) for (const variant of page.img) ids.add(variant.id);
    else ids.add(page.pdf);
  }
  if (style) ids.add(style);
  return [...ids];
}

export const mangaDocSchema = z
  .object({
    type: z.literal("manga"),
    pages: z.array(mangaPageSchema).max(L.maxPages),
    media: z.array(uuid).max(5000),
    style: uuid.nullable().optional(),
    import: z
      .object({
        original: uuid,
        filename: z.string().max(255),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
        format: z.enum(["html", "svg"]),
        rule: z.enum(PAGE_RULES),
        report: z.array(reportItemSchema).max(200),
        warnings: z.array(z.string().min(1).max(300)).max(200),
      })
      .strict()
      .optional(),
  })
  .strict();
export type MangaDoc = z.infer<typeof mangaDocSchema>;
