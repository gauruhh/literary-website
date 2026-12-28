"use client";

import { useEffect } from "react";

// What the header was last told in this tab.
let last: string | null = null;

/** Tells the header's picture when something was read (or arrived) on the account's own pages. */
export function BadgeRefresh({ state }: { state: string }) {
  useEffect(() => {
    if (last !== null && last !== state) window.dispatchEvent(new Event("reader-badge"));
    last = state;
  }, [state]);
  return null;
}
