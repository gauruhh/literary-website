import { mangaImportLimits as L } from "@/config/media";
import {
  APPROVED_FONTS,
  DROPPED_WITH_CONTENT,
  GENERIC_FONTS,
  HTML_TAGS,
  IGNORED_CSS_PROPERTIES,
  MAX_Z_INDEX,
  SVG_TAGS,
  attributeProblem,
  declarationProblem,
  containerProblem,
  mediaProblem,
  pageFileProblems,
  selectorProblem,
  styleFileProblems,
  type MangaChild,
  type MangaElement,
  type PageFile,
  type PageRule,
  type ReportItem,
  type StyleFile,
  type StyleRule,
} from "@/lib/manga/model";

/*
 * Converts an HTML or SVG manga file into page trees and a stylesheet, IN THE ADMIN'S BROWSER
 * (plan section 2.2, steps 2–5). The file is parsed with DOMParser into an inert document:
 * scripts never run, nothing is fetched, no handler fires. Only allow-listed elements,
 * attributes and CSS are copied out; everything else is dropped and reported. The result is
 * checked with the same validators the server uses, but the server checks it again: this file
 * is a convenience, not the boundary.
 *
 * The report never contains the work's text: only counts, element, attribute, property and
 * font names.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

export type ConvertSuccess = {
  ok: true;
  format: "html" | "svg";
  rule: PageRule;
  rules: PageRule[];
  pages: PageFile[];
  style: StyleFile;
  report: ReportItem[];
  warnings: string[];
  stats: { pages: number; nodes: number; cssRules: number; bytes: number };
};
export type ConvertFailure = { ok: false; error: string; report: ReportItem[] };
export type ConvertResult = ConvertSuccess | ConvertFailure;

class Report {
  private items = new Map<string, ReportItem>();
  add(level: ReportItem["level"], code: string, message: string) {
    const key = `${level}:${code}:${message}`;
    const item = this.items.get(key);
    if (item) item.count += 1;
    else if (this.items.size < 200) this.items.set(key, { level, code, message, count: 1 });
  }
  list(): ReportItem[] {
    return [...this.items.values()].sort((a, b) =>
      a.level === b.level ? b.count - a.count : a.level === "warning" ? -1 : 1,
    );
  }
}

class Abort extends Error {}

const safeName = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 30);

/** Markup an SVG must not contain before it is parsed: no DOCTYPE, so no entities. */
export function svgPreflight(text: string): string | null {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
    return "The SVG declares a DOCTYPE or entities, which are not accepted. Save it again as plain SVG.";
  }
  return null;
}

/* ── Fonts and declarations ───────────────────────────────────────────────────────────── */

let inlineSheet: CSSStyleSheet | null = null;
function inlineStyle(text: string | null): CSSStyleDeclaration | null {
  if (!text || !text.trim()) return null;
  inlineSheet ??= new CSSStyleSheet();
  inlineSheet.replaceSync(`x{${text}}`);
  const rule = inlineSheet.cssRules[0];
  return rule instanceof CSSStyleRule ? rule.style : null;
}

