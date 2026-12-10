"use client";

import { lazy, Suspense, type ReactNode } from "react";
import type { ReactionLabels } from "./ReactionBar";
import type { ReactionCounts } from "./schema";
import { useSessionHint } from "./session-hint";

// Loaded only for browsers with a session: visitors download none of the reader controls.
const ReactionBar = lazy(() =>
  import("./ReactionBar").then((module) => ({ default: module.ReactionBar })),
);

export function ReactionsIsland({
  children,
  ...props
}: {
  children: ReactNode;
  workId: string;
  counts: ReactionCounts;
  locale: string;
  signInHref: string;
  labels: ReactionLabels;
}) {
  const session = useSessionHint();
  if (!session) return children;
  return (
    <Suspense fallback={children}>
      <ReactionBar {...props} />
    </Suspense>
  );
}
