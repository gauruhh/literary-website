"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { LiteraryEditor } from "./LiteraryEditor";

/**
 * Loads the editor (TipTap + ProseMirror) as its own chunk, in the browser only, so no other
 * page ever ships it (NFR-02).
 */
const Editor = dynamic(() => import("./LiteraryEditor").then((module) => module.LiteraryEditor), {
  ssr: false,
  loading: () => <p className="text-ink-muted">Loading the editor…</p>,
});

export function EditorLoader(props: ComponentProps<typeof LiteraryEditor>) {
  return <Editor {...props} />;
}
