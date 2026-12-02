import type { LiteraryForm } from "@/lib/content/types";

export type NavItem = { href: `/${LiteraryForm}`; key: LiteraryForm };

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/poetry", key: "poetry" },
  { href: "/stories", key: "stories" },
  { href: "/writings", key: "writings" },
  { href: "/manga", key: "manga" },
];
