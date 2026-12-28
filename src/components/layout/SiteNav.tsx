"use client";

import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link, usePathname } from "@/i18n/navigation";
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
  (typeof NAV_ITEMS)[number]["key"] | "primary" | "menu" | "account" | "search" | "unread",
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
      {icon}
      <span className="site-tool-text">{label}</span>
    </Link>
  );
}

/** One row of the phone menu; label and icon come from the server. */
export type MenuItem = { href: string; label: string; icon: ReactNode };

/**
 * Below 64rem: the Contents menu (P7-5 E3, NAV-02). Opened, it fills the screen (CSS, from the
 * native open state): the mark, the close button (the same toggle) and one large row per form
 * plus Collections & Series. The page behind is hidden from sight, the keyboard and screen
 * readers, and does not scroll, all in CSS, so this adds no script to any page.
 */
export function MobileMenu({
  labels,
  toggleIcons,
  items,
  mark,
  arrow,
}: {
  labels: SiteNavLabels;
  /** The menu and close icons; CSS shows one or the other from the <details> open state. */
  toggleIcons: ReactNode;
  items: readonly MenuItem[];
  /** The brand mark at the top of the open menu (a link home, drawn by the server). */
  mark: ReactNode;
  arrow: ReactNode;
}) {
  const pathname = usePathname();
  const panelId = useId();
  const menuRef = useRef<HTMLDetailsElement>(null);
  // false during SSR and hydration, true once the enhancements (Escape, focus) are active.
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  // The element itself holds the open state, so nothing can disagree with it. Any navigation (a
  // row, Back or Forward) closes it, even one in the same instant as the opening. Escape closes
  // it and returns focus to the toggle. (The open menu covers the whole screen, so there is no
  // "outside" to press any more.)
  useLayoutEffect(() => {
    const menu = menuRef.current!;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && menu.open) {
        menu.open = false;
        menu.querySelector("summary")!.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      menu.open = false;
    };
  }, [pathname]);

  return (
    <details
      ref={menuRef}
      className="site-menu group"
      // Following any link in it closes the menu, also one to the page already shown.
      onClick={(event) => {
        if ((event.target as Element).closest("a")) event.currentTarget.open = false;
      }}
    >
      <summary aria-controls={panelId} data-ready={hydrated ? "" : undefined} className="site-tool">
        {toggleIcons}
        {/* The name, read by screen readers; the open state is conveyed natively. */}
        <span className="sr-only">{labels.menu}</span>
      </summary>
      <nav id={panelId} aria-label={labels.primary} className="site-menu-panel">
        {mark}
        <ul>
          {items.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
              >
                {item.icon}
                {item.label}
                {arrow}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}

type Badge = {
  initial: string | null;
  avatarUrl: string | null;
  unread: boolean;
  terms: boolean;
};

/** Whether this browser holds a Supabase session cookie (readable: the session is not HttpOnly). */
const AUTH_COOKIE = /(?:^|;\s*)(sb-[^=]*-auth-token[^=]*=[^;]*)/;

// One answer per session cookie for a minute, so navigating asks for new notices now and then only.
let cached: { cookie: string; badge: Badge | null; until: number } | null = null;
let reads = 0;

async function readBadge(): Promise<Badge | null> {
  const cookie = AUTH_COOKIE.exec(document.cookie)?.[1];
  if (!cookie) return null;
  if (cached?.cookie === cookie && Date.now() < cached.until) return cached.badge;
  const response = await fetch("/api/reader-badge", { cache: "no-store" });
  const data: unknown = response.status === 200 ? await response.json() : null;
  const badge =
    data && typeof data === "object"
      ? {
          initial: typeof (data as Badge).initial === "string" ? (data as Badge).initial : null,
          avatarUrl:
            // This site's own address for it, whatever the answer says; another one each time it
            // is asked for, because a browser reuses a picture it already has under the same one.
            (data as Badge).avatarUrl ? `/api/avatar?${reads++}` : null,
          unread: (data as Badge).unread === true,
          terms: (data as Badge).terms === true,
        }
      : null;
  cached = { cookie, badge, until: Date.now() + 60_000 };
  return badge;
}

/**
 * The account link: an outline figure, or the signed-in reader's picture (or initial). The page
 * itself is the same for everyone; only a browser with a session cookie asks for the reader's
 * badge (a private, uncached request), so visitors send nothing and download nothing more.
 * A scarlet dot on the picture says that a notice is unread; there is no bell. When updated Terms
 * wait to be accepted, the pop-up about them is loaded from here, for that reader only.
 */
export function AccountLink({
  labels,
  icon,
  locale,
}: {
  labels: Pick<SiteNavLabels, "account" | "unread">;
  icon: ReactNode;
  locale: string;
}) {
  const pathname = usePathname();
  const [badge, setBadge] = useState<Badge | null>(null);
  const [Terms, setTerms] = useState<ComponentType<{ locale: string }> | null>(null);

  useEffect(() => {
    let current = true;
    const read = () =>
      readBadge()
        .then((next) => {
          if (current) setBadge(next);
          if (next?.terms) {
            return import("@/features/terms/TermsDialog").then((m) => setTerms(() => m.default));
          }
        })
        .catch(() => {});
    // The account pages say when the name or picture changed (COMMENT-05).
    const again = () => {
      cached = null;
      void read();
    };
    void read();
    addEventListener("reader-badge", again);
    return () => {
      current = false;
      removeEventListener("reader-badge", again);
    };
  }, [pathname]);

  return (
    <>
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
        {badge?.unread ? <span className="unread-dot" /> : null}
        <span className="sr-only">{badge?.unread ? labels.unread : labels.account}</span>
      </Link>
      {Terms && badge?.terms ? <Terms locale={locale} /> : null}
    </>
  );
}
