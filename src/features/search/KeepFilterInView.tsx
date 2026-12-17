"use client";

import { useEffect } from "react";

/** Room kept beside the selected filter, clear of the row's fade (pages.css, `.filter-row`). */
const EDGE = 32;

/**
 * Search filters on phones (P7-5 Batch B, owner 2026-12-17): each group is one row that scrolls
 * sideways, so a selected filter far along the row could start out of view. After every render
 * with new filters (first load, refresh, a direct link, back and forward) this scrolls each row
 * just enough to show its selected filter. It moves the row only, never the page, and does
 * nothing when the filter is already in view. Without JavaScript the row still scrolls.
 */
export function KeepFilterInView({ current }: { current: string }) {
  useEffect(() => {
    for (const row of document.querySelectorAll<HTMLElement>("[data-filter-row]")) {
      const selected = row.querySelector<HTMLElement>('[aria-current="true"]');
      if (!selected || row.scrollWidth <= row.clientWidth) continue;
      const box = row.getBoundingClientRect();
      const item = selected.getBoundingClientRect();
      if (item.left < box.left + EDGE) row.scrollLeft -= box.left + EDGE - item.left;
      else if (item.right > box.right - EDGE) row.scrollLeft += item.right - (box.right - EDGE);
    }
  }, [current]);
  return null;
}
