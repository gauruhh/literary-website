"use client";

/** A Studio page that could not be shown. Writing kept in this browser is not touched. */
export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="system-screen">
      <h1>This page could not be shown</h1>
      <p className="system-text">
        Something went wrong while loading it. Nothing was changed by this message.
      </p>
      <p className="system-actions">
        <button type="button" className="button" onClick={reset}>
          Try again
        </button>
        {/* A full page load: the safe way on after an error. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/admin" className="text-link">
          Dashboard
        </a>
      </p>
    </div>
  );
}
