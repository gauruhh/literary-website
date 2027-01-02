"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * HDR-01 (P7-5 E2; on every reader page since the owner's decision of 2026-12-28): starts the
 * returning header. Rendered once by each of the two root layouts. The behaviour itself
 * (returning-header.ts) arrives by a dynamic import after the page has started, so it is never
 * part of what a page needs to show its text. Each new page starts it afresh, so the header is
 * in view when a page opens, also where history returns to the middle of one.
 */
export function ReturningHeader() {
  const pathname = usePathname();
  useEffect(() => {
    // The browser's Back can start it twice in a row: the first must neither start late nor, by
    // ending late, switch off the second.
    let over = false;
    let stop: (() => void) | undefined;
    void import("./returning-header").then((m) => {
      if (!over) stop = m.startReturningHeader();
    });
    return () => {
      over = true;
      stop?.();
    };
  }, [pathname]);
  return null;
}
