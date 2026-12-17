"use client";

import { useEffect } from "react";

/** Room kept beside the selected filter, clear of the row's fade (pages.css, `.filter-row`). */
const EDGE = 32;

/** Scrolls one row just enough to show its selected filter; nothing if it is already shown. */
function reveal(row: HTMLElement) {
  const selected = row.querySelector<HTMLElement>('[aria-current="true"]');
  if (!selected || row.scrollWidth <= row.clientWidth) return;
  const box = row.getBoundingClientRect();
  const item = selected.getBoundingClientRect();
  if (item.left < box.left + EDGE) row.scrollLeft -= box.left + EDGE - item.left;
  else if (item.right > box.right - EDGE) row.scrollLeft += item.right - (box.right - EDGE);
}

/**
 * Search filters on phones (P7-5 Batch B, owner 2026-12-17): each group is one row that scrolls
 * sideways, so a selected filter far along the row could start out of view. After every render
 * with new filters (first load, refresh, a direct link, back and forward), and whenever a row
 * changes width (a phone turned, a window resized), this scrolls each row just enough to show
 * its selected filter. It moves the row only, never the page, and leaves a reader's own
 * scrolling alone otherwise. Without JavaScript the row still scrolls.
 */
export function KeepFilterInView({ current }: { current: string }) {
  useEffect(() => {
    const rows = [...document.querySelectorAll<HTMLElement>("[data-filter-row]")];
    rows.forEach(reveal);
    const widths = new Map(rows.map((row) => [row, row.clientWidth]));
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        const row = target as HTMLElement;
        if (widths.get(row) === row.clientWidth) continue;
        widths.set(row, row.clientWidth);
        reveal(row);
      }
    });
    rows.forEach((row) => observer.observe(row));
    return () => observer.disconnect();
  }, [current]);
  return null;
}
