"use client";

import { useLocale } from "next-intl";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { NAV_ITEMS } from "./nav-items";

const noopSubscribe = () => () => {};

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Desktop: inline form links. Mobile: a "Contents" disclosure styled like a book's contents
 * page. The disclosure is a native <details>, so it opens before hydration and without
 * JavaScript (OI-17); the script adds Escape to close, focus return and closing on navigation.
 */
export type SiteNavLabels = Record<
  (typeof NAV_ITEMS)[number]["key"] | "primary" | "menu" | "account" | "search",
  string
>;

export function SiteNav({ labels }: { labels: SiteNavLabels }) {
  const t = (key: keyof SiteNavLabels) => labels[key];
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const summaryRef = useRef<HTMLElement>(null);
  // false during SSR and hydration, true once the enhancements (Escape, focus) are active.
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  // Close on Escape and return focus to the toggle.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        summaryRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <nav aria-label={t("primary")} className="hidden md:block">
        <ul className="flex items-center gap-1 lg:gap-3">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`smallcaps block px-2 py-2 text-[1.05rem] no-underline transition-colors ${
                    active
                      ? "text-ink underline decoration-sepia decoration-2 underline-offset-8"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {t(item.key)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <details
        className="md:hidden"
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary
          ref={summaryRef}
          aria-controls={panelId}
          data-ready={hydrated ? "" : undefined}
          className="smallcaps inline-flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-full px-2 whitespace-nowrap text-ink-muted hover:bg-surface hover:text-ink sm:gap-2 sm:px-3 [&::-webkit-details-marker]:hidden"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            {open ? (
              <path d="M5 5l10 10M15 5 5 15" strokeLinecap="round" />
            ) : (
              <path d="M3 6h14M3 10h14M3 14h9" strokeLinecap="round" />
            )}
          </svg>
          {/* Constant label; the open state is conveyed natively by <details>. */}
          <span>{t("menu")}</span>
        </summary>

        <nav
          id={panelId}
          aria-label={t("primary")}
          className="absolute inset-x-0 top-full z-40 border-b border-parchment bg-paper px-5 pt-4 pb-8 shadow-[0_12px_24px_-18px_rgb(0_0_0/0.35)]"
        >
          <p className="smallcaps mb-2 text-sm text-sepia-text">{t("menu")}</p>
          <ol className="divide-y divide-parchment">
            {NAV_ITEMS.map((item, index) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className="flex items-baseline gap-4 py-3 no-underline"
                  >
                    <span aria-hidden="true" className="w-6 text-sm text-ink-muted tabular-nums">
                      {toLocaleDigits(index + 1, locale)}
                    </span>
                    <span
                      className={`font-display text-2xl ${active ? "text-ink underline decoration-sepia underline-offset-4" : "text-ink"}`}
                    >
                      {t(item.key)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          {/* On narrow screens the header has no room for the search and account links; they
              live here. */}
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-parchment pt-4">
            <Link
              href="/search"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-6 items-center text-lg text-ink underline underline-offset-4"
              data-testid="menu-search-link"
            >
              {t("search")}
            </Link>
            <Link
              href="/account"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-6 items-center text-lg text-ink underline underline-offset-4"
              data-testid="menu-account-link"
            >
              {t("account")}
            </Link>
          </p>
        </nav>
      </details>
    </>
  );
}
