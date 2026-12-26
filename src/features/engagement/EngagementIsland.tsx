"use client";

import { lazy, Suspense, type ComponentProps, type ReactNode } from "react";
import type { ReaderEngagement as Reader } from "./ReaderEngagement";
import { useSessionHint } from "./session-hint";

// Loaded only for browsers with a session: visitors download none of the reader controls.
const ReaderEngagement = lazy(() =>
  import("./ReaderEngagement").then((module) => ({ default: module.ReaderEngagement })),
);

export function EngagementIsland({
  children,
  ...props
}: { children: ReactNode } & ComponentProps<typeof Reader>) {
  const session = useSessionHint();
  if (!session) return children;
  return (
    <Suspense fallback={children}>
      <ReaderEngagement {...props} />
    </Suspense>
  );
}
