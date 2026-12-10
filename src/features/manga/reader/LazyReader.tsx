"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { MangaReader } from "./MangaReader";

/*
 * The manga and PDF reader, loaded only on a page that shows it (Phase 4 R6). A static import
 * put the reader into the first load of every page of its route, poems and story chapters
 * included (196 KB on a poem page, Admin auth 48456485034). Still rendered on the server; its
 * code arrives only where a reader is shown.
 */
const Reader = dynamic(() => import("./MangaReader").then((module) => module.MangaReader));

export function LazyReader(props: ComponentProps<typeof MangaReader>) {
  return <Reader {...props} />;
}
