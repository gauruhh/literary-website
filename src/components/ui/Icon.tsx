import type { LiteraryForm } from "@/lib/content/types";
import { Glyph } from "./Glyph";
import * as paths from "./icon-paths";

/**
 * The site's outline icon set (Phase 7 P7-2; the owner-approved specimens): one 24 × 24 grid,
 * a 1.5 stroke in the current text colour, round caps and joins, no fills. Icons are drawn
 * inline (no icon font, no extra request, no dependency). For server components; client
 * components use <Glyph d={...}> with a named path, so they ship only the icons they use.
 *
 * Icons are decorative by default (hidden from assistive technology): the control or text next
 * to them carries the name. Pass `label` only for an icon that stands alone as content.
 */
export const ICON_PATHS = { ...paths } as const;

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
  className,
  label,
}: {
  name: IconName;
  className?: string;
  /** Accessible name, only for an icon that is content on its own. */
  label?: string;
}) {
  return <Glyph d={ICON_PATHS[name]} className={className} label={label} />;
}
