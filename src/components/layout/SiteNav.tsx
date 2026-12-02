"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { toLocaleDigits } from "@/lib/i18n/digits";
import { NAV_ITEMS } from "./nav-items";

const noopSubscribe = () => () => {};

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Desktop: inline form links. Mobile: a "Contents" disclosure styled like a book's contents page. */
export function SiteNav() {
  const t = useTranslations("Nav");
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  // false during SSR and hydration, true once the button responds to clicks.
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
        buttonRef.current?.focus();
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

      <div className="md:hidden">
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          data-ready={hydrated ? "" : undefined}
          onClick={() => setOpen((value) => !value)}
          className="smallcaps inline-flex h-10 items-center gap-1.5 rounded-full px-2 whitespace-nowrap sm:gap-2 sm:px-3 text-ink-muted hover:bg-surface hover:text-ink"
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
          {/* Constant label; open/closed state is conveyed by aria-expanded and the icon. */}
          <span>{t("menu")}</span>
        </button>

        <nav
          id={panelId}
          aria-label={t("primary")}
          hidden={!open}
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
        </nav>
      </div>
    </>
  );
}
