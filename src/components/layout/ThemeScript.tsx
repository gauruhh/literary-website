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
 *
 * FR-18: a reader's account theme reaches this browser through a one-shot cookie set at sign-in;
 * the script stores it as this device's choice and deletes the cookie.
 *
 * It also marks <html> with `data-ask` when this browser keeps no cookie choice, so the banner
 * (features/consent) is there with the first paint. A browser that sends Global Privacy Control or
 * Do Not Track has already answered: nothing optional runs, so nothing is asked.
 *
 * It also keeps `data-touch` on <html> while the last pointer was a finger. A laptop with a mouse
 * and a touch screen reports a hovering pointer and holds :hover after a tap; the hover styles
 * (interaction.css) do not apply while the attribute stands.
 */
export const THEME_STORAGE_KEY = "theme";

/** One-shot cookie set at a reader's sign-in with their account theme (FR-18; reader-auth). */
const THEME_SYNC = "theme-sync";

export const themeScript = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_SYNC}=(light|dark|system)(?:;|$)/);if(m){if(m[1]==="system"){localStorage.removeItem("${THEME_STORAGE_KEY}")}else{localStorage.setItem("${THEME_STORAGE_KEY}",m[1])}document.cookie="${THEME_SYNC}=; Max-Age=0; Path=/; SameSite=Lax"}}catch(e){}try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="light"}try{(window.askAboutCookies=function(){var n=navigator;document.documentElement.toggleAttribute("data-ask",!/(?:^|; )cookie-choice=(?:all|essential)(?:;|$)/.test(document.cookie)&&!(n.globalPrivacyControl||n.doNotTrack==="1"||n.doNotTrack==="yes"||window.doNotTrack==="1"))})()}catch(e){}["pointerdown","pointermove"].forEach(function(n){addEventListener(n,function(e){document.documentElement.toggleAttribute("data-touch",e.pointerType==="touch")},true)})})();`;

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
