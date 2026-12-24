"use client";

import { useEffect } from "react";

/**
 * Phase 7 P7-5 E2 (HDR-01): starts the returning header on a listing page. Only the listing page
 * files render this. It is kept to a few lines because Next.js prefetches the listing pages'
 * own script through the header's links on every page; the behaviour itself
 * (returning-header.ts) arrives by a dynamic import only once a listing page is on screen, so no
 * other page ever downloads it.
 */
export function ReturningHeader() {
  useEffect(() => {
    const started = import("./returning-header").then((m) => m.startReturningHeader());
    return () => void started.then((stop) => stop());
  }, []);
  return null;
}
