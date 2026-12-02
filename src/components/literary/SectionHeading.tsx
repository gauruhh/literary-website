import type { ReactNode } from "react";

type SectionHeadingProps = {
  id: string;
  children: ReactNode;
  aside?: ReactNode;
};

/** Small-capital section heading followed by a hairline: the magazine's running divider. */
export function SectionHeading({ id, children, aside }: SectionHeadingProps) {
  return (
    <div className="mb-8 flex items-center gap-4">
      <h2
        id={id}
        className="smallcaps shrink-0 font-body text-[1.05rem] font-medium text-sepia-text"
      >
        {children}
      </h2>
      <span aria-hidden="true" className="h-px flex-1 bg-parchment" />
      {aside && <div className="shrink-0 text-sm text-ink-muted">{aside}</div>}
    </div>
  );
}
