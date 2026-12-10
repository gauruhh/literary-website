"use client";

import { useEffect, useSyncExternalStore } from "react";
import { THEME_STORAGE_KEY } from "./ThemeScript";

type Theme = "light" | "dark";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

const getSnapshot = (): Theme =>
  document.documentElement.dataset.theme === "dark" ? "dark" : "light";
const getServerSnapshot = (): Theme | null => null;

function readStoredTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

export function ThemeToggle({
  labels,
}: {
  /** From the server (OI-02): the neutral label and the two actions. */
  labels: { label: string; toLight: string; toDark: string };
}) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Follow OS changes until the reader makes an explicit choice.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    // Safety net: pages rendered entirely on the client (e.g. the 404 page under Cache
    // Components) never run the inline ThemeScript, so apply the theme here if it is missing.
    if (!document.documentElement.dataset.theme) {
      document.documentElement.dataset.theme =
        readStoredTheme() ?? (media.matches ? "dark" : "light");
    }
    const onSystemChange = (event: MediaQueryListEvent) => {
      if (readStoredTheme() === null) {
        document.documentElement.dataset.theme = event.matches ? "dark" : "light";
      }
    };
    media.addEventListener("change", onSystemChange);
    return () => media.removeEventListener("change", onSystemChange);
  }, []);

  function toggle() {
    const next: Theme = getSnapshot() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage may be unavailable (private mode); the choice still applies to this page view.
    }
    // FR-18: signed in, the choice is also saved to the account. Loaded only then, so visitors
    // download nothing for it; the server decides who is signed in.
    if (/(?:^|;\s*)sb-[^=]*-auth-token/.test(document.cookie)) {
      void import("@/features/reader-auth/theme-action")
        .then((module) => module.saveThemePreference(next))
        .catch(() => {});
    }
  }

  const label = theme === null ? labels.label : theme === "dark" ? labels.toLight : labels.toDark;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      data-testid="theme-toggle"
      // Present once hydrated (the server snapshot is null), i.e. when clicks take effect.
      data-ready={theme === null ? undefined : ""}
      className="inline-flex size-10 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface hover:text-ink"
    >
      {/* Sun is shown in dark mode (action: go light); moon in light mode. CSS decides. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5 dark:hidden"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" strokeLinejoin="round" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="hidden size-5 dark:block"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
      </svg>
    </button>
  );
}
