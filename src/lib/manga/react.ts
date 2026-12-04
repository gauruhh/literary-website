import { createElement, type ReactNode } from "react";
import {
  HTML_TAGS,
  SVG_TAGS,
  VOID_TAGS,
  declarationProblem,
  isAllowedAttributeName,
  type MangaChild,
} from "./model";

/*
 * Turns a validated page tree into React elements (plan 2.2 step 7). Only names from the
 * allow-list become props; values are re-checked by the model's rules before rendering, so an
 * element this file was given by mistake still renders nothing unsafe. Never
 * dangerouslySetInnerHTML (CLAUDE.md rule 5).
 */

const camel = (name: string) =>
  name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

export function reactAttributeName(name: string): string {
  if (name === "class") return "className";
  if (name === "xml:space") return "xmlSpace";
  if (name.startsWith("data-") || name.startsWith("aria-")) return name;
  return camel(name);
}

export function reactStyle(style: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [property, value] of Object.entries(style)) {
    if (declarationProblem(property, value)) continue;
    out[property.startsWith("--") ? property : camel(property)] = value;
  }
  return out;
}

export function renderMangaNode(node: MangaChild, key: string | number): ReactNode {
  if (typeof node === "string") return node;
  if (!SVG_TAGS.has(node.t) && !HTML_TAGS.has(node.t)) return null;
  const props: Record<string, unknown> = { key };
  for (const [name, value] of Object.entries(node.a ?? {})) {
    if (!isAllowedAttributeName(name) || typeof value !== "string") continue;
    props[reactAttributeName(name)] = value;
  }
  if (node.s) props.style = reactStyle(node.s);
  if (VOID_TAGS.has(node.t)) return createElement(node.t, props);
  return createElement(
    node.t,
    props,
    ...(node.c ?? []).map((child, i) => renderMangaNode(child, i)),
  );
}
