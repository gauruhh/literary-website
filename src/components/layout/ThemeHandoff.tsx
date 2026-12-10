"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { THEME_STORAGE_KEY } from "./ThemeScript";

const THEME_SYNC = "theme-sync";

/**
 * FR-18: applies the theme a reader's sign-in handed over (one-shot cookie) after client-side
 * navigations too. ThemeScript does it before paint on a full page load, but a sign-in that
 * redirects within the account pages navigates without reloading the document.
 */
export function ThemeHandoff() {
  const pathname = usePathname();
  useEffect(() => {
    const match = document.cookie.match(/(?:^|; )theme-sync=(light|dark|system)(?:;|$)/);
    if (!match) return;
    const theme = match[1]!;
    document.cookie = `${THEME_SYNC}=; Max-Age=0; Path=/; SameSite=Lax`;
    try {
      if (theme === "system") localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Storage blocked: the theme still applies to this page view.
    }
    document.documentElement.dataset.theme =
      theme === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : theme;
  }, [pathname]);
  return null;
}
