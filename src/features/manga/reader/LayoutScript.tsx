"use client";

import { layoutScript } from "./settings";

/**
 * Marks the document with the reader's opening layout before the first paint (settings.ts). Like
 * the site's theme script, it runs only from the server's HTML; opened from another page of the
 * site, the reader decides before the browser paints and this is inert text.
 */
export function LayoutScript({
  settingsKey,
  placeKey,
  phoneScroll,
  nonce,
}: {
  settingsKey: string;
  placeKey: string;
  phoneScroll: boolean;
  /** On pages with a per-request nonce CSP (protected reading), or none. */
  nonce?: string;
}) {
  return (
    <script
      nonce={nonce}
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: layoutScript(settingsKey, placeKey, phoneScroll) }}
    />
  );
}
