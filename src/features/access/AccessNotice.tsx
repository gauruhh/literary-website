import type { ReactNode } from "react";

/**
 * One quiet line above a protected reading page (P7-6 B): the email is confirmed, or the key was
 * accepted. Rendered on the server for this reader's own request; no script.
 */
export function AccessNotice({
  kind,
  children,
}: {
  kind: "welcome" | "unlocked";
  children: ReactNode;
}) {
  return (
    <div className="access-notice-row">
      <p role="status" className="access-notice" data-testid={`access-${kind}`}>
        {children}
      </p>
    </div>
  );
}
