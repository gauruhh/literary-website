"use client";

import { useLocale, useMessages } from "next-intl";

/**
 * The general error page (P7-6 C; the owner's system references, 2026-12-28), which says so when
 * the reader is simply offline. Part of every page's download, so it is only text and two plain
 * controls; the look, the signature included, is in system.css. A plain link home (not the
 * router): after an error a full page load is the safe way on. Trying again shows the page
 * again; it never sends a form again.
 */
export function ErrorScreen({ reset }: { reset: () => void }) {
  // Fixed texts without placeholders: read directly, without the message formatter (OI-02).
  const { Error: t } = useMessages() as { Error: Record<string, string> };
  const offline = navigator.onLine === false;
  return (
    <div role="alert" className="layout-reading system-screen brand-screen">
      <h1>{offline ? t.offlineTitle : t.title}</h1>
      <p className="system-text">{offline ? t.offlineBody : t.body}</p>
      <p className="system-actions">
        <button type="button" className="button" onClick={reset}>
          {offline ? t.offlineRetry : t.retry}
        </button>
        <a href={`/${useLocale()}`} className="text-link">
          {t.home}
        </a>
      </p>
    </div>
  );
}
