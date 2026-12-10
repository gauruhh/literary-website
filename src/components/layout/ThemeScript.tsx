"use client";

/**
 * Blocking script that applies the stored or system theme before first paint, so there is no
 * flash of the wrong theme. This is a fixed string authored here (never user content); the
 * static CSP permits inline scripts on public pages (ADR-013).
 *
 * The server sends it as an executable script. When React renders the document in the
 * browser instead (the not-found and error documents are rendered client-side), it would
 * create a `<script>` element, which never runs and makes React report "Encountered a script
 * tag". There it becomes inert `text/plain`; the type differs from the server's, hence
 * `suppressHydrationWarning` (Next.js 16.4 guide "Preventing flash before hydration").
 */
export const THEME_STORAGE_KEY = "theme";

export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="light"}})();`;

/** `nonce`: on pages with a per-request nonce CSP (reader account pages), or none. */
export function ThemeScript({ nonce }: { nonce?: string | undefined } = {}) {
  return (
    <script
      nonce={nonce}
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: themeScript }}
    />
  );
}
