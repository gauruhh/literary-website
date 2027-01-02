/**
 * The Studio's shared control styles, named once: the site's own buttons and the Studio's
 * fields (studio.css). A plain module, so Server Components and client forms can both use the
 * strings (a "use client" module would hand server code a reference).
 */
export const adminStyles = {
  primary: "button",
  secondary: "button button-quiet",
  danger: "button button-danger",
  /** Beside a line of text or in a dense list. */
  small: "button button-quiet button-small",
  /** Ordering arrows: a fixed 44 × 44 px touch target, the same on every row. */
  reorder: "studio-square",
  /** The action beside the arrows (Trash, Remove): the same height, never stretched. */
  rowAction: "button button-quiet button-row",
  field: "studio-input",
  link: "studio-link",
} as const;
