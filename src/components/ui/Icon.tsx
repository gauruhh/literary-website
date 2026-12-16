import type { LiteraryForm } from "@/lib/content/types";

/**
 * The site's outline icon set (Phase 7 P7-2; the owner-approved specimens): one 24 × 24 grid,
 * a 1.5 stroke in the current text colour, round caps and joins, no fills. Icons are drawn
 * inline (no icon font, no extra request, no dependency).
 *
 * Icons are decorative by default (hidden from assistive technology): the control or text next
 * to them carries the name. Pass `label` only for an icon that stands alone as content.
 */
export const ICON_PATHS = {
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.6-1.9L20 20",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-13v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4",
  mail: "M3.5 6.5h17v11h-17Zm0 0 8.5 6.5 8.5-6.5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5",
  menu: "M4 8h16M8 13h12M4 18h16",
  close: "m6 6 12 12M18 6 6 18",
  arrow: "M7 17 17 7m-8 0h8v8",
  right: "M5 12h14m-5-5 5 5-5 5",
  left: "M19 12H5m5-5-5 5 5 5",
  feather: "M5 19 15 9m4-4c-6 0-10 3-12 9l-1 5 5-1c6-2 9-6 9-12l-1-1ZM9 15h5",
  book: "M3 6c3-1.5 6-1.5 9 0v13c-3-1.5-6-1.5-9 0V6Zm18 0c-3-1.5-6-1.5-9 0v13c3-1.5 6-1.5 9 0V6Z",
  pen: "M4 20h7M15 5l4 4L9 19H5v-4L15 5Z",
  panels: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6zM12 15v2",
  comment: "M4 5h16v11H9l-5 4V5Z",
  shelf: "M5 4v16M9 4v16M13 5l4 15M3 20h18",
  globe:
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-9-9h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9Z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v6m0-9v.5",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm9.5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
} as const;

export type IconName = keyof typeof ICON_PATHS;

/** The four literary forms' icons (Browse by form, menus, catalogue headings). */
export const FORM_ICON: Record<LiteraryForm, IconName> = {
  poetry: "feather",
  stories: "book",
  writings: "pen",
  manga: "panels",
};

export function Icon({
  name,
  className = "size-[1.25em]",
  label,
}: {
  name: IconName;
  className?: string;
  /** Accessible name, only for an icon that is content on its own. */
  label?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`inline-block shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