function mapFontFamily(value: string, report: Report): string {
  const kept: string[] = [];
  for (const raw of value.split(",")) {
    const family = raw.trim().replace(/^["']|["']$/g, "");
    const approved = APPROVED_FONTS[family.toLowerCase()];
    if (approved) {
      kept.push(approved);
      report.add("info", "font-mapped", `Font “${family.slice(0, 60)}” uses the site's own copy`);
    } else if (GENERIC_FONTS.has(family.toLowerCase())) kept.push(family.toLowerCase());
    else if (family) {
      report.add(
        "warning",
        "font-substituted",
        `Font “${family.slice(0, 60)}” is not available on the site; a fallback is used`,
      );
    }
  }
  return kept.length > 0 ? kept.join(", ") : "sans-serif";
}

type Context = {
  report: Report;
  page: number;
  prefix: string;
  /** Ids defined outside the pages (shared definitions); they keep one "s-" prefix. */
  shared: ReadonlySet<string>;
  nodes: number;
  pageNodes: number;
};

const localId = (ctx: Pick<Context, "prefix" | "shared">, id: string) =>
  (ctx.shared.has(id) ? "s-" : ctx.prefix) + id;
const rewriteLocalUrls = (value: string, ctx: Pick<Context, "prefix" | "shared">) =>
  value.replace(
    /url\(\s*(['"]?)#([A-Za-z][A-Za-z0-9_.:-]*)\1\s*\)/g,
    (_, __, id: string) => `url(#${localId(ctx, id)})`,
  );

/** Splits a declaration block's text at top-level semicolons (not inside quotes or brackets). */
function splitDeclarations(text: string): [string, string][] {
  const out: [string, string][] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  const push = (end: number) => {
    const part = text.slice(start, end);
    const colon = part.indexOf(":");
    if (colon > 0)
      out.push([part.slice(0, colon).trim().toLowerCase(), part.slice(colon + 1).trim()]);
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth += 1;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === ";" && depth === 0) {
      push(i);
      start = i + 1;
    }
  }
  push(text.length);
  return out;
}

/**
 * The declarations of a CSSStyleDeclaration. The CSSOM lists longhands; a shorthand that uses
 * var() (`border: 2px solid var(--ink)`) leaves its longhands empty until the variable is
 * known, so such shorthands are taken from the block's text instead (placed first, so later
 * longhands in the same rule still override them).
 */
function declarations(style: CSSStyleDeclaration): [string, string][] {
  const longhands: [string, string][] = [];
  let pending = false;
  for (let i = 0; i < style.length; i += 1) {
    const property = style.item(i);
    const value = style.getPropertyValue(property).trim();
    if (value) longhands.push([property, value]);
    else pending = true;
  }
  if (!pending) return longhands;
  const shorthands = splitDeclarations(style.cssText).filter(
    ([property, value]) =>
      /var\(/i.test(value) && !longhands.some(([longhand]) => longhand === property),
  );
  return [...shorthands, ...longhands];
}

/** Copies the allowed declarations of a CSSStyleDeclaration. */
function convertDeclarations(
  style: CSSStyleDeclaration,
  report: Report,
  mapUrl: (value: string) => string | null,
): [string, string][] {
  const out: [string, string][] = [];
  for (const [property, original] of declarations(style)) {
    let value = original;
    if (!value) continue;
    if (IGNORED_CSS_PROPERTIES.has(property)) {
      report.add("info", "css-ignored", `CSS “${property}” is not needed by the reader`);
      continue;
    }
    if (/^(animation|transition)/.test(property)) {
      report.add("warning", "animation", "Animations and transitions are not imported");
      continue;
    }
    if (property === "position" && /fixed|sticky/.test(value)) {
      report.add("warning", "position", "Fixed or sticky positioning became absolute positioning");
      value = "absolute";
    }
    if (property === "z-index" && /^-?\d+$/.test(value) && Math.abs(Number(value)) > MAX_Z_INDEX) {
      report.add("warning", "z-index", `Very large stacking orders were limited to ${MAX_Z_INDEX}`);
      value = String(Math.sign(Number(value)) * MAX_Z_INDEX);
    }
    if (property === "font-family") value = mapFontFamily(value, report);
    if (/url\s*\(/i.test(value)) {
      const mapped = mapUrl(value);
      if (mapped === null) {
        report.add(
          "warning",
          "css-url",
          `CSS “${property}” referred to an outside file or image and was removed`,
        );
        continue;
      }
      value = mapped;
    }
    const problem = declarationProblem(property, value);
    if (problem) {
      report.add("warning", "css-removed", `CSS “${property.slice(0, 40)}” removed (${problem})`);
      continue;
    }
    out.push([property, value]);
  }
  return out;
}

/* ── Elements ─────────────────────────────────────────────────────────────────────────── */

function convertNode(node: Node, depth: number, ctx: Context): MangaChild[] {
  if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
    const text = (node.nodeValue ?? "").normalize("NFC");
    if (text === "") return [];
    if (text.length > L.maxTextLength) throw new Abort("A text passage is longer than the limit.");
    ctx.nodes += 1;
    ctx.pageNodes += 1;
    return [text];
  }
  if (node.nodeType === Node.COMMENT_NODE) return [];
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const element = node as Element;
  if (depth > L.maxDepth) throw new Abort(`Elements are nested more than ${L.maxDepth} deep.`);

  const isSvg = element.namespaceURI === SVG_NS;
  const tag = isSvg ? element.localName : element.localName.toLowerCase();
  const lower = tag.toLowerCase();
  if (DROPPED_WITH_CONTENT.has(lower) || DROPPED_WITH_CONTENT.has(tag)) {
    if (lower === "script") {
      ctx.report.add(
        "info",
        "script",
        "Scripts are not run: the reader provides navigation and themes",
      );
    } else if (lower === "style") {
      // Collected separately into the stylesheet.
    } else if (lower === "nav" || lower === "button" || lower === "select") {
      ctx.report.add(
        "info",
        "controls",
        "The file's own navigation controls were replaced by the reader's",
      );
    } else if (lower.startsWith("anim") || lower === "set") {
      ctx.report.add("warning", "animation", "Animations and transitions are not imported");
    } else {
      ctx.report.add(
        "warning",
        `drop-${safeName(lower)}`,
        `<${safeName(lower)}> removed with its content`,
      );
    }
    return [];
  }
  const allowed = isSvg ? SVG_TAGS.has(tag) : HTML_TAGS.has(tag);
  const children = () => {
    const out: MangaChild[] = [];
    for (const child of Array.from(element.childNodes))
      out.push(...convertNode(child, depth + 1, ctx));
    return out;
  };
  if (!allowed) {
    if (lower === "a") ctx.report.add("info", "link", "Links were removed; their text is kept");
    else
      ctx.report.add(
        "warning",
        `unwrap-${safeName(lower)}`,
        `<${safeName(lower)}> removed; its content is kept`,
      );
    return children();
  }

  const attributes: Record<string, string> = {};
  const style: Record<string, string> = {};
  for (const attribute of Array.from(element.attributes)) {
    let name = attribute.name;
    let value = attribute.value;
    if (name === "xlink:href") name = "href";
    if (name === "style") continue;
    if (/^on/i.test(name)) {
      ctx.report.add("info", "handler", "Event handlers (on…) are not run");
      continue;
    }
    if (name === "xmlns" || name.startsWith("xmlns:")) continue;
    if (name === "font-family") {
      style["font-family"] = mapFontFamily(value, ctx.report);
      continue;
    }
    if (name === "id") value = localId(ctx, value);
    if (name === "href" && value.startsWith("#")) value = `#${localId(ctx, value.slice(1))}`;
    if (/url\s*\(/i.test(value)) value = rewriteLocalUrls(value, ctx);
    const problem = attributeProblem(tag, name, value);
    if (problem) {
      if ((tag === "image" && name === "href") || (tag === "img" && name === "src")) {
        ctx.report.add("warning", "image-removed", `An image was removed (${problem})`);
        return [];
      }
      if ((tag === "use" || tag === "feImage") && name === "href") {
        // Without its reference the element shows nothing; drop it rather than keep it empty.
        ctx.report.add("warning", "reference-removed", `A reference outside the page was removed`);
        return [];
      }
      const editorMetadata = name.includes(":") && name !== "xml:space";
      ctx.report.add(
        editorMetadata || problem === "attribute not allowed" ? "info" : "warning",
        editorMetadata ? "editor-metadata" : `attr-${safeName(name)}`,
        editorMetadata
          ? "Drawing-program metadata removed"
          : `Attribute “${name.slice(0, 40)}” removed (${problem})`,
      );
      continue;
    }
    attributes[name] = value;
  }
  if (tag === "img" && !attributes.src) {
    ctx.report.add("warning", "image-removed", "An image without an embedded source was removed");
    return [];
  }
  // Parse the style attribute ourselves: under the admin CSP (style-src with a nonce only) an
  // inert document never fills element.style. A constructed sheet is not subject to that rule;
  // only the first rule's declarations are read, so text after a "}" cannot add rules.
  const inline = inlineStyle(element.getAttribute("style"));
  if (inline && inline.length > 0) {
    for (const [property, value] of convertDeclarations(inline, ctx.report, (v) =>
      rewriteLocalUrls(v, ctx),
    )) {
      style[property] = value;
    }
  }

  ctx.nodes += 1;
  ctx.pageNodes += 1;
  if (ctx.nodes > L.maxNodesPerImport) throw new Abort("The file has too many elements to import.");
  if (ctx.pageNodes > L.maxNodesPerPage) {
    throw new Abort(
      `Page ${ctx.page} has more than ${L.maxNodesPerPage.toLocaleString("en")} elements.`,
    );
  }

  const result: MangaElement = { t: tag };
  if (Object.keys(attributes).length > 0) result.a = attributes;
  if (Object.keys(style).length > 0) result.s = style;
  const kids = tag === "br" || tag === "img" || tag === "hr" ? [] : children();
  if (kids.length > 0) result.c = kids;
  return [result];
}

/* ── Pages ────────────────────────────────────────────────────────────────────────────── */

const topLevelSvgs = (root: ParentNode) =>
  Array.from(root.querySelectorAll("svg")).filter(
    (svg) => !svg.parentElement?.closest("svg") && !isDefinitionsOnly(svg),
  );

/*
 * Pages marked by the author: data-page, data-n, article.pg / .page / .pg, or an id such as
 * page-3, pg3 or p-3. Only the outermost marked element counts (panels inside a page may carry
 * data-n too).
 */
const PAGE_MARKERS = "[data-page], [data-n], article.pg, .pg, .page, [id]";
const PAGE_ID = /^(?:page|pg|p)[-_]?\d{1,4}$/i;
function isPageMarker(element: Element): boolean {
  return (
    element.hasAttribute("data-page") ||
    element.hasAttribute("data-n") ||
    element.classList.contains("pg") ||
    element.classList.contains("page") ||
    PAGE_ID.test(element.id)
  );
}
function hasMarkedAncestor(element: Element): boolean {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (isPageMarker(parent)) return true;
  }
  return false;
}

/** An <svg> that only defines things (patterns, gradients, symbols) for other drawings. */
const DEFINITION_TAGS = new Set(["defs", "symbol", "style", "title", "desc", "metadata"]);
function isDefinitionsOnly(element: Element): boolean {
  if (element.localName !== "svg") return false;
  const children = Array.from(element.children);
  return children.length > 0 && children.every((child) => DEFINITION_TAGS.has(child.localName));
}

function containerPages(doc: Document): Element[] | null {
  const svgs = topLevelSvgs(doc.body ?? doc);
  if (svgs.length < 1) return null;
  const containers = svgs.map((svg) => {
    let container: Element = svg;
    while (
      container.parentElement &&
      container.parentElement !== doc.body &&
      container.parentElement !== doc.documentElement &&
      topLevelSvgs(container.parentElement).length === 1
    ) {
      container = container.parentElement;
    }
    return container;
  });
  if (new Set(containers).size !== containers.length) return null;
  return containers.some((container, i) => container !== svgs[i]) ? containers : null;
}

export function pageCandidates(doc: Document): Partial<Record<PageRule, Element[]>> {
  const candidates: Partial<Record<PageRule, Element[]>> = {};
  const marked = Array.from(doc.querySelectorAll(PAGE_MARKERS)).filter(
    (element) =>
      isPageMarker(element) && !hasMarkedAncestor(element) && !isDefinitionsOnly(element),
  );
  if (marked.length > 0) candidates["data-page"] = marked;
  const containers = containerPages(doc);
  if (containers) candidates.containers = containers;
  const svgs = topLevelSvgs(doc.body ?? doc);
  if (svgs.length > 0) candidates.svg = svgs;
  return candidates;
}

function pageSize(root: Element): { w: number | null; h: number | null } {
  // Only a page that is itself one drawing has a fixed shape; an HTML page sizes to its content.
  if (root.localName !== "svg") return { w: null, h: null };
  const svg = root;
  const box = (svg.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (box.length === 4 && box[2]! > 0 && box[3]! > 0) return { w: box[2]!, h: box[3]! };
  const w = parseFloat(svg.getAttribute("width") ?? "");
  const h = parseFloat(svg.getAttribute("height") ?? "");
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0
    ? { w, h }
    : { w: null, h: null };
}

/* ── Stylesheets ──────────────────────────────────────────────────────────────────────── */

const ROOT_SELECTOR = /^(?:html|:root)(?:\s+body)?(?=$|[\s>+~])|^body(?=$|[\s>+~])/;

function rewriteSelector(selector: string, ids: Map<string, string[]>, report: Report): string[] {
  let sel = selector.trim();
  if (ROOT_SELECTOR.test(sel)) sel = sel.replace(ROOT_SELECTOR, ":scope");
  else if (/^(?:html|body|:root)[.#[:]/.test(sel)) {
    report.add(
      "warning",
      "theme-selector",
      "Styles switched by the file's script (classes on html or body) were not imported",
    );
    return [];
  }
  // Each #id becomes the page-prefixed ids that exist (one selector per match).
  let variants = [sel];
  for (const match of sel.matchAll(/#([A-Za-z][A-Za-z0-9_.-]*)/g)) {
    const targets = ids.get(match[1]!) ?? [];
    if (targets.length === 0) return [];
    variants = variants.flatMap((variant) =>
      targets.map((target) => variant.replace(`#${match[1]}`, `#${target}`)),
    );
    if (variants.length > 50) return [];
  }
  return variants.filter((variant) => {
    if (selectorProblem(variant)) {
      report.add(
        "warning",
        "selector",
        "Some CSS selectors use features that are not supported and were removed",
      );
      return false;
    }
    return true;
  });
}

function collectRules(
  cssRules: CSSRuleList,
  media: string | undefined,
  container: string | undefined,
  ids: Map<string, string[]>,
  report: Report,
  out: StyleRule[],
) {
  for (const rule of Array.from(cssRules)) {
    if (rule instanceof CSSStyleRule) {
      if (rule.cssRules && rule.cssRules.length > 0) {
        report.add("warning", "css-nesting", "Nested CSS rules were not imported");
      }
      const selectors = rule.selectorText
        .split(",")
        .flatMap((selector) => rewriteSelector(selector, ids, report));
      if (selectors.length === 0) continue;
      const decl = convertDeclarations(rule.style, report, (value) => {
        let ok = true;
        const mapped = value.replace(
          /url\(\s*(['"]?)#([A-Za-z][A-Za-z0-9_.:-]*)\1\s*\)/g,
          (_, __, id: string) => {
            const targets = ids.get(id) ?? [];
            if (targets.length !== 1) ok = false;
            return `url(#${targets[0] ?? id})`;
          },
        );
        return ok && !/url\s*\(\s*['"]?[^#'"\s]/i.test(mapped) ? mapped : null;
      });
      if (decl.length === 0) continue;
      out.push({
        sel: selectors.join(", "),
        decl,
        ...(media ? { media } : {}),
        ...(container ? { container } : {}),
      });
    } else if (rule instanceof CSSMediaRule) {
      const condition = rule.conditionText ?? rule.media.mediaText;
      if (mediaProblem(condition)) {
        report.add(
          "warning",
          "css-media",
          "Some @media rules use conditions that are not supported",
        );
        continue;
      }
      collectRules(
        rule.cssRules,
        media ? `${media} and ${condition}` : condition,
        container,
        ids,
        report,
        out,
      );
    } else if (typeof CSSContainerRule !== "undefined" && rule instanceof CSSContainerRule) {
      const condition = rule.conditionText.trim();
      if (container || containerProblem(condition)) {
        report.add(
          "warning",
          "css-container",
          "Some @container rules use conditions that are not supported",
        );
        continue;
      }
      collectRules(rule.cssRules, media, condition, ids, report, out);
    } else if (rule instanceof CSSFontFaceRule) {
      const family = rule.style.getPropertyValue("font-family").replace(/["']/g, "").trim();
      if (APPROVED_FONTS[family.toLowerCase()]) {
        report.add("info", "font-face", `Font “${family.slice(0, 60)}” uses the site's own copy`);
      } else {
        report.add("warning", "font-face", "Fonts embedded or downloaded by the file are not used");
      }
    } else if (rule instanceof CSSKeyframesRule) {
      report.add("warning", "animation", "Animations and transitions are not imported");
    } else {
      report.add(
        "warning",
        "css-at-rule",
        "Some CSS at-rules (@supports, @layer, …) were not imported",
      );
    }
  }
}

/* ── Entry point ──────────────────────────────────────────────────────────────────────── */

export function convertManga(
  text: string,
  format: "html" | "svg",
  preferred?: PageRule,
): ConvertResult {
  const report = new Report();
  const fail = (error: string): ConvertFailure => ({ ok: false, error, report: report.list() });
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > L.originalMaxBytes) return fail("The file is larger than 5 MB.");

  let doc: Document;
  if (format === "svg") {
    const problem = svgPreflight(text);
    if (problem) return fail(problem);
    doc = new DOMParser().parseFromString(text, "image/svg+xml");
    if (
      doc.getElementsByTagName("parsererror").length > 0 ||
      doc.documentElement.localName !== "svg"
    ) {
      return fail("The SVG could not be read. It may be damaged or not an SVG file.");
    }
  } else {
    doc = new DOMParser().parseFromString(text, "text/html");
  }

  let rules: PageRule[];
  let rule: PageRule;
  let roots: Element[];
  if (format === "svg") {
    rules = ["standalone-svg"];
    rule = "standalone-svg";
    roots = [doc.documentElement];
  } else {
    const candidates = pageCandidates(doc);
    rules = (["data-page", "containers", "svg"] as const).filter((r) => candidates[r]);
    if (rules.length === 0) {
      return fail(
        "No pages were found: the file has no SVG pages or data-page markers. If its pages are built by its script, they cannot be imported (the script is not run).",
      );
    }
    rule = preferred && rules.includes(preferred) ? preferred : rules[0]!;
    roots = candidates[rule]!;
  }
  if (roots.length > L.maxPages) return fail(`The file has more than ${L.maxPages} pages.`);

  if (doc.querySelector("button, nav, select, [onclick], [onkeydown]")) {
    report.add(
      "info",
      "controls",
      "The file's own navigation controls were replaced by the reader's",
    );
  }
  const scripts = doc.querySelectorAll("script").length;
  if (scripts > 0)
    report.add("info", "script", "Scripts are not run: the reader provides navigation and themes");
  for (const link of Array.from(doc.querySelectorAll("link"))) {
    const href = link.getAttribute("href") ?? "";
    if (/fonts\.googleapis\.com/.test(href)) {
      const families = [...href.matchAll(/family=([^:&]+)/g)].map((m) =>
        decodeURIComponent(m[1]!.replace(/\+/g, " ")),
      );
      for (const family of families) {
        if (APPROVED_FONTS[family.toLowerCase()]) {
          report.add(
            "info",
            "font-link",
            `Font “${family.slice(0, 60)}” uses the site's own copy (no request to Google)`,
          );
        } else {
          report.add(
            "warning",
            "font-link",
            `Font “${family.slice(0, 60)}” from Google Fonts is not available on the site`,
          );
        }
      }
    } else if (/stylesheet/i.test(link.getAttribute("rel") ?? "")) {
      report.add("warning", "external-css", "External stylesheets are not loaded");
    }
  }

  // Pages.
  const ids = new Map<string, string[]>();
  const pages: PageFile[] = [];
  // Definitions outside every page (a hidden <svg><defs> with patterns and gradients, say) are
  // shared: each page gets a copy, under one "s-" prefix so url(#id) works on every page.
  const sharedDefs = Array.from(doc.querySelectorAll("defs, symbol")).filter(
    (element) =>
      !roots.some((root) => root.contains(element)) &&
      !element.parentElement?.closest("defs, symbol"),
  );
  const shared = new Set<string>();
  for (const element of sharedDefs) {
    for (const node of [element, ...Array.from(element.querySelectorAll("[id]"))]) {
      const id = node.getAttribute("id");
      if (id) {
        shared.add(id);
        ids.set(id, [`s-${id}`]);
      }
    }
  }
  if (sharedDefs.length > 0) {
    report.add(
      "info",
      "shared-defs",
      "Drawing definitions outside the pages (patterns, gradients) were copied into each page",
    );
  }
  const ctx: Context = { report, page: 0, prefix: "", shared, nodes: 0, pageNodes: 0 };
  try {
    roots.forEach((root, index) => {
      ctx.page = index + 1;
      ctx.prefix = `p${index + 1}-`;
      ctx.pageNodes = 0;
      for (const element of [root, ...Array.from(root.querySelectorAll("[id]"))]) {
        const id = element.getAttribute("id");
        if (id && !shared.has(id)) ids.set(id, [...(ids.get(id) ?? []), ctx.prefix + id]);
      }
      const converted = convertNode(root, 0, ctx);
      const definitions = sharedDefs.flatMap((element) => convertNode(element, 1, ctx));
      const tree = converted.find((child): child is MangaElement => typeof child !== "string");
      let pageRoot: MangaElement =
        converted.length === 1 && tree
          ? tree
          : { t: "div", ...(converted.length ? { c: converted } : {}) };
      if (definitions.length > 0) {
        // Appended last so :first-child rules are unaffected; never display:none (Chromium
        // does not paint gradients and patterns defined in a hidden subtree).
        const holder: MangaElement =
          pageRoot.t === "svg"
            ? { t: "defs", c: definitions }
            : {
                t: "svg",
                a: { width: "0", height: "0", "aria-hidden": "true" },
                s: { position: "absolute", overflow: "hidden" },
                c: definitions,
              };
        pageRoot = { ...pageRoot, c: [...(pageRoot.c ?? []), holder] };
      }
      pages.push({ v: 1, kind: "page", id: `p${index + 1}`, ...pageSize(root), root: pageRoot });
    });
  } catch (error) {
    if (error instanceof Abort) return fail(error.message);
    throw error;
  }

  // Stylesheet (every <style> element of the file, in order).
  const styleRules: StyleRule[] = [];
  for (const element of Array.from(doc.querySelectorAll("style"))) {
    const css = element.textContent ?? "";
    if (/@import/i.test(css)) report.add("warning", "css-import", "CSS @import is not followed");
    const sheet = new CSSStyleSheet();
    try {
      sheet.replaceSync(css);
    } catch {
      report.add("warning", "css-unreadable", "A stylesheet could not be read and was skipped");
      continue;
    }
    collectRules(sheet.cssRules, undefined, undefined, ids, report, styleRules);
  }
  if (styleRules.length > L.maxCssRules) return fail("The file has too many CSS rules to import.");
  const style: StyleFile = { v: 1, kind: "style", rules: styleRules };

  // The same checks the server makes.
  for (const page of pages) {
    const problems = pageFileProblems(page);
    if (problems.length > 0) return fail(`Page ${page.id} did not pass the checks: ${problems[0]}`);
    if (new TextEncoder().encode(JSON.stringify(page)).length > L.maxPageFileBytes) {
      return fail(`Page ${page.id} is too large after conversion (over 2 MB).`);
    }
  }
  const styleIssues = styleFileProblems(style);
  if (styleIssues.length > 0)
    return fail(`The stylesheet did not pass the checks: ${styleIssues[0]}`);
  if (new TextEncoder().encode(JSON.stringify(style)).length > L.maxStyleFileBytes) {
    return fail("The stylesheet is too large after conversion (over 1 MB).");
  }

  const list = report.list();
  return {
    ok: true,
    format,
    rule,
    rules,
    pages,
    style,
    report: list,
    warnings: list.filter((item) => item.level === "warning").map((item) => item.message),
    stats: { pages: pages.length, nodes: ctx.nodes, cssRules: styleRules.length, bytes },
  };
}
