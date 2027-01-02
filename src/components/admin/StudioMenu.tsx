"use client";

import Link from "next/link";
import { useId, useRef, useState, type ReactNode } from "react";

/**
 * The list of Studio sections. Wide screens always show it; on narrow ones a button opens and
 * closes it (CSS decides, from `data-open`). Escape closes it and returns to the button; choosing
 * a section closes it too, because Next.js may keep this page ready for the way back.
 */
export function StudioMenu({
  current,
  links,
  openIcon,
  closeIcon,
  children,
}: {
  current: string;
  links: {
    href: string;
    label: string;
    icon: ReactNode;
    /** How much waits for the author there. */
    waiting: { count: number; urgent: boolean } | null;
  }[];
  openIcon: ReactNode;
  closeIcon: ReactNode;
  /** Sign out, after the sections. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  return (
    <nav
      aria-label="Admin"
      className="studio-nav"
      data-open={open ? "" : undefined}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        className="studio-menu-button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen(!open);
          // Safari does not focus a pressed button, and Escape is heard only from in here.
          button.current?.focus();
        }}
      >
        {open ? closeIcon : openIcon}
        Menu
        <span aria-hidden="true">{links.find((link) => link.href === current)?.label}</span>
      </button>
      <div id={id} className="studio-nav-list">
        <p className="studio-nav-title" aria-hidden="true">
          Workspace
        </p>
        <ul>
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={link.href === current ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {link.icon}
                {link.label}
                {link.waiting ? (
                  <span
                    className="studio-waiting"
                    data-urgent={link.waiting.urgent ? "" : undefined}
                  >
                    {link.waiting.count}
                    <span className="sr-only">
                      {" "}
                      waiting{link.waiting.urgent ? ", some urgent" : ""}
                    </span>
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
        {children}
      </div>
    </nav>
  );
}
