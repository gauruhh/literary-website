import Link from "next/link";
import type { ReactNode } from "react";

/*
 * Layout for reading one manga page at a time (admin previews now, the public reader next):
 * the page counter centred above, Previous in a left gutter and Next in a right gutter. The
 * gutters are their own grid columns, so the controls never cover artwork or dialogue, and
 * the arrows sit at the middle of the page and, on a page taller than the screen, stay at the
 * middle of the screen while it scrolls. The page keeps its natural height; the document scrolls.
 * Without controls (the reader's scroll layout) the pages take the whole width; the pages keep
 * their place in the tree, so changing the layout never loads or draws them again.
 */

// font-sans: the arrow glyphs in Lora fetched its "symbols" subset on every reader page (R6).
const arrow =
  "font-sans sticky top-[calc(50vh-1.375rem)] bottom-[calc(50vh-1.375rem)] inline-flex h-11 w-11 items-center justify-center rounded-full border border-parchment bg-paper text-xl leading-none shadow-sm hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sepia-text sm:h-12 sm:w-12";
const off = "opacity-40 cursor-not-allowed";

type Control =
  | { href: string; onClick?: never; disabled?: boolean }
  | { onClick: () => void; href?: never; disabled?: boolean };

function NavControl({ control, label, glyph }: { control: Control; label: string; glyph: string }) {
  if (control.disabled) {
    return (
      <button type="button" className={`${arrow} ${off}`} aria-label={label} disabled>
        <span aria-hidden="true">{glyph}</span>
      </button>
    );
  }
  if (control.href !== undefined) {
    return (
      <Link href={control.href} className={arrow} aria-label={label} scroll={false}>
        <span aria-hidden="true">{glyph}</span>
      </Link>
    );
  }
  return (
    <button type="button" className={arrow} aria-label={label} onClick={control.onClick}>
      <span aria-hidden="true">{glyph}</span>
    </button>
  );
}

export function PageFrame({
  index,
  count,
  previous,
  next,
  children,
  labels,
  dir = "ltr",
  announce = true,
}: {
  /** Zero-based index of the page shown. */
  index: number;
  count: number;
  /** Both, or neither. */
  previous?: Control;
  next?: Control;
  children: ReactNode;
  /** Translated texts; English by default (admin screens). */
  labels?: { previous: string; next: string; counter: string };
  /** Right-to-left reading (manga): the next page is on the left. */
  dir?: "ltr" | "rtl";
  /** Whether a screen reader hears each change of page (not while the reader scrolls). */
  announce?: boolean;
}) {
  const text = labels ?? {
    previous: "Previous page",
    next: "Next page",
    counter: `Page ${index + 1} of ${count}`,
  };
  const previousControl = previous ? (
    <NavControl
      control={{ ...previous, disabled: previous.disabled || index <= 0 }}
      label={text.previous}
      glyph={dir === "rtl" ? "→" : "←"}
    />
  ) : null;
  const nextControl = next ? (
    <NavControl
      control={{ ...next, disabled: next.disabled || index >= count - 1 }}
      label={text.next}
      glyph={dir === "rtl" ? "←" : "→"}
    />
  ) : null;
  const beside = (control: ReactNode) =>
    control ? <div className="reader-arrow">{control}</div> : null;
  return (
    <div className="space-y-2" data-testid="page-frame">
      <p
        className="text-center text-sm"
        aria-live={announce ? "polite" : undefined}
        data-testid="page-counter"
      >
        {text.counter}
      </p>
      <div className="reader-frame" data-arrows={previousControl ? "" : undefined}>
        {beside(dir === "rtl" ? nextControl : previousControl)}
        <div className="min-w-0">{children}</div>
        {beside(dir === "rtl" ? previousControl : nextControl)}
      </div>
    </div>
  );
}
