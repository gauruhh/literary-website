"use client";

import { useEffect, useRef } from "react";

/**
 * Asks before a page with unsaved entries is left (owner, 2026-12-26).
 *
 * - A link in the page (or the header) waits for the answer; "no" stays, "yes" follows it.
 * - Closing the tab, reloading or typing an address asks in the browser's own words.
 * - A link to a new tab, a download, a place in the same page, or one marked `data-leaves`
 *   (Cancel, which has already put everything back) is never held.
 *
 * The browser's Back button cannot be held; the router keeps the page as it was left, so Forward
 * finds the entries again.
 */
export function useLeaveQuestion(unsaved: boolean, ask: () => Promise<boolean>) {
  const question = useRef(ask);
  useEffect(() => {
    question.current = ask;
  });
  useEffect(() => {
    if (!unsaved) return;
    let agreed = false;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!agreed) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      if (agreed || event.button !== 0) return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      if (link.dataset.leaves !== undefined || link.getAttribute("href")!.startsWith("#")) return;
      event.preventDefault();
      event.stopPropagation();
      void question.current().then((yes) => {
        if (!yes) return;
        agreed = true;
        link.click();
      });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    // Before the router sees the press.
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [unsaved]);
}
