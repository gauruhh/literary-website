"use client";

import { useEffect } from "react";
import { THEME_STORAGE_KEY } from "@/components/layout/ThemeScript";

/**
 * Applies the reader's stored or system theme in the admin area. The public site does this with
 * a blocking inline script before first paint; the admin area's strict CSP allows no inline
 * script without the per-request nonce, so it applies the theme after hydration instead.
 */
export function AdminThemeSync() {
  useEffect(() => {
    let theme: string | null = null;
    try {
      theme = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      // Storage blocked: fall back to the system preference.
    }
    if (theme !== "light" && theme !== "dark") {
      theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    document.documentElement.dataset.theme = theme;
  }, []);
  return null;
}
