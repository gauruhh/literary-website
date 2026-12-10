import Link from "next/link";
import type { ReactNode } from "react";

/*
 * Layout for reading one manga page at a time (admin previews now, the public reader next):
 * the page counter centred above, Previous in a left gutter and Next in a right gutter. The
 * gutters are their own grid columns, so the controls never cover artwork or dialogue, and
 * the arrows sit at the middle of the page and, on a page taller than the screen, stay at the
 * middle of the screen while it scrolls. The page keeps its natural height; the document scrolls.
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
}: {
  /** Zero-based index of the page shown. */
  index: number;
  count: number;
  previous: Control;
  next: Control;
  children: ReactNode;
  /** Translated texts; English by default (admin screens). */
  labels?: { previous: string; next: string; counter: string };
  /** Right-to-left reading (manga): the next page is on the left. */
  dir?: "ltr" | "rtl";
}) {
  const text = labels ?? {
    previous: "Previous page",
    next: "Next page",
    counter: `Page ${index + 1} of ${count}`,
  };
  const previousControl = (
    <NavControl
      control={{ ...previous, disabled: previous.disabled || index <= 0 }}
      label={text.previous}
      glyph={dir === "rtl" ? "→" : "←"}
    />
  );
  const nextControl = (
    <NavControl
      control={{ ...next, disabled: next.disabled || index >= count - 1 }}
      label={text.next}
      glyph={dir === "rtl" ? "←" : "→"}
    />
  );
  return (
    <div className="space-y-2" data-testid="page-frame">
      <p className="text-center text-sm" aria-live="polite" data-testid="page-counter">
        {text.counter}
      </p>
      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] gap-1 sm:grid-cols-[3rem_minmax(0,1fr)_3rem] sm:gap-3">
        <div className="flex items-center justify-center">
          {dir === "rtl" ? nextControl : previousControl}
        </div>
        <div className="min-w-0">{children}</div>
        <div className="flex items-center justify-center">
          {dir === "rtl" ? previousControl : nextControl}
        </div>
      </div>
    </div>
  );
}
