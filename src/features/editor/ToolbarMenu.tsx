"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Glyph } from "@/components/ui/Glyph";
import { down } from "@/components/ui/icon-paths";

/**
 * A small menu in the editor's toolbar: a native disclosure with ordinary buttons. It closes on
 * a choice, a press elsewhere and Escape (which then does not also leave focus mode).
 */
export function ToolbarMenu({ label, children }: { label: string; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const element = menu.current;
      if (element?.open && !element.contains(event.target as Node)) element.open = false;
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return (
    <details
      ref={menu}
      className="editor-menu"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !menu.current?.open) return;
        event.preventDefault();
        menu.current.open = false;
        menu.current.querySelector("summary")?.focus();
      }}
      onClick={(event) => {
        if ((event.target as Element).closest("button")) menu.current!.open = false;
      }}
    >
      <summary className="editor-tool">
        {label}
        <Glyph d={down} className="site-icon" />
      </summary>
      <div className="editor-menu-list">{children}</div>
    </details>
  );
}
