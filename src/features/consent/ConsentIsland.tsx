"use client";

import { useEffect } from "react";

/**
 * Listens for a press on anything about the cookie choice, on every reader page, so it is kept to
 * a few lines: what a press does (./act) is loaded only then. It listens before the links' own
 * handlers and stops them; a press meant for a new tab keeps its ordinary meaning.
 */
export function ConsentIsland() {
  useEffect(() => {
    // A change of language draws <html> anew, without what ThemeScript wrote on it.
    (window as Window & { askAboutCookies?: () => void }).askAboutCookies?.();
    const press = (event: MouseEvent) => {
      const pressed = (event.target as Element).closest<HTMLElement>("[data-consent]");
      if (!pressed || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      void import("./act").then((m) => m.act(pressed));
    };
    addEventListener("click", press, true);
    return () => removeEventListener("click", press, true);
  }, []);
  return null;
}
