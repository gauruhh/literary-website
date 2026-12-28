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
    const started = import("./returning-header").then((m) => m.startReturningHeader());
    return () => void started.then((stop) => stop());
  }, [pathname]);
  return null;
}
