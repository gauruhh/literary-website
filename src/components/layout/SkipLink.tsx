"use client";

import { useTranslations } from "next-intl";

/**
 * Skip to the main content. The plain `#content` link works without JavaScript; the click
 * handler also moves keyboard focus explicitly, because WebKit/Safari doesn't reliably focus
 * the target of a same-page fragment link (even with tabindex="-1").
 */
export function SkipLink() {
  const t = useTranslations("Nav");
  return (
    <a
      href="#content"
      onClick={() => document.getElementById("content")?.focus()}
      className="sr-only z-50 rounded bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      {t("skip")}
    </a>
  );
}
