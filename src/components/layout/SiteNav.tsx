"use client";

import { type ReactNode, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import type { LiteraryForm } from "@/lib/content/types";
import { NAV_ITEMS } from "./nav-items";

/*
 * The header's interactive parts (Phase 7 P7-3), in one client module so they share one chunk.
 * Strings come as props from the server (OI-02). Everything is a plain link or a native
 * <details>, so navigation works before hydration and without JavaScript (OI-17); scripts add
 * the current-page marks, Escape and outside-click dismissal, focus return, and the signed-in
 * reader's picture. Icons are drawn by the server and passed in, so this chunk carries no icon
 * data (the JavaScript budget, TESTING.md section 5).
 */

export type SiteNavLabels = Record<
  (typeof NAV_ITEMS)[number]["key"] | "primary" | "menu" | "account" | "search",
  string
>;

const noopSubscribe = () => () => {};

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Wide screens: the four forms, the current one underlined in scarlet. */
export function DesktopNav({ labels }: { labels: SiteNavLabels }) {
  const pathname = usePathname();
  return (
    <nav aria-label={labels.primary} className="site-nav">
      <ul>
        {NAV_ITEMS.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={isActive(pathname, item.href) ? "page" : undefined}
            >
              {labels[item.key]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** FR-22: a plain link to the search page; the word shows on wide screens only. */
export function SearchLink({ label, icon }: { label: string; icon: ReactNode }) {
  const pathname = usePathname();
  return (
    <Link
      href="/search"
      className="site-tool site-tool-search"
      aria-current={isActive(pathname, "/search") ? "page" : undefined}
      data-testid="search-link"
    >
      <span className="site-tool-text">{label}</span>
      {icon}
    </Link>
  );
}

/** Below 64rem: the Contents menu with the four forms. */
export function MobileMenu({
  labels,
  toggleIcons,
  formIcons,
}: {
  labels: SiteNavLabels;
  /** The menu and close icons; CSS shows one or the other from the <details> open state. */
  toggleIcons: ReactNode;
  formIcons: Record<LiteraryForm, ReactNode>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  // false during SSR and hydration, true once the enhancements (Escape, focus) are active.
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  // Escape closes and returns focus to the toggle; a press outside the menu closes it.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        summaryRef.current?.focus();
      }
    }
    function onPointerDown(event: PointerEvent) {
      if (!detailsRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <details
      ref={detailsRef}
      className="site-menu group"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary
        ref={summaryRef}
        aria-controls={panelId}
        data-ready={hydrated ? "" : undefined}
        className="site-tool"
      >
        {toggleIcons}
        {/* The name, read by screen readers; the open state is conveyed natively. */}
        <span className="sr-only">{labels.menu}</span>
      </summary>
      <nav id={panelId} aria-label={labels.primary} className="site-menu-panel">
        <ul>
          {NAV_ITEMS.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
              >
                {formIcons[item.key]}
                {labels[item.key]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}

type Badge = { initial: string | null; avatarUrl: string | null };

/** Whether this browser holds a Supabase session cookie (readable: the session is not HttpOnly). */
const AUTH_COOKIE = /(?:^|;\s*)(sb-[^=]*-auth-token[^=]*=[^;]*)/;

// One answer per session cookie for the life of the tab, so navigating does not ask again.
let cached: { cookie: string; badge: Badge | null } | null = null;

async function readBadge(): Promise<Badge | null> {
  const cookie = AUTH_COOKIE.exec(document.cookie)?.[1];
  if (!cookie) return null;
  if (cached?.cookie === cookie) return cached.badge;
  const response = await fetch("/api/reader-badge", { cache: "no-store" });
  const data: unknown = response.status === 200 ? await response.json() : null;
  const badge =
    data && typeof data === "object"
      ? {
          initial: typeof (data as Badge).initial === "string" ? (data as Badge).initial : null,
          avatarUrl:
            typeof (data as Badge).avatarUrl === "string" &&
            /^https?:\/\//.test((data as Badge).avatarUrl!)
              ? (data as Badge).avatarUrl
              : null,
        }
      : null;
  cached = { cookie, badge };
  return badge;
}

/**
 * The account link: an outline figure, or the signed-in reader's picture (or initial). The page
 * itself is the same for everyone; only a browser with a session cookie asks for the reader's
 * badge (a private, uncached request), so visitors send nothing and download nothing more.
 */
export function AccountLink({ label, icon }: { label: string; icon: ReactNode }) {
  const pathname = usePathname();
  const [badge, setBadge] = useState<Badge | null>(null);

  useEffect(() => {
    let current = true;
    readBadge()
      .then((next) => {
        if (current) setBadge(next);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [pathname]);

  return (
    <Link
      href="/account"
      className="site-tool"
      aria-current={isActive(pathname, "/account") ? "page" : undefined}
      data-testid="account-link"
      data-signed-in={badge ? "" : undefined}
    >
      {badge?.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- the reader's own 256 px WebP
        <img src={badge.avatarUrl} alt="" width={28} height={28} className="site-avatar" />
      ) : badge?.initial ? (
        <span aria-hidden="true" className="site-avatar">
          {badge.initial}
        </span>
      ) : (
        icon
      )}
      <span className="sr-only">{label}</span>
    </Link>
  );
}
