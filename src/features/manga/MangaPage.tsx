"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { scopedCss } from "@/lib/manga/css";
import type { PageFile, StyleFile } from "@/lib/manga/model";
import { renderMangaNode } from "@/lib/manga/react";
import { useHydrated } from "@/lib/react/use-hydrated";

/**
 * One imported page. Rendered in the browser only: the admin area's nonce policy blocks inline
 * styles in server HTML, while styles set through the DOM (React's style props, adopted
 * stylesheets) are allowed. The page's CSS is scoped under this container.
 */
export function MangaPage({
  page,
  style,
  scope,
  fontClass,
  label,
}: {
  page: PageFile;
  style: StyleFile | null;
  scope: string;
  fontClass: string;
  label: string;
}) {
  const hydrated = useHydrated();
  const container = useRef<HTMLDivElement>(null);
  const css = useMemo(
    () =>
      scopedCss(style?.rules ?? [], `[data-manga-scope="${scope.replace(/[^a-z0-9-]/gi, "")}"]`),
    [style, scope],
  );

  useLayoutEffect(() => {
    if (!hydrated) return;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    // Pages hidden by the file's own (script-driven) rules are shown by the reader.
    const root = container.current?.firstElementChild as HTMLElement | SVGElement | null;
    if (root) {
      const computed = getComputedStyle(root);
      if (computed.display === "none") root.style.display = "block";
      if (computed.visibility === "hidden") root.style.visibility = "visible";
      if (computed.opacity === "0") root.style.opacity = "1";
    }
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    };
  }, [css, hydrated]);

  if (!hydrated) return <p className="text-sm text-ink-muted">Loading the page…</p>;
  const root = renderMangaNode(page.root, "root");
  return (
    <div
      ref={container}
      role="group"
      aria-label={label}
      data-manga-scope={scope.replace(/[^a-z0-9-]/gi, "")}
      data-testid="manga-page"
      className={`relative w-full overflow-x-clip [&>svg]:h-auto [&>svg]:w-full ${fontClass}`}
      // Only a page that is one drawing has a known shape; an HTML page (article.pg with a
      // panel grid) takes its natural height, so nothing below the first panel is cut off.
      style={
        page.root.t === "svg" && page.w && page.h
          ? { aspectRatio: `${page.w} / ${page.h}` }
          : undefined
      }
    >
      {root}
    </div>
  );
}
