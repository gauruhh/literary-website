"use client";

import { useLocale, useMessages } from "next-intl";

/**
 * The general error page (P7-6 C). Part of every page's download, so it is only text and two
 * plain controls; the look is in system.css. A plain link home (not the router): after an error
 * a full page load is the safe way on.
 */
export function ErrorScreen({ reset }: { reset: () => void }) {
  // Fixed texts without placeholders: read directly, without the message formatter (OI-02).
  const { Error: t } = useMessages() as { Error: Record<string, string> };
  return (
    <div role="alert" className="layout-reading system-screen">
      <h1>{t.title}</h1>
      <p className="system-text">{t.body}</p>
      <p className="system-actions">
        <button type="button" className="button" onClick={reset}>
          {t.retry}
        </button>
        <a href={`/${useLocale()}`} className="text-link">
          {t.home}
        </a>
      </p>
    </div>
  );
}
