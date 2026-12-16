"use client";

import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * Previous and next buttons for a horizontally scrolling row of cards (phones; the row is a
 * grid from 48rem, where CSS hides these). The row itself stays a plain, keyboard-reachable
 * list: every card is a link, and focusing one scrolls it into view. The buttons appear only
 * once scripts run, and each is disabled at its end of the row. Icons come from the server.
 */
export function RowControls({
  rowId,
  labels,
  icons,
}: {
  rowId: string;
  labels: { previous: string; next: string };
  icons: { previous: ReactNode; next: ReactNode };
}) {
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const row = document.getElementById(rowId);
    if (!row) return;
    const update = () => {
      // Works for both directions of writing: scrollLeft is negative in right-to-left.
      const position = Math.abs(row.scrollLeft);
      setEdges({
        start: position < 4,
        end: position + row.clientWidth >= row.scrollWidth - 4,
      });
    };
    update();
    row.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      row.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [rowId]);

  function move(direction: 1 | -1) {
    const row = document.getElementById(rowId);
    const card = row?.firstElementChild as HTMLElement | null;
    if (!row || !card) return;
    const step = card.getBoundingClientRect().width + 16;
    const rtl = getComputedStyle(row).direction === "rtl" ? -1 : 1;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollBy({ left: direction * rtl * step, behavior: reduce ? "auto" : "smooth" });
  }

  // Nothing to scroll (few works, or the row fits): no buttons.
  if (!hydrated || (edges.start && edges.end)) return null;
  return (
    <div className="row-controls" data-testid="row-controls">
      <button type="button" aria-controls={rowId} disabled={edges.start} onClick={() => move(-1)}>
        {icons.previous}
        <span className="sr-only">{labels.previous}</span>
      </button>
      <button type="button" aria-controls={rowId} disabled={edges.end} onClick={() => move(1)}>
        {icons.next}
        <span className="sr-only">{labels.next}</span>
      </button>
    </div>
  );
}
