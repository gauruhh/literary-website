import type { ReactNode } from "react";

/** A section's heading row: the title, and an optional link at the end (approved specimens). */
export function SectionHead({
  id,
  children,
  action,
}: {
  id: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <h2 id={id}>{children}</h2>
      {action}
    </div>
  );
}
